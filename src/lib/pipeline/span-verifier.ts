import { DECISION_CATALOG, type DecisionId } from "./catalog.ts";
import { UNRESOLVED_FALLBACK } from "./hygiene.ts";
import { buildFallbackQuestions } from "./llm-client.ts";
import {
  BRIEF_DOMAINS,
  VerifiedAnalysisResultSchema,
  type BriefDomainKey,
  type DeliverableChecklistItem,
  type EditableBrief,
  type EditableBriefDomainEntry,
  type LlmDecisionResult,
  type LlmExtraction,
  type LlmProvider,
  type MissingDecision,
  type VerificationMethod,
  type VerifiedAnalysisResult,
  type VerifiedConfirmedItem,
  type VerifiedUnclearItem,
} from "./schema.ts";
import type { SmellMatch } from "./smell-scanner.ts";

export const FUZZY_SIMILARITY_THRESHOLD = 0.9;
const MIN_FUZZY_QUOTE_LENGTH = 6;

const UNICODE_TAG_STRIP_REGEX = /[\u{E0000}-\u{E007F}]/u;

export interface SpanMatch {
  matchedText: string;
  start: number;
  end: number;
  method: VerificationMethod;
  similarity: number;
  needsHumanCheck: boolean;
}

interface CharSpanMapEntry {
  char: string;
  origStart: number;
  origEnd: number;
}

interface NormalizedDocument {
  text: string;
  map: CharSpanMapEntry[];
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case "\u2018":
    case "\u2019":
    case "\u201A":
      return "'";
    case "\u201C":
    case "\u201D":
    case "\u201E":
      return '"';
    case "\u2013":
    case "\u2014":
      return "-";
    default:
      return ch;
  }
}

/**
 * Normalizes whitespace runs, smart quotes, dashes, and invisible Unicode tag chars
 * while retaining exact [origStart, origEnd] offsets into displayText.
 */
function buildNormalizedDocument(displayText: string): NormalizedDocument {
  const chars: string[] = [];
  const map: CharSpanMapEntry[] = [];

  let i = 0;
  let pendingSpaceStart: number | null = null;
  let pendingSpaceEnd = 0;

  while (i < displayText.length) {
    const codePoint = displayText.codePointAt(i)!;
    const step = codePoint > 0xffff ? 2 : 1;
    const rawSlice = displayText.slice(i, i + step);

    // Skip hidden Unicode tag chars U+E0000-U+E007F in normalized view without losing offsets.
    if (UNICODE_TAG_STRIP_REGEX.test(rawSlice)) {
      i += step;
      continue;
    }

    if (/\s/.test(rawSlice)) {
      if (chars.length > 0) {
        if (pendingSpaceStart === null) {
          pendingSpaceStart = i;
        }
        pendingSpaceEnd = i + step;
      }
      i += step;
      continue;
    }

    if (pendingSpaceStart !== null) {
      chars.push(" ");
      map.push({
        char: " ",
        origStart: pendingSpaceStart,
        origEnd: pendingSpaceEnd,
      });
      pendingSpaceStart = null;
    }

    const normCh = normalizeChar(rawSlice);
    chars.push(normCh);
    map.push({
      char: normCh,
      origStart: i,
      origEnd: i + step,
    });
    i += step;
  }

  return {
    text: chars.join(""),
    map,
  };
}

function normalizeQuoteString(quote: string): string {
  return buildNormalizedDocument(quote).text.trim();
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Uint32Array(n + 1);
  let curr = new Uint32Array(n + 1);
  for (let j = 0; j <= n; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const aCode = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = aCode === b.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      curr[j] = Math.min(del, ins, sub);
    }
    const temp = prev;
    prev = curr;
    curr = temp;
  }

  return prev[n];
}

function buildCharFrequency(str: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  return counts;
}

function maxCharDiffBound(
  quoteFreq: Map<string, number>,
  candidate: string,
  maxEdits: number,
): boolean {
  const candFreq = buildCharFrequency(candidate);
  let diffSum = 0;
  const keys = new Set([...quoteFreq.keys(), ...candFreq.keys()]);
  for (const key of keys) {
    diffSum += Math.abs((quoteFreq.get(key) ?? 0) - (candFreq.get(key) ?? 0));
    if (diffSum > maxEdits * 2) {
      return false;
    }
  }
  return true;
}

function findTokenBoundaries(text: string): {
  starts: number[];
  ends: number[];
} {
  const starts: number[] = [];
  const ends: number[] = [];
  const regex = /[A-Za-z0-9_]+|[^\sA-Za-z0-9_]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    starts.push(match.index);
    ends.push(match.index + match[0].length);
  }
  return { starts, ends };
}

