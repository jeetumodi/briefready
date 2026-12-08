import { UNRESOLVED_FALLBACK } from "./pipeline/hygiene.ts";
import {
  BRIEF_DOMAINS,
  BRIEF_DOMAIN_MAP,
  type BriefDomainKey,
  type DeliverableChecklistItem,
  type EditableBrief,
  type MissingDecision,
  type PrioritizedQuestion,
  type VerificationMethod,
  type VerificationStats,
  type VerifiedAnalysisResult,
  type VerifiedConfirmedItem,
  type VerifiedUnclearItem,
} from "./pipeline/schema.ts";
import { assembleBriefFromAudit } from "./pipeline/span-verifier.ts";

export interface SourceHighlightSpan {
  id: string;
  start: number;
  end: number;
  status: "Confirmed" | "Unclear";
  domainLabel: string;
  summary: string;
}

export interface RenderedTextSegment {
  key: string;
  text: string;
  start: number;
  end: number;
  highlight: SourceHighlightSpan | null;
  isHighlightStart: boolean;
}

/**
 * Splits displayText into non-overlapping segments across all highlight boundaries
 * so overlapping Confirmed/Unclear spans render cleanly with deterministic priority.
 */
export function buildSourceHighlightSegments(
  displayText: string,
  highlights: SourceHighlightSpan[],
  activeHighlightId: string | null,
): RenderedTextSegment[] {
  if (!displayText) return [];

  const validHighlights = highlights.filter(
    (h) => h.start >= 0 && h.end <= displayText.length && h.start < h.end,
  );

  if (validHighlights.length === 0) {
    return [
      {
        key: "plain-0",
        text: displayText,
        start: 0,
        end: displayText.length,
        highlight: null,
        isHighlightStart: false,
      },
    ];
  }

  const boundarySet = new Set<number>([0, displayText.length]);
  for (const h of validHighlights) {
    boundarySet.add(h.start);
    boundarySet.add(h.end);
  }
  const boundaries = Array.from(boundarySet).sort((a, b) => a - b);

  const seenStartIds = new Set<string>();
  const segments: RenderedTextSegment[] = [];

  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    if (start >= end) continue;

    const covering = validHighlights.filter(
      (h) => h.start <= start && h.end >= end,
    );

    let chosen: SourceHighlightSpan | null = null;
    if (covering.length > 0) {
      covering.sort((a, b) => {
        if (a.id === activeHighlightId) return -1;
        if (b.id === activeHighlightId) return 1;
        if (a.status !== b.status) {
          return a.status === "Confirmed" ? -1 : 1;
        }
        return a.start - b.start;
      });
      chosen = covering[0];
    }

    const isHighlightStart = chosen ? !seenStartIds.has(chosen.id) : false;
    if (chosen && isHighlightStart) {
      seenStartIds.add(chosen.id);
    }

    segments.push({
      key: `${start}-${end}-${chosen?.id ?? "plain"}`,
      text: displayText.slice(start, end),
      start,
      end,
      highlight: chosen,
      isHighlightStart,
    });
  }

  return segments;
}

export interface VerifiedSpanMemory {
  source_quote: string;
  domain: BriefDomainKey;
  summary: string;
  deliverable_candidate?: string | null;
  ambiguity_reason?: string;
  start: number;
  end: number;
  verification_method: VerificationMethod;
  similarity: number;
  needs_human_check: boolean;
}

export interface UiMissingDecision extends MissingDecision {
  id: string;
  verifiedSpan?: VerifiedSpanMemory;
}

export const BRIEF_HEADER_DISCLAIMER =
  "Draft: contains only client-stated details. Unconfirmed items are marked To be confirmed.";

export interface ReadinessSummary {
  confirmedDomains: number;
  totalDomains: number;
  openP1Questions: number;
  text: string;
}

export function computeReadinessSummary(
  brief: EditableBrief,
  questions: PrioritizedQuestion[],
): ReadinessSummary {
  const confirmedDomains = BRIEF_DOMAINS.filter(
    (meta) => brief[meta.key].status === "Confirmed",
  ).length;
  const totalDomains = BRIEF_DOMAINS.length;
  const openP1Questions = questions.filter((q) => q.priority === "P1").length;
  return {
    confirmedDomains,
    totalDomains,
    openP1Questions,
    text: `${confirmedDomains} of ${totalDomains} domains confirmed. ${openP1Questions} P1 question${openP1Questions === 1 ? "" : "s"} open.`,
  };
}

