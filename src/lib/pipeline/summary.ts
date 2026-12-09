import { DECISION_MAP, type DecisionId } from "./catalog.ts";
import { getReadinessVerdict } from "./questions.ts";
import {
  BRIEF_DOMAINS,
  BRIEF_DOMAIN_MAP,
  type BriefDomainKey,
  type Claim,
  type EditableBrief,
  type PrioritizedQuestion,
  type SourceId,
  type VerifiedAnalysisResult,
  type VerifiedConfirmedItem,
  type VerifiedUnclearItem,
} from "./schema.ts";

export interface SummaryQuoteRef {
  text: string;
  source: SourceId;
}

export interface SummaryAreaRef {
  domain: BriefDomainKey;
  label: string;
  userChanged?: boolean;
}

export interface SummaryUnclearRef {
  domain: BriefDomainKey;
  label: string;
  quote: string;
  source: SourceId;
  userChanged?: boolean;
}

export interface SummaryConflictRef {
  domain: BriefDomainKey;
  decisionId?: DecisionId;
  topicLabel: string;
  quoteA: string;
  quoteB: string;
}

export interface SummaryScopeRiskRef {
  id: "T2" | "R3" | "R4" | "C1";
  label: string;
}

export interface SummaryRevisionInput {
  resolved?: number;
  newConflicts?: number;
}

export interface SummaryModel {
  verdict: "ready" | "almost" | "not_ready" | "insufficient";
  verdictLabel: string;
  reasonSentence: string;
  openP1: number;
  allClear: boolean;
  conflicts: SummaryConflictRef[];
  asked: { primary?: SummaryQuoteRef; also: SummaryQuoteRef[] };
  areas: {
    confirmed: SummaryAreaRef[];
    unclear: SummaryUnclearRef[];
    missing: SummaryAreaRef[];
    counts: { confirmed: number; unclear: number; missing: number };
  };
  scopeRisks: SummaryScopeRiskRef[];
  topQuestions: { id: string; text: string }[];
  totalQuestions: number;
  offlineNotice: string | null;
  trust: {
    verified: number;
    removed: number;
    mode: "gemini" | "groq" | "offline";
  };
  sinceReply?: { resolved: number; newConflicts: number };
}

export interface BuildSummaryOptions {
  brief?: EditableBrief;
  confirmedItems?: VerifiedConfirmedItem[];
  unclearItems?: VerifiedUnclearItem[];
  claims?: Claim[];
  questions?: PrioritizedQuestion[];
  excludedQuestionIds?: ReadonlySet<string> | ReadonlyArray<string>;
  userOverriddenDomains?:
    | ReadonlySet<BriefDomainKey>
    | ReadonlyArray<BriefDomainKey>;
  sourceTexts?: ReadonlyArray<string>;
  revisions?: ReadonlyArray<SummaryRevisionInput> | SummaryRevisionInput;
}

const ALSO_STATED_PRIORITY: readonly DecisionId[] = ["D2", "F1", "L1"];

const TRACKED_SCOPE_RISKS: ReadonlyArray<{
  id: "T2" | "R3" | "R4" | "C1";
  domain: BriefDomainKey;
  label: string;
}> = [
  { id: "T2", domain: "technical", label: "Hosting" },
  { id: "R3", domain: "responsibilities_acceptance", label: "Revisions" },
  {
    id: "R4",
    domain: "responsibilities_acceptance",
    label: "Support after launch",
  },
  { id: "C1", domain: "content", label: "Text/copy" },
];

const TOPIC_LABEL_MAP: Partial<Record<DecisionId, string>> = {
  D1: "project type",
  D2: "page count",
  D3: "delivery format",
  F1: "core features",
  F2: "integrations",
  F3: "user accounts",
  C1: "text/copy",
  C2: "photos and branding",
  C3: "languages",
  A1: "target audience",
  A2: "look and feel",
  A3: "devices and browsers",
  T1: "platform",
  T2: "hosting",
  T3: "existing tools",
  L1: "deadline",
  L2: "milestones",
  B1: "budget",
  B2: "payment terms",
  R1: "approver",
  R2: "sign-off bar",
  R3: "revisions",
  R4: "support after launch",
};