function findExactMatch(
  displayText: string,
  quote: string,
  occupiedStarts: Set<number>,
): SpanMatch | null {
  const candidates = quote === quote.trim() ? [quote] : [quote, quote.trim()];
  for (const needle of candidates) {
    if (!needle) continue;
    let searchFrom = 0;
    let firstMatchIdx = -1;
    while (searchFrom <= displayText.length - needle.length) {
      const idx = displayText.indexOf(needle, searchFrom);
      if (idx === -1) break;
      if (firstMatchIdx === -1) firstMatchIdx = idx;
      if (!occupiedStarts.has(idx)) {
        return {
          matchedText: displayText.slice(idx, idx + needle.length),
          start: idx,
          end: idx + needle.length,
          method: "exact",
          similarity: 1,
          needsHumanCheck: false,
        };
      }
      searchFrom = idx + 1;
    }
    if (firstMatchIdx !== -1) {
      return {
        matchedText: displayText.slice(
          firstMatchIdx,
          firstMatchIdx + needle.length,
        ),
        start: firstMatchIdx,
        end: firstMatchIdx + needle.length,
        method: "exact",
        similarity: 1,
        needsHumanCheck: false,
      };
    }
  }
  return null;
}

function findNormalizedExactMatch(
  displayText: string,
  normDoc: NormalizedDocument,
  normQuote: string,
  occupiedStarts: Set<number>,
): SpanMatch | null {
  if (!normQuote || normDoc.text.length < normQuote.length) {
    return null;
  }

  let searchFrom = 0;
  let firstSpan: SpanMatch | null = null;

  while (searchFrom <= normDoc.text.length - normQuote.length) {
    const idx = normDoc.text.indexOf(normQuote, searchFrom);
    if (idx === -1) break;

    const origStart = normDoc.map[idx].origStart;
    const origEnd = normDoc.map[idx + normQuote.length - 1].origEnd;
    const span: SpanMatch = {
      matchedText: displayText.slice(origStart, origEnd),
      start: origStart,
      end: origEnd,
      method: "normalized_exact",
      similarity: 1,
      needsHumanCheck: false,
    };

    if (!firstSpan) firstSpan = span;
    if (!occupiedStarts.has(origStart)) {
      return span;
    }
    searchFrom = idx + 1;
  }

  return firstSpan;
}

function findBoundedFuzzyMatch(
  displayText: string,
  normDoc: NormalizedDocument,
  normQuote: string,
): SpanMatch | null {
  if (normQuote.length < MIN_FUZZY_QUOTE_LENGTH || !normDoc.text) {
    return null;
  }

  const lowerNormDoc = normDoc.text.toLowerCase();
  const lowerNormQuote = normQuote.toLowerCase();
  const minLen = Math.floor(lowerNormQuote.length * 0.88);
  const maxLen = Math.ceil(lowerNormQuote.length * 1.12);
  const maxAllowedEdits = Math.floor(
    Math.max(lowerNormQuote.length, maxLen) * (1 - FUZZY_SIMILARITY_THRESHOLD),
  );

  if (maxAllowedEdits <= 0) {
    return null;
  }

  const quoteFreq = buildCharFrequency(lowerNormQuote);
  const { starts, ends } = findTokenBoundaries(lowerNormDoc);

  let bestMatch: {
    normStart: number;
    normEnd: number;
    similarity: number;
  } | null = null;

  for (let i = 0; i < starts.length; i += 1) {
    const startIdx = starts[i];
    for (let j = i; j < ends.length; j += 1) {
      const endIdx = ends[j];
      const len = endIdx - startIdx;
      if (len < minLen) continue;
      if (len > maxLen) break;

      const candidate = lowerNormDoc.slice(startIdx, endIdx);
      if (!maxCharDiffBound(quoteFreq, candidate, maxAllowedEdits)) {
        continue;
      }

      const dist = levenshteinDistance(lowerNormQuote, candidate);
      const similarity =
        1 - dist / Math.max(lowerNormQuote.length, candidate.length);

      if (
        similarity >= FUZZY_SIMILARITY_THRESHOLD &&
        (!bestMatch || similarity > bestMatch.similarity)
      ) {
        bestMatch = {
          normStart: startIdx,
          normEnd: endIdx,
          similarity: Number(similarity.toFixed(4)),
        };
      }
    }
  }

  if (!bestMatch) {
    return null;
  }

  const origStart = normDoc.map[bestMatch.normStart].origStart;
  const origEnd = normDoc.map[bestMatch.normEnd - 1].origEnd;

  return {
    matchedText: displayText.slice(origStart, origEnd),
    start: origStart,
    end: origEnd,
    method: "fuzzy",
    similarity: bestMatch.similarity,
    needsHumanCheck: true,
  };
}