/**
 * Recomputes editable_brief and deliverables_checklist after an inline audit
 * reclassification while preserving any user's manual edits and user-added promotions.
 */
export function syncBriefAfterAuditChange(params: {
  previousBrief: EditableBrief;
  manuallyEditedDomains: Set<BriefDomainKey>;
  userAddedDomains?: Set<BriefDomainKey>;
  confirmedItems: VerifiedConfirmedItem[];
  unclearItems: VerifiedUnclearItem[];
}): {
  editable_brief: EditableBrief;
  deliverables_checklist: DeliverableChecklistItem[];
} {
  const assembled = assembleBriefFromAudit({
    confirmedItems: params.confirmedItems,
    unclearItems: params.unclearItems,
  });

  const mergedBrief = { ...assembled.editable_brief };
  for (const domainMeta of BRIEF_DOMAINS) {
    const key = domainMeta.key;
    const prev = params.previousBrief[key];
    const next = assembled.editable_brief[key];
    const isManual = params.manuallyEditedDomains.has(key);
    const isUserAdded =
      Boolean(params.userAddedDomains?.has(key)) || Boolean(prev.user_added);

    if (isManual) {
      mergedBrief[key] = {
        ...next,
        status: isUserAdded ? "Confirmed" : next.status,
        value: prev.value,
        original_value: prev.original_value ?? next.original_value,
        user_added: isUserAdded,
      };
    } else if (isUserAdded && next.status === "Confirmed") {
      mergedBrief[key] = {
        ...next,
        user_added: true,
      };
    }
  }

  return {
    editable_brief: mergedBrief,
    deliverables_checklist: assembled.deliverables_checklist,
  };
}

export function extractMissingDecisionsWithIds(
  result: VerifiedAnalysisResult,
): UiMissingDecision[] {
  return result.missing_decisions.map((item, idx) => ({
    ...item,
    id: `missing-${idx + 1}`,
  }));
}

export interface UiDeliverableChecklistItem extends DeliverableChecklistItem {
  manual?: boolean;
}

export function formatBriefAsMarkdown(
  brief: EditableBrief,
  checklist: UiDeliverableChecklistItem[],
  questions: PrioritizedQuestion[] = [],
): string {
  const readiness = computeReadinessSummary(brief, questions);
  const lines: string[] = [
    "# Project Brief (Evidence-Grounded)",
    "",
    `> ${BRIEF_HEADER_DISCLAIMER}`,
    `> ${readiness.text}`,
    "",
    "## Scope & Domain Summary",
    "",
  ];

  for (const meta of BRIEF_DOMAINS) {
    const entry = brief[meta.key];
    const userTag = entry.user_added ? " (User-added)" : "";
    lines.push(`### ${meta.label} [${entry.status}]${userTag}`);

    if (entry.status === "Confirmed") {
      const isEdited =
        entry.original_value !== undefined &&
        entry.value !== entry.original_value;
      if (entry.user_added) {
        lines.push(`- ${meta.label}: ${entry.value || UNRESOLVED_FALLBACK} *(User-added)*`);
      } else if (isEdited) {
        lines.push(`- ${meta.label}: ${entry.value || UNRESOLVED_FALLBACK}`);
        if (entry.evidence_quotes.length > 0) {
          lines.push(
            `> Evidence: ${entry.evidence_quotes
              .map((q) => `"${q.quote}" [${q.source_id ?? "A"}:${q.start}–${q.end}]`)
              .join("; ")}`,
          );
        }
      } else if (entry.evidence_quotes.length > 0) {
        for (const q of entry.evidence_quotes) {
          lines.push(
            `- ${meta.label}: "${q.quote}" [${q.source_id ?? "A"}:${q.start}–${q.end}]`,
          );
        }
      } else {
        lines.push(`- ${meta.label}: ${entry.value || UNRESOLVED_FALLBACK}`);
      }
    } else if (entry.status === "Unclear") {
      if (entry.evidence_quotes.length > 0) {
        const quoted = entry.evidence_quotes
          .map((q) => `"${q.quote}"`)
          .join("; ");
        lines.push(
          `- ${meta.label}: **${UNRESOLVED_FALLBACK}** (client said ${quoted})`,
        );
      } else {
        lines.push(`- ${meta.label}: **${UNRESOLVED_FALLBACK}**`);
      }
    } else {
      lines.push(`- ${meta.label}: **${UNRESOLVED_FALLBACK}**`);
    }
    lines.push("");
  }

  lines.push("## Deliverables Checklist");
  lines.push("");
  if (checklist.length === 0) {
    lines.push(`- [ ] ${UNRESOLVED_FALLBACK} (no deliverables confirmed yet)`);
  } else {
    for (const item of checklist) {
      const check = item.done ? "x" : " ";
      const isUnclear =
        item.status === "unclear" || item.title.startsWith("(TBC) ");
      const displayTitle =
        isUnclear && !item.title.startsWith("(TBC) ")
          ? `(TBC) ${item.title}`
          : item.title;
      const evidence = item.manual
        ? " — added during review"
        : ` — [${item.source_id ?? "A"}:${item.start}–${item.end}]`;
      lines.push(`- [${check}] ${displayTitle}${evidence}`);
    }
  }

  return lines.join("\n").trim();
}

