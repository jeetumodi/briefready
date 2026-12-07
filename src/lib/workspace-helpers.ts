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

/**
 * Recomputes editable_brief and deliverables_checklist after an inline audit
 * reclassification while preserving any user's manual edits on unaffected domains.
 */
export function syncBriefAfterAuditChange(params: {
  previousBrief: EditableBrief;
  manuallyEditedDomains: Set<BriefDomainKey>;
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
    if (params.manuallyEditedDomains.has(key)) {
      mergedBrief[key] = {
        ...assembled.editable_brief[key],
        value: params.previousBrief[key].value,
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
): string {
  const lines: string[] = [
    "# Project Brief (Evidence-Grounded)",
    "",
    "## Scope & Domain Summary",
    "",
  ];

  for (const meta of BRIEF_DOMAINS) {
    const entry = brief[meta.key];
    lines.push(`### ${meta.label} [${entry.status}]`);
    lines.push(entry.value || UNRESOLVED_FALLBACK);
    if (entry.evidence_quotes.length > 0) {
      lines.push(
        `> Evidence: ${entry.evidence_quotes
          .map((q) => `"${q.quote}" [${q.start}:${q.end}]`)
          .join("; ")}`,
      );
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
      const evidence = item.manual
        ? " — added during review"
        : ` — verified: "${item.source_quote}"`;
      lines.push(`- [${check}] ${item.title}${evidence}`);
    }
  }

  return lines.join("\n").trim();
}

export function formatBriefAsPlainText(
  brief: EditableBrief,
  checklist: UiDeliverableChecklistItem[],
): string {
  const lines: string[] = ["PROJECT BRIEF (EVIDENCE-GROUNDED)", ""];

  for (const meta of BRIEF_DOMAINS) {
    const entry = brief[meta.key];
    lines.push(`${meta.label.toUpperCase()} (${entry.status})`);
    lines.push(entry.value || UNRESOLVED_FALLBACK);
    lines.push("");
  }

  lines.push("DELIVERABLES CHECKLIST");
  if (checklist.length === 0) {
    lines.push(`[ ] ${UNRESOLVED_FALLBACK} (no deliverables confirmed yet)`);
  } else {
    for (const item of checklist) {
      lines.push(`[${item.done ? "x" : " "}] ${item.title}`);
    }
  }

  return lines.join("\n").trim();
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