/**
 * Layer 3 Mechanical Span Verifier:
 * 1. Exact substring match in displayText
 * 2. Normalized exact match (whitespace, smart quotes, dashes, stripped tags)
 * 3. Bounded fuzzy fallback (>= 0.90 Levenshtein similarity -> needsHumanCheck: true)
 */
export function verifyQuoteSpan(
  displayText: string,
  quote: string,
  occupiedStarts: Set<number> = new Set(),
  precomputedNormDoc?: NormalizedDocument,
): SpanMatch | null {
  if (!displayText || !quote || quote.trim().length === 0) {
    return null;
  }

  const exact = findExactMatch(displayText, quote, occupiedStarts);
  if (exact) return exact;

  const normDoc = precomputedNormDoc ?? buildNormalizedDocument(displayText);
  const normQuote = normalizeQuoteString(quote);
  if (!normQuote) return null;

  const normalizedExact = findNormalizedExactMatch(
    displayText,
    normDoc,
    normQuote,
    occupiedStarts,
  );
  if (normalizedExact) return normalizedExact;

  return findBoundedFuzzyMatch(displayText, normDoc, normQuote);
}

/**
 * Deterministically assembles the 8-domain EditableBrief and DeliverablesChecklist
 * exclusively from verified Confirmed items. Any unresolved or unconfirmed domain
 * strictly defaults to "To be confirmed".
 */
export function assembleBriefFromAudit(params: {
  confirmedItems: VerifiedConfirmedItem[];
  unclearItems: VerifiedUnclearItem[];
}): {
  editable_brief: EditableBrief;
  deliverables_checklist: DeliverableChecklistItem[];
} {
  const entries = {} as Record<BriefDomainKey, EditableBriefDomainEntry>;

  for (const domainMeta of BRIEF_DOMAINS) {
    const confirmedForDomain = params.confirmedItems.filter(
      (item) => item.domain === domainMeta.key,
    );
    const unclearForDomain = params.unclearItems.filter(
      (item) => item.domain === domainMeta.key,
    );

    if (confirmedForDomain.length > 0) {
      entries[domainMeta.key] = {
        domain: domainMeta.key,
        label: domainMeta.label,
        status: "Confirmed",
        value: confirmedForDomain.map((item) => item.summary).join("\n"),
        evidence_quotes: confirmedForDomain.map((item) => ({
          quote: item.source_quote,
          start: item.start,
          end: item.end,
          needs_human_check: item.needs_human_check,
        })),
      };
    } else if (unclearForDomain.length > 0) {
      entries[domainMeta.key] = {
        domain: domainMeta.key,
        label: domainMeta.label,
        status: "Unclear",
        value: UNRESOLVED_FALLBACK,
        evidence_quotes: unclearForDomain.map((item) => ({
          quote: item.source_quote,
          start: item.start,
          end: item.end,
          needs_human_check: item.needs_human_check,
        })),
      };
    } else {
      entries[domainMeta.key] = {
        domain: domainMeta.key,
        label: domainMeta.label,
        status: "Missing",
        value: UNRESOLVED_FALLBACK,
        evidence_quotes: [],
      };
    }
  }

  const deliverables_checklist: DeliverableChecklistItem[] = [];
  const seenTitles = new Set<string>();

  for (const item of params.confirmedItems) {
    const candidate = item.deliverable_candidate?.trim();
    if (item.domain !== "deliverables" && !candidate) {
      continue;
    }

    const title = candidate || item.summary;
    const dedupKey = title.toLowerCase();
    if (seenTitles.has(dedupKey)) continue;
    seenTitles.add(dedupKey);

    deliverables_checklist.push({
      id: `deliv-${deliverables_checklist.length + 1}`,
      title,
      done: false,
      source_quote: item.source_quote,
      start: item.start,
      end: item.end,
      needs_human_check: item.needs_human_check,
    });
  }

  return {
    editable_brief: entries as EditableBrief,
    deliverables_checklist,
  };
}