export function formatBriefAsPlainText(
  brief: EditableBrief,
  checklist: UiDeliverableChecklistItem[],
  questions: PrioritizedQuestion[] = [],
): string {
  const readiness = computeReadinessSummary(brief, questions);
  const lines: string[] = [
    "PROJECT BRIEF (EVIDENCE-GROUNDED)",
    BRIEF_HEADER_DISCLAIMER,
    readiness.text,
    "",
  ];

  for (const meta of BRIEF_DOMAINS) {
    const entry = brief[meta.key];
    const userTag = entry.user_added ? " [User-added]" : "";
    lines.push(`${meta.label.toUpperCase()} (${entry.status})${userTag}`);

    if (entry.status === "Confirmed") {
      if (entry.user_added) {
        lines.push(`${entry.value || UNRESOLVED_FALLBACK} [User-added]`);
      } else if (
        entry.original_value === undefined ||
        entry.value === entry.original_value
      ) {
        if (entry.evidence_quotes.length > 0) {
          for (const q of entry.evidence_quotes) {
            lines.push(
              `- ${meta.label}: "${q.quote}" [${q.source_id ?? "A"}:${q.start}–${q.end}]`,
            );
          }
        } else {
          lines.push(entry.value || UNRESOLVED_FALLBACK);
        }
      } else {
        lines.push(entry.value || UNRESOLVED_FALLBACK);
      }
    } else if (entry.status === "Unclear" && entry.evidence_quotes.length > 0) {
      const quoted = entry.evidence_quotes.map((q) => `"${q.quote}"`).join("; ");
      lines.push(`${UNRESOLVED_FALLBACK} (client said ${quoted})`);
    } else {
      lines.push(UNRESOLVED_FALLBACK);
    }
    lines.push("");
  }

  lines.push("DELIVERABLES CHECKLIST");
  if (checklist.length === 0) {
    lines.push(`[ ] ${UNRESOLVED_FALLBACK} (no deliverables confirmed yet)`);
  } else {
    for (const item of checklist) {
      const isUnclear =
        item.status === "unclear" || item.title.startsWith("(TBC) ");
      const displayTitle =
        isUnclear && !item.title.startsWith("(TBC) ")
          ? `(TBC) ${item.title}`
          : item.title;
      lines.push(`[${item.done ? "x" : " "}] ${displayTitle}`);
    }
  }

  return lines.join("\n").trim();
}

export function buildHighlightAriaLabel(
  span: SourceHighlightSpan,
  quoteText: string,
): string {
  return `${span.status}: ${span.domainLabel}, quote: ${quoteText}`;
}

