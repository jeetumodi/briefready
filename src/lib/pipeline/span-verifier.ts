import { DECISION_CATALOG, type DecisionId } from "./catalog.ts";
import { UNRESOLVED_FALLBACK } from "./hygiene.ts";
import { generateDeterministicQuestions } from "./questions.ts";
import {
  BRIEF_DOMAINS,
  VerifiedAnalysisResultSchema,
  type BriefDomainKey,
  type Claim,
  type ClaimMatchType,
  type DeliverableChecklistItem,
  type DiscardedQuote,
  type EditableBrief,
  type EditableBriefDomainEntry,
  type LlmDecisionResult,
  type LlmExtraction,
  type LlmProvider,
  type MissingDecision,
  type SourceDocument,
  type SourceId,
  type VerificationMethod,
  type VerificationStats,
  type VerifiedAnalysisResult,
  type VerifiedConfirmedItem,
  type VerifiedUnclearItem,
} from "./schema.ts";
import {
  isDelegatedDeferredTerm,
  scanRequirementsSmells,
  smellCategoryToTag,
  type SmellMatch,
} from "./smell-scanner.ts";

export const FUZZY_SIMILARITY_THRESHOLD = 0.92;
export const MIN_QUOTE_CHARS = 3;
export const MAX_QUOTE_CHARS = 300;
const MIN_FUZZY_QUOTE_LENGTH = 6;