function buildAmbiguityReason(params: {
  vague: boolean;
  hedged: boolean;
  conflictQuotes?: string[];
}): string {
  if (params.conflictQuotes && params.conflictQuotes.length >= 2) {
    return `Conflicting statements cited: ${params.conflictQuotes
      .map((q) => `"${q}"`)
      .join(" vs ")}.`;
  }
  if (params.vague && params.hedged) {
    return "Wording is vague and hedged/conditional — confirm concrete scope.";
  }
  if (params.hedged) {
    return "Hedged or conditional wording — confirm whether required or optional.";
  }
  return "Vague or relative wording — needs concrete measurable details.";
}

/**
 * Verifies every LLM-cited quote mechanically against displayText and computes
 * Missing deterministically across the 23-entry DECISION_CATALOG.
 * Unverified quotes are discarded, counted, and downgraded to Missing / "To be confirmed".
 */
export function verifyAndAssemble(params: {
  displayText: string;
  extraction: LlmExtraction;
  smells: SmellMatch[];
  provider: LlmProvider;
  model: string;
  strippedUnicodeTags: number;
  escapedDelimiters: number;
  latencyMs: number;
  warnings: string[];
}): VerifiedAnalysisResult {
  const normDoc = buildNormalizedDocument(params.displayText);
  const occupiedStarts = new Set<number>();

  const confirmed_items: VerifiedConfirmedItem[] = [];
  const unclear_items: VerifiedUnclearItem[] = [];
  const missing_decisions: MissingDecision[] = [];
  const warnings = [...params.warnings];
  let downgraded_count = 0;

  const decisionsById = new Map<DecisionId, LlmDecisionResult[]>();
  for (const decision of params.extraction.decisions) {
    const existing = decisionsById.get(decision.id) ?? [];
    existing.push(decision);
    decisionsById.set(decision.id, existing);
  }

  for (const entry of DECISION_CATALOG) {
    const candidates = decisionsById.get(entry.id) ?? [];
    const candidate = candidates.find((c) => c.settled) ?? candidates[0];

    if (!candidate || !candidate.settled) {
      missing_decisions.push({
        domain: entry.domain,
        decision_id: entry.id,
        priority: entry.priority,
        topic: `${entry.id}: ${entry.label} not specified`,
        impact: `${entry.priority} decision (${entry.description}) — not stated in request.`,
      });
      continue;
    }

    const rawQuote = candidate.quote?.trim() ? candidate.quote : null;
    const primaryMatch = rawQuote
      ? verifyQuoteSpan(params.displayText, rawQuote, occupiedStarts, normDoc)
      : null;

    if (rawQuote && !primaryMatch) {
      downgraded_count += 1;
    }

    const verifiedConflicts: SpanMatch[] = [];
    for (const cq of candidate.conflict_quotes) {
      const trimmedCq = cq.trim();
      if (!trimmedCq) continue;
      const cqMatch = verifyQuoteSpan(
        params.displayText,
        trimmedCq,
        occupiedStarts,
        normDoc,
      );
      if (!cqMatch) {
        downgraded_count += 1;
        continue;
      }
      if (
        !verifiedConflicts.some(
          (existing) =>
            existing.start === cqMatch.start && existing.end === cqMatch.end,
        )
      ) {
        verifiedConflicts.push(cqMatch);
      }
    }

    // If a primary quote was supplied and verified, include it alongside verified conflicts if distinct.
    if (
      primaryMatch &&
      verifiedConflicts.length > 0 &&
      !verifiedConflicts.some(
        (c) => c.start === primaryMatch.start && c.end === primaryMatch.end,
      )
    ) {
      verifiedConflicts.unshift(primaryMatch);
    }

    // Any decision with >= 2 distinct verified conflicting quotes is Unclear (never Confirmed).
    if (verifiedConflicts.length >= 2) {
      const lead = primaryMatch ?? verifiedConflicts[0];
      occupiedStarts.add(lead.start);
      for (const vc of verifiedConflicts) {
        occupiedStarts.add(vc.start);
      }
      unclear_items.push({
        id: `unclear-${unclear_items.length + 1}`,
        decision_id: entry.id,
        source_quote: lead.matchedText,
        domain: entry.domain,
        summary: `${entry.label}: "${lead.matchedText}"`,
        ambiguity_reason: buildAmbiguityReason({
          vague: candidate.vague,
          hedged: candidate.hedged,
          conflictQuotes: verifiedConflicts.map((c) => c.matchedText),
        }),
        start: lead.start,
        end: lead.end,
        verification_method: lead.method,
        similarity: lead.similarity,
        needs_human_check: verifiedConflicts.some((c) => c.needsHumanCheck),
      });
      continue;
    }

    const resolvedMatch = primaryMatch ?? verifiedConflicts[0] ?? null;
    if (!resolvedMatch) {
      missing_decisions.push({
        domain: entry.domain,
        decision_id: entry.id,
        priority: entry.priority,
        topic: rawQuote
          ? `${entry.id}: ${entry.label} (unverified quote discarded)`
          : `${entry.id}: ${entry.label} not specified`,
        impact: rawQuote
          ? `Cited quote "${rawQuote}" was not found verbatim in the client request. Defaulted to "${UNRESOLVED_FALLBACK}".`
          : `${entry.priority} decision (${entry.description}) — no verifiable quote provided.`,
        ...(rawQuote ? { downgraded_from_quote: rawQuote } : {}),
      });
      continue;
    }

    occupiedStarts.add(resolvedMatch.start);

    if (candidate.vague || candidate.hedged) {
      unclear_items.push({
        id: `unclear-${unclear_items.length + 1}`,
        decision_id: entry.id,
        source_quote: resolvedMatch.matchedText,
        domain: entry.domain,
        summary: `${entry.label}: "${resolvedMatch.matchedText}"`,
        ambiguity_reason: buildAmbiguityReason({
          vague: candidate.vague,
          hedged: candidate.hedged,
        }),
        start: resolvedMatch.start,
        end: resolvedMatch.end,
        verification_method: resolvedMatch.method,
        similarity: resolvedMatch.similarity,
        needs_human_check: resolvedMatch.needsHumanCheck,
      });
      continue;
    }

    confirmed_items.push({
      id: `conf-${confirmed_items.length + 1}`,
      decision_id: entry.id,
      source_quote: resolvedMatch.matchedText,
      domain: entry.domain,
      // Keep Confirmed summary strictly verbatim from verified source substring.
      summary: resolvedMatch.matchedText,
      deliverable_candidate:
        entry.id === "D1" || entry.id === "D2"
          ? resolvedMatch.matchedText
          : null,
      start: resolvedMatch.start,
      end: resolvedMatch.end,
      verification_method: resolvedMatch.method,
      similarity: resolvedMatch.similarity,
      needs_human_check: resolvedMatch.needsHumanCheck,
    });
  }

  for (const extra of params.extraction.extra_items) {
    const match = verifyQuoteSpan(
      params.displayText,
      extra.quote,
      occupiedStarts,
      normDoc,
    );
    if (!match) {
      downgraded_count += 1;
      warnings.push(
        `Discarded unverified extra quote "${extra.quote}" (${extra.domain}): not found in request text.`,
      );
      continue;
    }

    const alreadyCovered =
      confirmed_items.some(
        (c) =>
          c.domain === extra.domain &&
          c.start === match.start &&
          c.end === match.end,
      ) ||
      unclear_items.some(
        (u) =>
          u.domain === extra.domain &&
          u.start === match.start &&
          u.end === match.end,
      );
    if (alreadyCovered) {
      continue;
    }

    occupiedStarts.add(match.start);
    confirmed_items.push({
      id: `conf-${confirmed_items.length + 1}`,
      source_quote: match.matchedText,
      domain: extra.domain,
      summary: match.matchedText,
      deliverable_candidate:
        extra.type === "deliverable" ? match.matchedText : null,
      start: match.start,
      end: match.end,
      verification_method: match.method,
      similarity: match.similarity,
      needs_human_check: match.needsHumanCheck,
    });
  }

  const prioritized_questions = buildFallbackQuestions(
    missing_decisions,
    params.smells,
  );

  const { editable_brief, deliverables_checklist } = assembleBriefFromAudit({
    confirmedItems: confirmed_items,
    unclearItems: unclear_items,
  });

  if (downgraded_count > 0) {
    warnings.push(
      `Verify-Before-Write downgraded ${downgraded_count} unverified claim${downgraded_count === 1 ? "" : "s"} to Missing / "${UNRESOLVED_FALLBACK}".`,
    );
  }

  return VerifiedAnalysisResultSchema.parse({
    display_text: params.displayText,
    confirmed_items,
    unclear_items,
    missing_decisions,
    prioritized_questions,
    smell_matches: params.smells,
    editable_brief,
    deliverables_checklist,
    meta: {
      provider: params.provider,
      model: params.model,
      downgraded_count,
      stripped_unicode_tags: params.strippedUnicodeTags,
      escaped_delimiters: params.escapedDelimiters,
      latency_ms: Math.max(0, Math.round(params.latencyMs)),
      warnings,
    },
  });
}