function toReadonlySet<T>(input?: ReadonlySet<T> | ReadonlyArray<T>): Set<T> {
  if (!input) return new Set();
  if (input instanceof Set) return new Set(input);
  return new Set(input);
}

function mapProviderMode(
  provider: VerifiedAnalysisResult["meta"]["provider"],
): "gemini" | "groq" | "offline" {
  switch (provider) {
    case "gemini":
      return "gemini";
    case "groq":
      return "groq";
    case "offline-fallback":
      return "offline";
  }
}

function parseConflictQuotesFromReason(
  reason: string,
  allowedSources: readonly string[],
): { quoteA: string; quoteB: string } | null {
  const structuredMatch =
    /^Conflicting statements cited:\s*(.+?)\.\s*Clarify which applies\.$/i.exec(
      reason.trim(),
    );
  const searchArea = structuredMatch ? structuredMatch[1] : reason;

  const extracted: string[] = [];
  if (structuredMatch) {
    const parts = searchArea.split(/"\s+vs\s+"/);
    for (const rawPart of parts) {
      const cleaned = rawPart.replace(/^"+|"+$/g, "").trim();
      if (cleaned) extracted.push(cleaned);
    }
  } else {
    const quoteRegex = /"([^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = quoteRegex.exec(searchArea)) !== null) {
      if (match[1].trim()) {
        extracted.push(match[1].trim());
      }
    }
  }

  const grounded =
    allowedSources.length > 0
      ? extracted.filter((q) => allowedSources.some((src) => src.includes(q)))
      : extracted;

  if (grounded.length < 2) {
    return null;
  }

  return { quoteA: grounded[0], quoteB: grounded[1] };
}

function extractConflicts(params: {
  claims: Claim[];
  unclearItems: VerifiedUnclearItem[];
  allowedSources: readonly string[];
}): SummaryConflictRef[] {
  const seenKeys = new Set<string>();
  const conflicts: SummaryConflictRef[] = [];

  for (const claim of params.claims) {
    if (!claim.smellTags.includes("conflict")) continue;
    const pair = parseConflictQuotesFromReason(
      claim.reason,
      params.allowedSources,
    );
    if (!pair) continue;

    const dedupKey = `${claim.decisionId ?? claim.domain}:${pair.quoteA}=>${pair.quoteB}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const topicLabel = claim.decisionId
      ? (TOPIC_LABEL_MAP[claim.decisionId] ??
        DECISION_MAP[claim.decisionId].label.toLowerCase())
      : BRIEF_DOMAIN_MAP[claim.domain].label.toLowerCase();

    conflicts.push({
      domain: claim.domain,
      ...(claim.decisionId ? { decisionId: claim.decisionId } : {}),
      topicLabel,
      quoteA: pair.quoteA,
      quoteB: pair.quoteB,
    });
  }

  for (const item of params.unclearItems) {
    if (!item.ambiguity_reason.startsWith("Conflicting statements cited:")) {
      continue;
    }
    const pair = parseConflictQuotesFromReason(
      item.ambiguity_reason,
      params.allowedSources,
    );
    if (!pair) continue;

    const dedupKey = `${item.decision_id ?? item.domain}:${pair.quoteA}=>${pair.quoteB}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const topicLabel = item.decision_id
      ? (TOPIC_LABEL_MAP[item.decision_id] ??
        DECISION_MAP[item.decision_id].label.toLowerCase())
      : BRIEF_DOMAIN_MAP[item.domain].label.toLowerCase();

    conflicts.push({
      domain: item.domain,
      ...(item.decision_id ? { decisionId: item.decision_id } : {}),
      topicLabel,
      quoteA: pair.quoteA,
      quoteB: pair.quoteB,
    });
  }

  return conflicts;
}