export function formatTrustStripSummary(params: {
  stats: VerificationStats;
  readiness: ReadinessSummary;
}): {
  summaryLine: string;
  discardedNotice: string | null;
} {
  const totalChecked = params.stats.verified + params.stats.discarded;
  const summaryLine = `${params.stats.verified} of ${totalChecked} quotes verified · ${params.stats.discarded} discarded · ${params.readiness.confirmedDomains}/${params.readiness.totalDomains} domains confirmed · ${params.readiness.openP1Questions} P1 questions open`;
  const discardedNotice =
    params.stats.discarded > 0
      ? `${params.stats.discarded} AI suggestion${params.stats.discarded === 1 ? " was" : "s were"} removed because ${params.stats.discarded === 1 ? "it" : "they"} could not be found in your text.`
      : null;

  return { summaryLine, discardedNotice };
}

export function getModeBannerInfo(
  meta: VerifiedAnalysisResult["meta"],
): { label: string; message: string } | null {
  if (meta.provider === "offline-fallback") {
    return {
      label: "Offline mode",
      message:
        "Offline mode: AI quota reached. Results are simpler but still verified.",
    };
  }
  if (meta.provider === "groq") {
    return {
      label: "Failover mode",
      message: `Failover mode: primary Gemini unavailable — using Groq (${meta.model}). Quotes remain verified.`,
    };
  }
  return null;
}

export function filterIncludedQuestions(
  questions: PrioritizedQuestion[],
  excludedIds: Set<string>,
): PrioritizedQuestion[] {
  if (excludedIds.size === 0) return questions;
  return questions.filter((q) => !excludedIds.has(q.id));
}

export type QuestionCopyFormat = "email" | "chat" | "markdown";

export function formatQuestionsForCopy(
  questions: PrioritizedQuestion[],
  format: QuestionCopyFormat,
): string {
  const p1 = questions.filter((q) => q.priority === "P1");
  const p2 = questions.filter((q) => q.priority === "P2");

  if (format === "markdown") {
    const lines: string[] = ["## Client Clarification Questions", ""];
    if (p1.length > 0) {
      lines.push("### P1 — Quote & Start Blockers");
      p1.forEach((q, idx) => {
        lines.push(
          `${idx + 1}. **${BRIEF_DOMAIN_MAP[q.domain].label}:** ${q.question}`,
        );
      });
      lines.push("");
    }
    if (p2.length > 0) {
      lines.push("### P2 — Scope Clarifications");
      p2.forEach((q, idx) => {
        lines.push(
          `${idx + 1}. **${BRIEF_DOMAIN_MAP[q.domain].label}:** ${q.question}`,
        );
      });
    }
    return lines.join("\n").trim();
  }

  if (format === "chat") {
    const lines: string[] = [
      "Thanks for sharing the details! Before we finalize the quote and timeline, could you clarify a few quick points?",
      "",
    ];
    if (p1.length > 0) {
      lines.push("*Needed to quote / kick off (P1):*");
      p1.forEach((q, idx) => {
        lines.push(`${idx + 1}. ${q.question}`);
      });
      lines.push("");
    }
    if (p2.length > 0) {
      lines.push("*Helpful scope clarifications (P2):*");
      p2.forEach((q, idx) => {
        lines.push(`${idx + 1}. ${q.question}`);
      });
    }
    return lines.join("\n").trim();
  }

  // Email format (default)
  const lines: string[] = [
    "Subject: Quick clarifications before we finalize scope & estimate",
    "",
    "Hi there,",
    "",
    "Thank you for sending over the project request. To make sure our quote and timeline reflect exactly what you need without guesswork, could you please confirm the following points?",
    "",
  ];

  if (p1.length > 0) {
    lines.push("Priority 1 — Required before quoting / starting:");
    p1.forEach((q, idx) => {
      lines.push(
        `  ${idx + 1}. [${BRIEF_DOMAIN_MAP[q.domain].label}] ${q.question}`,
      );
    });
    lines.push("");
  }

  if (p2.length > 0) {
    lines.push("Priority 2 — Scope & acceptance clarifications:");
    p2.forEach((q, idx) => {
      lines.push(
        `  ${idx + 1}. [${BRIEF_DOMAIN_MAP[q.domain].label}] ${q.question}`,
      );
    });
    lines.push("");
  }

  lines.push(
    "Once you share these details, we'll lock in the confirmed project brief and next steps.",
    "",
    "Best regards,",
  );

  return lines.join("\n");
}