const INVISIBLE_STRIP_REGEX =
  /[\u{E0000}-\u{E007F}\u200B-\u200D\u2060\uFEFF\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

export interface SpanMatch {
  matchedText: string;
  start: number;
  end: number;
  method: VerificationMethod;
  similarity: number;
  needsHumanCheck: boolean;
}

export interface SpanVerificationOutcome {
  match: SpanMatch | null;
  reason?: string;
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

interface TokenSpan {
  text: string;
  start: number;
  end: number;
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
 * Normalizes raw text (NFKC, whitespace collapse, curly->straight quotes,
 * dashes, lowercase, and invisible tag/zero-width/bidi removal) while retaining
 * exact [origStart, origEnd] UTF-16 offsets into rawText.
 */
function buildNormalizedDocument(rawText: string): NormalizedDocument {
  const chars: string[] = [];
  const map: CharSpanMapEntry[] = [];

  let i = 0;
  let pendingSpaceStart: number | null = null;
  let pendingSpaceEnd = 0;

  while (i < rawText.length) {
    const codePoint = rawText.codePointAt(i)!;
    const step = codePoint > 0xffff ? 2 : 1;
    const rawSlice = rawText.slice(i, i + step);

    if (INVISIBLE_STRIP_REGEX.test(rawSlice)) {
      i += step;
      continue;
    }

    const nfkcSlice = rawSlice.normalize("NFKC");
    for (const unit of nfkcSlice) {
      if (INVISIBLE_STRIP_REGEX.test(unit)) {
        continue;
      }

      if (/\s/.test(unit)) {
        if (chars.length > 0) {
          if (pendingSpaceStart === null) {
            pendingSpaceStart = i;
          }
          pendingSpaceEnd = i + step;
        }
        continue;
      }

      const mapped = normalizeChar(unit).toLowerCase();
      if (pendingSpaceStart !== null) {
        chars.push(" ");
        map.push({
          char: " ",
          origStart: pendingSpaceStart,
          origEnd: pendingSpaceEnd,
        });
        pendingSpaceStart = null;
      }

      // Push per UTF-16 code unit so normDoc.map.length always equals normDoc.text.length (even for astral emojis).
      for (let k = 0; k < mapped.length; k += 1) {
        const codeUnit = mapped[k];
        chars.push(codeUnit);
        map.push({
          char: codeUnit,
          origStart: i,
          origEnd: i + step,
        });
      }
    }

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

function tokenizeText(text: string): TokenSpan[] {
  const tokens: TokenSpan[] = [];
  const regex = /[\p{L}\p{N}_]+|\.{3}|[^\s\p{L}\p{N}_]/gu;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return tokens;
}

function computeTokenSimilarity(quoteTokens: string[], candTokens: string[]): number {
  const m = quoteTokens.length;
  const n = candTokens.length;
  if (m === 0 && n === 0) return 1;
  if (m === 0 || n === 0) return 0;

  let prev = new Float64Array(n + 1);
  let curr = new Float64Array(n + 1);
  for (let j = 0; j <= n; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const qt = quoteTokens[i - 1];
    for (let j = 1; j <= n; j += 1) {
      const ct = candTokens[j - 1];
      const subCost =
        qt === ct
          ? 0
          : levenshteinDistance(qt, ct) / Math.max(qt.length, ct.length);
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + subCost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return 1 - prev[n] / Math.max(m, n);
}

const MONTH_ALIASES: Record<string, string> = {
  jan: "january",
  january: "january",
  feb: "february",
  february: "february",
  mar: "march",
  march: "march",
  apr: "april",
  april: "april",
  may: "may",
  jun: "june",
  june: "june",
  jul: "july",
  july: "july",
  aug: "august",
  august: "august",
  sep: "september",
  sept: "september",
  september: "september",
  oct: "october",
  october: "october",
  nov: "november",
  november: "november",
  dec: "december",
  december: "december",
};

const TIME_UNIT_ALIASES: Record<string, string> = {
  day: "day",
  days: "day",
  week: "week",
  weeks: "week",
  month: "month",
  months: "month",
  year: "year",
  years: "year",
  hour: "hour",
  hours: "hour",
};

const CRITICAL_TOKEN_REGEX =
  /[$€£¥₹]|\b(?:usd|eur|gbp|inr|cad|aud|chf|jpy)\b|\d+(?:,\d{3})*(?:\.\d+)?[kmb%]?|\d+(?:\.\d+)?[kmb%]?|\b(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(?:days?|weeks?|months?|years?|hours?)\b|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)\b/gi;

export function extractCriticalTokens(text: string): string[] {
  const lower = text.normalize("NFKC").toLowerCase();
  const rawTokens = lower.match(CRITICAL_TOKEN_REGEX) ?? [];
  return rawTokens.map((tok) => {
    if (tok in MONTH_ALIASES) return MONTH_ALIASES[tok];
    if (tok in TIME_UNIT_ALIASES) return TIME_UNIT_ALIASES[tok];
    return tok.replace(/(?<=\d),(?=\d{3}(?:[.,\b]|$|[kmb%]))/g, "");
  });
}

function criticalTokensMatch(quoteText: string, candidateText: string): boolean {
  const quoteCrit = extractCriticalTokens(quoteText);
  const candCrit = extractCriticalTokens(candidateText);
  if (quoteCrit.length !== candCrit.length) {
    return false;
  }
  if (quoteCrit.length === 0) {
    return true;
  }

  const candCounts = new Map<string, number>();
  for (const tok of candCrit) {
    candCounts.set(tok, (candCounts.get(tok) ?? 0) + 1);
  }
  for (const tok of quoteCrit) {
    const remaining = candCounts.get(tok) ?? 0;
    if (remaining <= 0) return false;
    candCounts.set(tok, remaining - 1);
  }
  return true;
}

function findExactMatch(
  rawText: string,
  quote: string,
  occupiedStarts: Set<number>,
): SpanMatch | null {
  const candidates = quote === quote.trim() ? [quote] : [quote, quote.trim()];
  for (const needle of candidates) {
    if (!needle || needle.length < MIN_QUOTE_CHARS || needle.length > MAX_QUOTE_CHARS) {
      continue;
    }
    let searchFrom = 0;
    let firstMatchIdx = -1;
    while (searchFrom <= rawText.length - needle.length) {
      const idx = rawText.indexOf(needle, searchFrom);
      if (idx === -1) break;
      if (firstMatchIdx === -1) firstMatchIdx = idx;
      if (!occupiedStarts.has(idx)) {
        return {
          matchedText: rawText.slice(idx, idx + needle.length),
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
        matchedText: rawText.slice(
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
  rawText: string,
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
    const matchedText = rawText.slice(origStart, origEnd);
    if (matchedText.trim().length <= MAX_QUOTE_CHARS) {
      const span: SpanMatch = {
        matchedText,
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
    }
    searchFrom = idx + 1;
  }

  return firstSpan;
}

function findBoundedFuzzyMatch(
  rawText: string,
  normDoc: NormalizedDocument,
  normQuote: string,
  occupiedStarts: Set<number>,
): { match: SpanMatch | null; rejectedNumericMismatch: boolean } {
  if (normQuote.length < MIN_FUZZY_QUOTE_LENGTH || !normDoc.text) {
    return { match: null, rejectedNumericMismatch: false };
  }

  const quoteTokens = tokenizeText(normQuote);
  const docTokens = tokenizeText(normDoc.text);
  if (quoteTokens.length === 0 || docTokens.length === 0) {
    return { match: null, rejectedNumericMismatch: false };
  }

  const minLen = Math.floor(normQuote.length * 0.85);
  const maxLen = Math.ceil(normQuote.length * 1.15);
  const maxAllowedEdits = Math.floor(
    Math.max(normQuote.length, maxLen) * (1 - FUZZY_SIMILARITY_THRESHOLD),
  );

  if (maxAllowedEdits <= 0) {
    return { match: null, rejectedNumericMismatch: false };
  }

  const quoteTokenTexts = quoteTokens.map((t) => t.text);
  const quoteLenTokens = quoteTokenTexts.length;
  const minWindowTokens = Math.max(1, quoteLenTokens - 2);
  const maxWindowTokens = Math.min(docTokens.length, quoteLenTokens + 2);
  const quoteFreq = buildCharFrequency(normQuote);

  let bestMatch: {
    normStart: number;
    normEnd: number;
    similarity: number;
    unoccupied: boolean;
  } | null = null;
  let rejectedNumericMismatch = false;

  for (let i = 0; i < docTokens.length; i += 1) {
    const startIdx = docTokens[i].start;
    for (
      let w = minWindowTokens;
      w <= maxWindowTokens && i + w <= docTokens.length;
      w += 1
    ) {
      const endIdx = docTokens[i + w - 1].end;
      const len = endIdx - startIdx;
      if (len < minLen) continue;
      if (len > maxLen) break;

      const candidate = normDoc.text.slice(startIdx, endIdx);
      if (!maxCharDiffBound(quoteFreq, candidate, maxAllowedEdits)) {
        continue;
      }

      const charDist = levenshteinDistance(normQuote, candidate);
      const charSim = 1 - charDist / Math.max(normQuote.length, candidate.length);
      if (charSim < FUZZY_SIMILARITY_THRESHOLD) {
        continue;
      }

      const candTokenTexts = docTokens.slice(i, i + w).map((t) => t.text);
      const tokenSim = computeTokenSimilarity(quoteTokenTexts, candTokenTexts);
      if (tokenSim < FUZZY_SIMILARITY_THRESHOLD) {
        continue;
      }

      const combinedSim = Number(Math.min(charSim, tokenSim).toFixed(4));
      if (!criticalTokensMatch(normQuote, candidate)) {
        rejectedNumericMismatch = true;
        continue;
      }

      const origStart = normDoc.map[startIdx].origStart;
      const origEnd = normDoc.map[endIdx - 1].origEnd;
      if (rawText.slice(origStart, origEnd).trim().length > MAX_QUOTE_CHARS) {
        continue;
      }

      const unoccupied = !occupiedStarts.has(origStart);
      if (
        !bestMatch ||
        combinedSim > bestMatch.similarity ||
        (combinedSim === bestMatch.similarity &&
          unoccupied &&
          !bestMatch.unoccupied)
      ) {
        bestMatch = {
          normStart: startIdx,
          normEnd: endIdx,
          similarity: combinedSim,
          unoccupied,
        };
      }
    }
  }

  if (!bestMatch) {
    return { match: null, rejectedNumericMismatch };
  }

  const origStart = normDoc.map[bestMatch.normStart].origStart;
  const origEnd = normDoc.map[bestMatch.normEnd - 1].origEnd;

  return {
    match: {
      matchedText: rawText.slice(origStart, origEnd),
      start: origStart,
      end: origEnd,
      method: "fuzzy",
      similarity: bestMatch.similarity,
      needsHumanCheck: true,
    },
    rejectedNumericMismatch: false,
  };
}

/**
 * Layer 3 Mechanical Span Verifier with explicit rejection reason:
 * 0. Reject empty, < 3 char, or > 300 char quotes
 * 1. Exact substring match in rawText
 * 2. Normalized exact match (NFKC, whitespace collapse, smart quotes/dashes, lowercase, invisible chars)
 * 3. Token-window fuzzy fallback (>= 0.92 similarity + exact number/date/currency match)
 */
export function verifyQuoteSpanWithReason(
  rawText: string,
  quote: string,
  occupiedStarts: Set<number> = new Set(),
  precomputedNormDoc?: NormalizedDocument,
): SpanVerificationOutcome {
  if (!rawText) {
    return { match: null, reason: "Source text is empty." };
  }

  const trimmed = quote ? quote.trim() : "";
  if (!trimmed) {
    return { match: null, reason: "Quote is empty." };
  }
  if (trimmed.length < MIN_QUOTE_CHARS) {
    return {
      match: null,
      reason: `Quote shorter than ${MIN_QUOTE_CHARS} characters (minimum ${MIN_QUOTE_CHARS}).`,
    };
  }
  if (trimmed.length > MAX_QUOTE_CHARS) {
    return {
      match: null,
      reason: `Quote exceeds ${MAX_QUOTE_CHARS} characters (maximum ${MAX_QUOTE_CHARS}).`,
    };
  }

  const exact = findExactMatch(rawText, quote, occupiedStarts);
  if (exact) return { match: exact };

  const normDoc = precomputedNormDoc ?? buildNormalizedDocument(rawText);
  const normQuote = normalizeQuoteString(quote);
  if (normQuote.length < MIN_QUOTE_CHARS) {
    return {
      match: null,
      reason: `Quote shorter than ${MIN_QUOTE_CHARS} normalized characters.`,
    };
  }

  const normalizedExact = findNormalizedExactMatch(
    rawText,
    normDoc,
    normQuote,
    occupiedStarts,
  );
  if (normalizedExact) return { match: normalizedExact };

  const fuzzyOutcome = findBoundedFuzzyMatch(
    rawText,
    normDoc,
    normQuote,
    occupiedStarts,
  );
  if (fuzzyOutcome.match) {
    return { match: fuzzyOutcome.match };
  }

  return {
    match: null,
    reason: fuzzyOutcome.rejectedNumericMismatch
      ? "Quoted number, date, or currency does not match source text."
      : "Quote not found in source text.",
  };
}

/**
 * Layer 3 Mechanical Span Verifier:
 * Returns verified SpanMatch with offsets pointing into rawText, or null if rejected.
 */
export function verifyQuoteSpan(
  rawText: string,
  quote: string,
  occupiedStarts: Set<number> = new Set(),
  precomputedNormDoc?: NormalizedDocument,
): SpanMatch | null {
  return verifyQuoteSpanWithReason(
    rawText,
    quote,
    occupiedStarts,
    precomputedNormDoc,
  ).match;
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

    if (unclearForDomain.length > 0) {
      const combinedQuotes = [
        ...unclearForDomain.map((item) => ({
          quote: item.source_quote,
          ...(item.source_id ? { source_id: item.source_id } : {}),
          start: item.start,
          end: item.end,
          needs_human_check: item.needs_human_check,
        })),
        ...confirmedForDomain.map((item) => ({
          quote: item.source_quote,
          ...(item.source_id ? { source_id: item.source_id } : {}),
          start: item.start,
          end: item.end,
          needs_human_check: item.needs_human_check,
        })),
      ];
      entries[domainMeta.key] = {
        domain: domainMeta.key,
        label: domainMeta.label,
        status: "Unclear",
        value: UNRESOLVED_FALLBACK,
        original_value: UNRESOLVED_FALLBACK,
        user_added: false,
        evidence_quotes: combinedQuotes,
      };
    } else if (confirmedForDomain.length > 0) {
      const confirmedValue = confirmedForDomain
        .map((item) => item.source_quote)
        .join("\n");
      entries[domainMeta.key] = {
        domain: domainMeta.key,
        label: domainMeta.label,
        status: "Confirmed",
        value: confirmedValue,
        original_value: confirmedValue,
        user_added: false,
        evidence_quotes: confirmedForDomain.map((item) => ({
          quote: item.source_quote,
          ...(item.source_id ? { source_id: item.source_id } : {}),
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
        original_value: UNRESOLVED_FALLBACK,
        user_added: false,
        evidence_quotes: [],
      };
    }
  }

  const deliverables_checklist: DeliverableChecklistItem[] = [];
  const seenTitles = new Set<string>();

  for (const item of params.confirmedItems) {
    if (
      item.domain !== "deliverables" &&
      item.domain !== "features" &&
      !item.deliverable_candidate?.trim()
    ) {
      continue;
    }

    const title = item.source_quote;
    const dedupKey = title.toLowerCase();
    if (seenTitles.has(dedupKey)) continue;
    seenTitles.add(dedupKey);

    deliverables_checklist.push({
      id: `deliv-${deliverables_checklist.length + 1}`,
      title,
      done: false,
      status: "confirmed",
      source_quote: item.source_quote,
      ...(item.source_id ? { source_id: item.source_id } : {}),
      start: item.start,
      end: item.end,
      needs_human_check: item.needs_human_check,
    });
  }

  for (const item of params.unclearItems) {
    if (item.domain !== "deliverables" && item.domain !== "features") {
      continue;
    }

    const dedupKey = item.source_quote.toLowerCase();
    if (seenTitles.has(dedupKey)) continue;
    seenTitles.add(dedupKey);

    deliverables_checklist.push({
      id: `deliv-${deliverables_checklist.length + 1}`,
      title: `(TBC) ${item.source_quote}`,
      done: false,
      status: "unclear",
      source_quote: item.source_quote,
      ...(item.source_id ? { source_id: item.source_id } : {}),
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
  overlappingSmells?: SmellMatch[];
  matchedText?: string;
  conflictQuotes?: string[];
}): string {
  if (params.conflictQuotes && params.conflictQuotes.length >= 2) {
    return `Conflicting statements cited: ${params.conflictQuotes
      .map((q) => `"${q}"`)
      .join(" vs ")}.`;
  }

  const smells = params.overlappingSmells ?? [];
  const deferredSmell = smells.find((s) => s.category === "deferred");
  if (deferredSmell) {
    const textToCheck = `${deferredSmell.matchedText} ${params.matchedText ?? ""}`;
    return isDelegatedDeferredTerm(textToCheck)
      ? "The client left this to you. Get the choice confirmed in writing."
      : "The client left this open.";
  }

  if (smells.some((s) => s.category === "relative_date")) {
    return "Relative timeframe needs a concrete calendar date.";
  }

  if (params.vague && params.hedged) {
    return "Wording is vague and hedged/conditional — confirm concrete scope.";
  }
  if (params.hedged) {
    return "Hedged or conditional wording — confirm whether required or optional.";
  }
  return "Vague or relative wording — needs concrete measurable details.";
}

function collectSmellOverlap(params: {
  smells: SmellMatch[];
  start: number;
  end: number;
  llmVague: boolean;
  llmHedged: boolean;
}): {
  overlappingSmells: SmellMatch[];
  smellTags: string[];
  isUnclear: boolean;
} {
  const overlappingSmells = params.smells.filter(
    (s) => s.start < params.end && s.end > params.start,
  );
  const tagSet = new Set<string>();
  for (const smell of overlappingSmells) {
    tagSet.add(smellCategoryToTag(smell.category));
  }
  if (params.llmVague) {
    tagSet.add("vague");
  }
  if (params.llmHedged) {
    tagSet.add("hedge");
  }
  return {
    overlappingSmells,
    smellTags: Array.from(tagSet),
    isUnclear: params.llmVague || params.llmHedged || overlappingSmells.length > 0,
  };
}

function toClaimMatchType(method: VerificationMethod): ClaimMatchType {
  switch (method) {
    case "exact":
      return "exact";
    case "normalized_exact":
      return "normalized";
    case "fuzzy":
      return "fuzzy";
  }
}

interface SourceBucket {
  id: SourceId;
  text: string;
  normDoc: NormalizedDocument;
  smells: SmellMatch[];
  occupiedStarts: Set<number>;
}

/**
 * Verifies every LLM-cited quote mechanically against its own source text and computes
 * Missing deterministically across the 23-entry DECISION_CATALOG.
 * Unverified, short (<3), or oversized (>300) quotes are pushed to `discarded` and never to `claims`.
 */
export function verifyAndAssemble(params: {
  displayText: string;
  sources?: SourceDocument[];
  extraction: LlmExtraction;
  smells: SmellMatch[];
  provider: LlmProvider;
  model: string;
  strippedUnicodeTags: number;
  escapedDelimiters: number;
  latencyMs: number;
  warnings: string[];
}): VerifiedAnalysisResult {
  const sourceBuckets = new Map<SourceId, SourceBucket>();
  if (params.sources && params.sources.length > 0) {
    for (const src of params.sources) {
      sourceBuckets.set(src.id, {
        id: src.id,
        text: src.text,
        normDoc: buildNormalizedDocument(src.text),
        smells:
          src.id === "A" ? params.smells : scanRequirementsSmells(src.text),
        occupiedStarts: new Set<number>(),
      });
    }
  }
  if (!sourceBuckets.has("A")) {
    sourceBuckets.set("A", {
      id: "A",
      text: params.displayText,
      normDoc: buildNormalizedDocument(params.displayText),
      smells: params.smells,
      occupiedStarts: new Set<number>(),
    });
  }

  const confirmed_items: VerifiedConfirmedItem[] = [];
  const unclear_items: VerifiedUnclearItem[] = [];
  const missing_decisions: MissingDecision[] = [];
  const claims: Claim[] = [];
  const discarded: DiscardedQuote[] = [];
  const warnings = [...params.warnings];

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

    const sourceId: SourceId = candidate.source_id ?? "A";
    const bucket = sourceBuckets.get(sourceId);
    const rawQuote = candidate.quote;

    if (!bucket) {
      if (rawQuote !== null) {
        discarded.push({
          quote: rawQuote,
          why: `Cited source "${sourceId}" was not provided.`,
          decisionId: entry.id,
          domain: entry.domain,
          sourceId,
        });
      }
      missing_decisions.push({
        domain: entry.domain,
        decision_id: entry.id,
        priority: entry.priority,
        topic: `${entry.id}: ${entry.label} (unverified quote discarded)`,
        impact: `Cited source "${sourceId}" was not provided. Defaulted to "${UNRESOLVED_FALLBACK}".`,
        ...(rawQuote ? { downgraded_from_quote: rawQuote } : {}),
      });
      continue;
    }

    let primaryMatch: SpanMatch | null = null;
    if (rawQuote !== null) {
      const outcome = verifyQuoteSpanWithReason(
        bucket.text,
        rawQuote,
        bucket.occupiedStarts,
        bucket.normDoc,
      );
      if (outcome.match) {
        primaryMatch = outcome.match;
      } else {
        discarded.push({
          quote: rawQuote,
          why: outcome.reason ?? "Quote not found in source text.",
          decisionId: entry.id,
          domain: entry.domain,
          sourceId,
        });
      }
    }

    const verifiedConflicts: SpanMatch[] = [];
    for (const cq of candidate.conflict_quotes) {
      if (rawQuote !== null && cq === rawQuote) {
        continue;
      }
      const cqOutcome = verifyQuoteSpanWithReason(
        bucket.text,
        cq,
        bucket.occupiedStarts,
        bucket.normDoc,
      );
      if (!cqOutcome.match) {
        discarded.push({
          quote: cq,
          why: cqOutcome.reason ?? "Quote not found in source text.",
          decisionId: entry.id,
          domain: entry.domain,
          sourceId,
        });
        continue;
      }
      const cqMatch = cqOutcome.match;
      if (
        !verifiedConflicts.some(
          (existing) =>
            existing.start === cqMatch.start && existing.end === cqMatch.end,
        )
      ) {
        verifiedConflicts.push(cqMatch);
      }
    }

    if (
      primaryMatch &&
      verifiedConflicts.length > 0 &&
      !verifiedConflicts.some(
        (c) => c.start === primaryMatch.start && c.end === primaryMatch.end,
      )
    ) {
      verifiedConflicts.unshift(primaryMatch);
    }

    if (verifiedConflicts.length >= 2) {
      const lead = primaryMatch ?? verifiedConflicts[0];
      bucket.occupiedStarts.add(lead.start);
      for (const vc of verifiedConflicts) {
        bucket.occupiedStarts.add(vc.start);
      }
      const itemId = `unclear-${unclear_items.length + 1}`;
      const reason = buildAmbiguityReason({
        vague: candidate.vague,
        hedged: candidate.hedged,
        conflictQuotes: verifiedConflicts.map((c) => c.matchedText),
      });
      unclear_items.push({
        id: itemId,
        decision_id: entry.id,
        source_quote: lead.matchedText,
        source_id: sourceId,
        domain: entry.domain,
        summary: `${entry.label}: "${lead.matchedText}"`,
        ambiguity_reason: reason,
        start: lead.start,
        end: lead.end,
        verification_method: lead.method,
        similarity: lead.similarity,
        needs_human_check: verifiedConflicts.some((c) => c.needsHumanCheck),
      });
      claims.push({
        id: itemId,
        domain: entry.domain,
        decisionId: entry.id,
        status: "unclear",
        quote: lead.matchedText,
        sourceId,
        start: lead.start,
        end: lead.end,
        matchType: toClaimMatchType(lead.method),
        smellTags: ["conflict"],
        reason,
      });
      continue;
    }

    const resolvedMatch = primaryMatch ?? verifiedConflicts[0] ?? null;
    if (!resolvedMatch) {
      const hasRawQuote = rawQuote !== null && rawQuote.trim().length > 0;
      missing_decisions.push({
        domain: entry.domain,
        decision_id: entry.id,
        priority: entry.priority,
        topic:
          rawQuote !== null
            ? `${entry.id}: ${entry.label} (unverified quote discarded)`
            : `${entry.id}: ${entry.label} not specified`,
        impact:
          hasRawQuote
            ? `Cited quote "${rawQuote}" was rejected. Defaulted to "${UNRESOLVED_FALLBACK}".`
            : rawQuote !== null
              ? `Cited quote was empty or too short. Defaulted to "${UNRESOLVED_FALLBACK}".`
              : `${entry.priority} decision (${entry.description}) — no verifiable quote provided.`,
        ...(hasRawQuote ? { downgraded_from_quote: rawQuote } : {}),
      });
      continue;
    }

    bucket.occupiedStarts.add(resolvedMatch.start);

    const overlap = collectSmellOverlap({
      smells: bucket.smells,
      start: resolvedMatch.start,
      end: resolvedMatch.end,
      llmVague: candidate.vague,
      llmHedged: candidate.hedged,
    });

    if (overlap.isUnclear) {
      const itemId = `unclear-${unclear_items.length + 1}`;
      const reason = buildAmbiguityReason({
        vague: candidate.vague,
        hedged: candidate.hedged,
        overlappingSmells: overlap.overlappingSmells,
        matchedText: resolvedMatch.matchedText,
      });

      unclear_items.push({
        id: itemId,
        decision_id: entry.id,
        source_quote: resolvedMatch.matchedText,
        source_id: sourceId,
        domain: entry.domain,
        summary: `${entry.label}: "${resolvedMatch.matchedText}"`,
        ambiguity_reason: reason,
        start: resolvedMatch.start,
        end: resolvedMatch.end,
        verification_method: resolvedMatch.method,
        similarity: resolvedMatch.similarity,
        needs_human_check: resolvedMatch.needsHumanCheck,
      });
      claims.push({
        id: itemId,
        domain: entry.domain,
        decisionId: entry.id,
        status: "unclear",
        quote: resolvedMatch.matchedText,
        sourceId,
        start: resolvedMatch.start,
        end: resolvedMatch.end,
        matchType: toClaimMatchType(resolvedMatch.method),
        smellTags: overlap.smellTags,
        reason,
      });
      continue;
    }

    const itemId = `conf-${confirmed_items.length + 1}`;
    confirmed_items.push({
      id: itemId,
      decision_id: entry.id,
      source_quote: resolvedMatch.matchedText,
      source_id: sourceId,
      domain: entry.domain,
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
    claims.push({
      id: itemId,
      domain: entry.domain,
      decisionId: entry.id,
      status: "confirmed",
      quote: resolvedMatch.matchedText,
      sourceId,
      start: resolvedMatch.start,
      end: resolvedMatch.end,
      matchType: toClaimMatchType(resolvedMatch.method),
      smellTags: [],
      reason: `Verified against source ${sourceId} (${resolvedMatch.method}).`,
    });
  }

  for (const extra of params.extraction.extra_items) {
    const sourceId: SourceId = extra.source_id ?? "A";
    const bucket = sourceBuckets.get(sourceId);
    if (!bucket) {
      discarded.push({
        quote: extra.quote,
        why: `Cited source "${sourceId}" was not provided.`,
        domain: extra.domain,
        sourceId,
      });
      continue;
    }

    const outcome = verifyQuoteSpanWithReason(
      bucket.text,
      extra.quote,
      bucket.occupiedStarts,
      bucket.normDoc,
    );
    if (!outcome.match) {
      discarded.push({
        quote: extra.quote,
        why: outcome.reason ?? "Quote not found in source text.",
        domain: extra.domain,
        sourceId,
      });
      warnings.push(
        `Discarded unverified extra quote "${extra.quote}" (${extra.domain}): ${outcome.reason ?? "not found in request text."}`,
      );
      continue;
    }

    const match = outcome.match;
    const alreadyCovered =
      confirmed_items.some(
        (c) =>
          (c.source_id ?? "A") === sourceId &&
          c.domain === extra.domain &&
          c.start === match.start &&
          c.end === match.end,
      ) ||
      unclear_items.some(
        (u) =>
          (u.source_id ?? "A") === sourceId &&
          u.domain === extra.domain &&
          u.start === match.start &&
          u.end === match.end,
      );
    if (alreadyCovered) {
      continue;
    }

    bucket.occupiedStarts.add(match.start);
    const extraOverlap = collectSmellOverlap({
      smells: bucket.smells,
      start: match.start,
      end: match.end,
      llmVague: false,
      llmHedged: false,
    });

    if (extraOverlap.isUnclear) {
      const itemId = `unclear-${unclear_items.length + 1}`;
      const reason = buildAmbiguityReason({
        vague: false,
        hedged: false,
        overlappingSmells: extraOverlap.overlappingSmells,
        matchedText: match.matchedText,
      });
      unclear_items.push({
        id: itemId,
        source_quote: match.matchedText,
        source_id: sourceId,
        domain: extra.domain,
        summary: `${extra.type}: "${match.matchedText}"`,
        ambiguity_reason: reason,
        start: match.start,
        end: match.end,
        verification_method: match.method,
        similarity: match.similarity,
        needs_human_check: match.needsHumanCheck,
      });
      claims.push({
        id: itemId,
        domain: extra.domain,
        status: "unclear",
        quote: match.matchedText,
        sourceId,
        start: match.start,
        end: match.end,
        matchType: toClaimMatchType(match.method),
        smellTags: extraOverlap.smellTags,
        reason,
      });
      continue;
    }

    const itemId = `conf-${confirmed_items.length + 1}`;
    confirmed_items.push({
      id: itemId,
      source_quote: match.matchedText,
      source_id: sourceId,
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
    claims.push({
      id: itemId,
      domain: extra.domain,
      status: "confirmed",
      quote: match.matchedText,
      sourceId,
      start: match.start,
      end: match.end,
      matchType: toClaimMatchType(match.method),
      smellTags: [],
      reason: `Verified extra ${extra.type} against source ${sourceId} (${match.method}).`,
    });
  }

  // Flag duplicate spans cited across multiple decisions/items while keeping all of them.
  const spanCounts = new Map<string, number>();
  for (const claim of claims) {
    if (claim.start === undefined || claim.end === undefined) continue;
    const key = `${claim.sourceId ?? "A"}:${claim.start}:${claim.end}`;
    spanCounts.set(key, (spanCounts.get(key) ?? 0) + 1);
  }

  const flaggedDuplicateKeys = new Set<string>();
  for (const claim of claims) {
    if (claim.start === undefined || claim.end === undefined) continue;
    const key = `${claim.sourceId ?? "A"}:${claim.start}:${claim.end}`;
    if ((spanCounts.get(key) ?? 0) > 1) {
      claim.duplicateSpan = true;
      if (!flaggedDuplicateKeys.has(key)) {
        flaggedDuplicateKeys.add(key);
        warnings.push(
          `Duplicate span [${claim.sourceId ?? "A"}:${claim.start}:${claim.end}] cited by multiple decisions.`,
        );
      }
    }
  }
  for (const item of confirmed_items) {
    const key = `${item.source_id ?? "A"}:${item.start}:${item.end}`;
    if ((spanCounts.get(key) ?? 0) > 1) {
      item.duplicate_span = true;
    }
  }
  for (const item of unclear_items) {
    const key = `${item.source_id ?? "A"}:${item.start}:${item.end}`;
    if ((spanCounts.get(key) ?? 0) > 1) {
      item.duplicate_span = true;
    }
  }

  const exactCount = claims.filter((c) => c.matchType === "exact").length;
  const normalizedCount = claims.filter((c) => c.matchType === "normalized").length;
  const fuzzyCount = claims.filter((c) => c.matchType === "fuzzy").length;
  const stats: VerificationStats = {
    verified: claims.length,
    discarded: discarded.length,
    exact: exactCount,
    normalized: normalizedCount,
    fuzzy: fuzzyCount,
  };

  const prioritized_questions = generateDeterministicQuestions({
    claims,
    missingDecisions: missing_decisions,
  });

  const { editable_brief, deliverables_checklist } = assembleBriefFromAudit({
    confirmedItems: confirmed_items,
    unclearItems: unclear_items,
  });

  const downgraded_count = discarded.length;
  if (downgraded_count > 0) {
    warnings.push(
      `Verify-Before-Write downgraded ${downgraded_count} unverified claim${downgraded_count === 1 ? "" : "s"} to Missing / "${UNRESOLVED_FALLBACK}".`,
    );
  }

  return VerifiedAnalysisResultSchema.parse({
    display_text: params.displayText,
    claims,
    discarded,
    stats,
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