function extractAskedQuotes(params: {
  confirmedItems: VerifiedConfirmedItem[];
  claims: Claim[];
}): { primary?: SummaryQuoteRef; also: SummaryQuoteRef[] } {
  const candidates: Array<{
    text: string;
    source: SourceId;
    decisionId?: DecisionId;
  }> = [];
  const seenText = new Set<string>();

  for (const item of params.confirmedItems) {
    const key = item.source_quote.toLowerCase();
    if (seenText.has(key)) continue;
    seenText.add(key);
    candidates.push({
      text: item.source_quote,
      source: item.source_id ?? "A",
      decisionId: item.decision_id,
    });
  }

  for (const claim of params.claims) {
    if (claim.status !== "confirmed" || !claim.quote) continue;
    const key = claim.quote.toLowerCase();
    if (seenText.has(key)) continue;
    seenText.add(key);
    candidates.push({
      text: claim.quote,
      source: claim.sourceId ?? "A",
      decisionId: claim.decisionId,
    });
  }

  const d1Index = candidates.findIndex((c) => c.decisionId === "D1");
  let primary: SummaryQuoteRef | undefined;
  const remaining = [...candidates];

  if (d1Index >= 0) {
    const [d1] = remaining.splice(d1Index, 1);
    primary = { text: d1.text, source: d1.source };
  }

  const also: SummaryQuoteRef[] = [];
  const pickedIndexes = new Set<number>();

  for (const preferredId of ALSO_STATED_PRIORITY) {
    if (also.length >= 3) break;
    const idx = remaining.findIndex(
      (c, i) => !pickedIndexes.has(i) && c.decisionId === preferredId,
    );
    if (idx >= 0) {
      pickedIndexes.add(idx);
      also.push({
        text: remaining[idx].text,
        source: remaining[idx].source,
      });
    }
  }

  for (let i = 0; i < remaining.length && also.length < 3; i++) {
    if (pickedIndexes.has(i)) continue;
    also.push({
      text: remaining[i].text,
      source: remaining[i].source,
    });
  }

  return {
    ...(primary ? { primary } : {}),
    also,
  };
}

function buildSinceReply(
  revisions?: ReadonlyArray<SummaryRevisionInput> | SummaryRevisionInput,
): { resolved: number; newConflicts: number } | undefined {
  if (!revisions) return undefined;
  if (Array.isArray(revisions)) {
    if (revisions.length === 0) return undefined;
    const latest = revisions[revisions.length - 1];
    return {
      resolved: Math.max(0, latest.resolved ?? 0),
      newConflicts: Math.max(0, latest.newConflicts ?? 0),
    };
  }
  const single = revisions as SummaryRevisionInput;
  return {
    resolved: Math.max(0, single.resolved ?? 0),
    newConflicts: Math.max(0, single.newConflicts ?? 0),
  };
}

function detectInsufficientInput(params: {
  displayText: string;
  confirmedItems: VerifiedConfirmedItem[];
  unclearItems: VerifiedUnclearItem[];
}): boolean {
  const trimmed = params.displayText.trim();
  if (trimmed.length < 15) return true;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return (
    params.confirmedItems.length === 0 &&
    params.unclearItems.length === 0 &&
    (trimmed.length < 30 || wordCount < 5)
  );
}

/**
 * Pure summary builder per docs/08_SUMMARY_SECTION.md §§3–4.
 * Fixed templates and verified source substrings only — zero LLM calls or UI state.
 */
export function buildSummary(
  result: VerifiedAnalysisResult,
  options: BuildSummaryOptions = {},
): SummaryModel {
  const brief = options.brief ?? result.editable_brief;
  const confirmedItems = options.confirmedItems ?? result.confirmed_items;
  const unclearItems = options.unclearItems ?? result.unclear_items;
  const claims = options.claims ?? result.claims;
  const questions = options.questions ?? result.prioritized_questions;
  const excludedSet = toReadonlySet(options.excludedQuestionIds);
  const overriddenSet = toReadonlySet(options.userOverriddenDomains);
  const allowedSources = options.sourceTexts ?? [result.display_text];

  const mode = mapProviderMode(result.meta.provider);
  const trust = {
    verified: result.stats.verified,
    removed: result.stats.discarded,
    mode,
  };
  const offlineNotice =
    mode === "offline"
      ? "Offline mode: simpler results, still checked against the client's message."
      : null;

  const confirmedAreas: SummaryAreaRef[] = [];
  const missingAreas: SummaryAreaRef[] = [];
  const primaryUnclearQuotes: SummaryUnclearRef[] = [];
  const extraUnclearQuotes: SummaryUnclearRef[] = [];
  const seenUnclearQuotes = new Set<string>();
  let unclearAreaCount = 0;

  for (const meta of BRIEF_DOMAINS) {
    const entry = brief[meta.key];
    const domainConfirmed = confirmedItems.filter((i) => i.domain === meta.key);
    const domainUnclear = unclearItems.filter((i) => i.domain === meta.key);
    const userChanged = Boolean(
      entry.user_added ||
        overriddenSet.has(meta.key) ||
        claims.some((c) => c.domain === meta.key && c.userOverridden),
    );

    let worstStatus: "Confirmed" | "Unclear" | "Missing";
    if (entry.user_added && entry.status === "Confirmed") {
      worstStatus = "Confirmed";
    } else if (domainUnclear.length > 0) {
      worstStatus = "Unclear";
    } else if (domainConfirmed.length > 0) {
      worstStatus = "Confirmed";
    } else {
      worstStatus = entry.status;
    }

    if (worstStatus === "Confirmed") {
      confirmedAreas.push({
        domain: meta.key,
        label: meta.label,
        ...(userChanged ? { userChanged: true } : {}),
      });
    } else if (worstStatus === "Unclear") {
      unclearAreaCount += 1;
      if (domainUnclear.length > 0) {
        domainUnclear.forEach((item, index) => {
          const quoteKey = `${meta.key}:${item.source_quote.toLowerCase()}`;
          if (seenUnclearQuotes.has(quoteKey)) return;
          seenUnclearQuotes.add(quoteKey);
          const ref: SummaryUnclearRef = {
            domain: meta.key,
            label: meta.label,
            quote: item.source_quote,
            source: item.source_id ?? "A",
            ...(userChanged ? { userChanged: true } : {}),
          };
          if (index === 0) {
            primaryUnclearQuotes.push(ref);
          } else {
            extraUnclearQuotes.push(ref);
          }
        });
      } else {
        const fallbackQuote = entry.evidence_quotes[0]?.quote ?? meta.label;
        const fallbackSource = entry.evidence_quotes[0]?.source_id ?? "A";
        primaryUnclearQuotes.push({
          domain: meta.key,
          label: meta.label,
          quote: fallbackQuote,
          source: fallbackSource,
          ...(userChanged ? { userChanged: true } : {}),
        });
      }
    } else {
      missingAreas.push({
        domain: meta.key,
        label: meta.label,
        ...(userChanged ? { userChanged: true } : {}),
      });
    }
  }

  const unclearList = [...primaryUnclearQuotes, ...extraUnclearQuotes];
  const insufficient = detectInsufficientInput({
    displayText: result.display_text,
    confirmedItems,
    unclearItems,
  });

  const conflicts = extractConflicts({
    claims,
    unclearItems,
    allowedSources,
  });
  const asked = extractAskedQuotes({ confirmedItems, claims });

  const scopeRisks: SummaryScopeRiskRef[] = TRACKED_SCOPE_RISKS.filter(
    (risk) => {
      const hasConfirmedClaim = claims.some(
        (c) => c.decisionId === risk.id && c.status === "confirmed",
      );
      const hasConfirmedItem = confirmedItems.some(
        (i) => i.decision_id === risk.id,
      );
      const domainEntry = brief[risk.domain];
      const userConfirmedDomain = Boolean(
        domainEntry.user_added && domainEntry.status === "Confirmed",
      );
      return !hasConfirmedClaim && !hasConfirmedItem && !userConfirmedDomain;
    },
  ).map((risk) => ({ id: risk.id, label: risk.label }));

  const includedAskFirst = questions.filter(
    (q) => q.priority === "P1" && !excludedSet.has(q.id),
  );
  const openP1 = includedAskFirst.length;
  const topQuestions = includedAskFirst.slice(0, 3).map((q) => ({
    id: q.id,
    text: q.question,
  }));

  const readinessLabel = getReadinessVerdict(openP1);
  let verdict: SummaryModel["verdict"];
  let verdictLabel: string;
  let reasonSentence: string;
  let allClear = false;

  if (insufficient) {
    verdict = "insufficient";
    verdictLabel = "";
    reasonSentence =
      "There isn't enough text to review yet. Add more detail from the client.";
  } else if (readinessLabel === "Ready to start") {
    verdict = "ready";
    verdictLabel = "Ready to start";
    reasonSentence = "No open questions.";
    allClear = true;
  } else if (readinessLabel === "Almost ready") {
    verdict = "almost";
    verdictLabel = "Almost ready";
    reasonSentence =
      openP1 === 1
        ? "1 thing needs an answer before you start."
        : `${openP1} things need an answer before you start.`;
  } else {
    verdict = "not_ready";
    verdictLabel = "Not ready yet";
    reasonSentence = `${openP1} things need an answer before you start.`;
  }

  const sinceReply = buildSinceReply(options.revisions);

  return {
    verdict,
    verdictLabel,
    reasonSentence,
    openP1,
    allClear,
    conflicts,
    asked,
    areas: {
      confirmed: confirmedAreas,
      unclear: unclearList,
      missing: missingAreas,
      counts: {
        confirmed: confirmedAreas.length,
        unclear: unclearAreaCount,
        missing: missingAreas.length,
      },
    },
    scopeRisks: allClear ? [] : scopeRisks,
    topQuestions: allClear ? [] : topQuestions,
    totalQuestions: questions.length,
    offlineNotice,
    trust,
    ...(sinceReply ? { sinceReply } : {}),
  };
}

function formatAreaListPreview(areas: ReadonlyArray<SummaryAreaRef>): string {
  const shown = areas.slice(0, 3).map((area) =>
    area.userChanged ? `${area.label} (changed by you)` : area.label,
  );
  if (areas.length > 3) {
    shown.push(`+${areas.length - 3} more`);
  }
  return shown.join(", ");
}

function formatUnclearListPreview(
  unclear: ReadonlyArray<SummaryUnclearRef>,
): string {
  const shown = unclear
    .slice(0, 3)
    .map((item) =>
      item.userChanged
        ? `“${item.quote}” (changed by you)`
        : `“${item.quote}”`,
    );
  if (unclear.length > 3) {
    shown.push(`+${unclear.length - 3} more`);
  }
  return shown.join(", ");
}

function formatQuestionSingleLine(text: string): string {
  return text.replace(/\s*\n+\s*/g, " ").trim();
}

export function summaryToText(
  model: SummaryModel,
  options: { dateLabel?: string } = {},
): string {
  const dateLabel = options.dateLabel ?? new Date().toISOString().slice(0, 10);

  if (model.verdict === "insufficient") {
    return [
      `BriefReady summary — ${dateLabel}`,
      model.reasonSentence,
    ].join("\n");
  }

  const statusLine = model.allClear
    ? `Status: ${model.verdictLabel} — ${model.reasonSentence}`
    : `Status: ${model.verdictLabel} — ${model.reasonSentence}`;

  const lines: string[] = [`BriefReady summary — ${dateLabel}`, statusLine];

  for (const conflict of model.conflicts) {
    lines.push(
      `Conflict (${conflict.topicLabel}): “${conflict.quoteA}” vs “${conflict.quoteB}”`,
    );
  }

  lines.push("");

  if (model.asked.primary) {
    lines.push(`Client asked for: “${model.asked.primary.text}”`);
  } else {
    lines.push("The request doesn't clearly say what is being built.");
  }

  if (model.asked.also.length > 0) {
    lines.push(
      `Also stated: ${model.asked.also.map((q) => `“${q.text}”`).join(" · ")}`,
    );
  }

  lines.push("");

  if (model.areas.confirmed.length > 0) {
    lines.push(`Clear: ${formatAreaListPreview(model.areas.confirmed)}`);
  }
  if (model.areas.unclear.length > 0) {
    lines.push(
      `Could mean different things: ${formatUnclearListPreview(model.areas.unclear)}`,
    );
  }
  if (model.areas.missing.length > 0) {
    lines.push(`Not mentioned: ${formatAreaListPreview(model.areas.missing)}`);
  }

  if (model.scopeRisks.length > 0) {
    lines.push("");
    lines.push(
      `Scope risks not mentioned: ${model.scopeRisks.map((r) => r.label).join(", ")}`,
    );
  }

  if (model.allClear) {
    lines.push("");
    lines.push("No open questions.");
  } else if (model.topQuestions.length > 0) {
    lines.push("");
    lines.push("Ask first:");
    model.topQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${formatQuestionSingleLine(q.text)}`);
    });
  }

  if (model.sinceReply) {
    lines.push("");
    lines.push(
      `Since the client replied: ${model.sinceReply.resolved} items resolved, ${model.sinceReply.newConflicts} new conflict${model.sinceReply.newConflicts === 1 ? "" : "s"}.`,
    );
  }

  if (model.offlineNotice) {
    lines.push("");
    lines.push(model.offlineNotice);
  }

  return lines.join("\n").trim();
}

export function summaryToMarkdown(
  model: SummaryModel,
  options: { dateLabel?: string } = {},
): string {
  const dateLabel = options.dateLabel ?? new Date().toISOString().slice(0, 10);

  if (model.verdict === "insufficient") {
    return [`## BriefReady summary — ${dateLabel}`, "", model.reasonSentence].join(
      "\n",
    );
  }

  const lines: string[] = [
    `## BriefReady summary — ${dateLabel}`,
    "",
    `**Status:** ${model.verdictLabel} — ${model.reasonSentence}`,
  ];

  for (const conflict of model.conflicts) {
    lines.push(
      `- **Conflict (${conflict.topicLabel}):** “${conflict.quoteA}” vs “${conflict.quoteB}”`,
    );
  }

  lines.push("");

  if (model.asked.primary) {
    lines.push(`**Client asked for:** “${model.asked.primary.text}”`);
  } else {
    lines.push("The request doesn't clearly say what is being built.");
  }

  if (model.asked.also.length > 0) {
    lines.push(
      `**Also stated:** ${model.asked.also.map((q) => `“${q.text}”`).join(" · ")}`,
    );
  }

  lines.push("");

  if (model.areas.confirmed.length > 0) {
    lines.push(`- **Clear:** ${formatAreaListPreview(model.areas.confirmed)}`);
  }
  if (model.areas.unclear.length > 0) {
    lines.push(
      `- **Could mean different things:** ${formatUnclearListPreview(model.areas.unclear)}`,
    );
  }
  if (model.areas.missing.length > 0) {
    lines.push(
      `- **Not mentioned:** ${formatAreaListPreview(model.areas.missing)}`,
    );
  }

  if (model.scopeRisks.length > 0) {
    lines.push("");
    lines.push(
      `**Scope risks not mentioned:** ${model.scopeRisks.map((r) => r.label).join(", ")}`,
    );
  }

  if (model.allClear) {
    lines.push("");
    lines.push("No open questions.");
  } else if (model.topQuestions.length > 0) {
    lines.push("");
    lines.push("### Ask first");
    model.topQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${formatQuestionSingleLine(q.text)}`);
    });
  }

  if (model.sinceReply) {
    lines.push("");
    lines.push(
      `**Since the client replied:** ${model.sinceReply.resolved} items resolved, ${model.sinceReply.newConflicts} new conflict${model.sinceReply.newConflicts === 1 ? "" : "s"}.`,
    );
  }

  if (model.offlineNotice) {
    lines.push("");
    lines.push(`> ${model.offlineNotice}`);
  }

  return lines.join("\n").trim();
}
