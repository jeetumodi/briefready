"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import {
  BRIEF_DOMAIN_MAP,
  type AuditStatus,
  type VerifiedConfirmedItem,
  type VerifiedUnclearItem,
} from "@/lib/pipeline/schema";
import type { SmellMatch } from "@/lib/pipeline/smell-scanner";
import type { UiMissingDecision } from "@/lib/workspace-helpers";
import { StatusBadge } from "./StatusBadge";

type FilterOption = "All" | AuditStatus;

interface AuditPanelProps {
  confirmedItems: VerifiedConfirmedItem[];
  unclearItems: VerifiedUnclearItem[];
  missingDecisions: UiMissingDecision[];
  smellMatches: SmellMatch[];
  activeHighlightId: string | null;
  focusRequestSeq?: number;
  onSelectHighlight: (highlightId: string) => void;
  onReclassify: (
    itemId: string,
    fromStatus: AuditStatus,
    toStatus: AuditStatus,
  ) => void;
}

export function AuditPanel({
  confirmedItems,
  unclearItems,
  missingDecisions,
  smellMatches,
  activeHighlightId,
  focusRequestSeq = 0,
  onSelectHighlight,
  onReclassify,
}: AuditPanelProps) {
  const [filterState, setFilterState] = useState<{
    filter: FilterOption;
    focusSeq: number;
  }>({ filter: "All", focusSeq: 0 });
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const effectiveFilter: FilterOption =
    filterState.focusSeq === focusRequestSeq ? filterState.filter : "All";

  useEffect(() => {
    if (focusRequestSeq <= 0 || !activeHighlightId) return;
    const target = cardRefs.current[activeHighlightId];
    if (target) {
      target.scrollIntoView({ block: "center" });
      target.focus({ preventScroll: true });
    }
  }, [focusRequestSeq, activeHighlightId]);

  const counts = useMemo(
    () => ({
      All:
        confirmedItems.length + unclearItems.length + missingDecisions.length,
      Confirmed: confirmedItems.length,
      Unclear: unclearItems.length,
      Missing: missingDecisions.length,
    }),
    [confirmedItems.length, unclearItems.length, missingDecisions.length],
  );

  const filterButtons: FilterOption[] = ["All", "Confirmed", "Unclear", "Missing"];

  const showConfirmed = effectiveFilter === "All" || effectiveFilter === "Confirmed";
  const showUnclear = effectiveFilter === "All" || effectiveFilter === "Unclear";
  const showMissing = effectiveFilter === "All" || effectiveFilter === "Missing";

  return (
    <div className="flex flex-col gap-4">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface px-3 py-2.5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter audit items by verification status"
        >
          {filterButtons.map((option) => {
            const active = effectiveFilter === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() =>
                  setFilterState({
                    filter: option,
                    focusSeq: focusRequestSeq,
                  })
                }
                className={`inline-flex min-h-[28px] items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                  active
                    ? "border-ink bg-ink text-surface"
                    : "border-line bg-canvas text-ink hover:border-line-strong hover:bg-subtle"
                }`}
              >
                <span>{option}</span>
                <span
                  className={`font-mono text-xs ${
                    active ? "text-surface" : "text-ink-2"
                  }`}
                >
                  {counts[option]}
                </span>
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-2">
          <ShieldCheck className="h-3.5 w-3.5 text-ok-line" aria-hidden="true" />
          Exact-first span verified
        </span>
      </div>

      {/* Deterministic ISO 29148 Smells Summary */}
      {smellMatches.length > 0 && (
        <div className="rounded-md border border-warn-border bg-warn-bg px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-warn-text">
              ISO/IEC/IEEE 29148 Vague Terms Flagged ({smellMatches.length})
            </span>
            <span className="font-mono text-xs text-warn-text">
              Deterministic regex layer
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {smellMatches.map((smell) => (
              <span
                key={smell.id}
                title={`${smell.category}: ${smell.reason}`}
                className="inline-flex items-center gap-1 rounded border border-warn-border bg-surface px-2 py-0.5 font-mono text-xs text-warn-text"
              >
                <span>&ldquo;{smell.matchedText}&rdquo;</span>
                <span className="text-ink-2">
                  [{smell.start}:{smell.end}]
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Confirmed Cards */}
      {showConfirmed &&
        confirmedItems.map((item) => {
          const isActive = activeHighlightId === item.id;
          return (
            <article
              key={item.id}
              ref={(node) => {
                cardRefs.current[item.id] = node;
              }}
              tabIndex={-1}
              className={`rounded-md border bg-surface p-3.5 ${
                isActive
                  ? "border-ink ring-2 ring-focus"
                  : "border-line"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="Confirmed" compact />
                  <span className="text-xs font-semibold text-ink">
                    {BRIEF_DOMAIN_MAP[item.domain].label}
                  </span>
                  {item.decision_id && (
                    <span className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink-2">
                      {item.decision_id}
                    </span>
                  )}
                  {item.duplicate_span && (
                    <span className="rounded border border-info-border bg-info-bg px-1.5 py-0.5 font-mono text-xs font-medium text-info-text">
                      Duplicate span
                    </span>
                  )}
                  {item.needs_human_check && (
                    <span className="rounded border border-warn-border bg-warn-bg px-1.5 py-0.5 font-mono text-xs font-medium text-warn-text">
                      Fuzzy {Math.round(item.similarity * 100)}% — Check
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Confirmed", "Unclear")}
                    className="min-h-[28px] rounded border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
                  >
                    Mark Unclear
                  </button>
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Confirmed", "Missing")}
                    className="min-h-[28px] rounded border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-miss-text hover:border-miss-border hover:bg-miss-bg"
                  >
                    Mark Missing
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectHighlight(item.id)}
                className="mb-2 flex min-h-[32px] w-full items-start justify-between gap-2 rounded border border-line bg-canvas px-2.5 py-1.5 text-left hover:border-line-strong hover:bg-subtle"
              >
                <span className="font-mono text-[13px] text-ink">
                  &ldquo;{item.source_quote}&rdquo;
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-link">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  [{item.source_id ?? "A"}:{item.start}–{item.end}]
                </span>
              </button>

              <p className="text-sm text-ink">{item.summary}</p>
            </article>
          );
        })}

      {/* Unclear Cards */}
      {showUnclear &&
        unclearItems.map((item) => {
          const isActive = activeHighlightId === item.id;
          return (
            <article
              key={item.id}
              ref={(node) => {
                cardRefs.current[item.id] = node;
              }}
              tabIndex={-1}
              className={`rounded-md border bg-surface p-3.5 ${
                isActive
                  ? "border-ink ring-2 ring-focus"
                  : "border-line"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="Unclear" compact />
                  <span className="text-xs font-semibold text-ink">
                    {BRIEF_DOMAIN_MAP[item.domain].label}
                  </span>
                  {item.decision_id && (
                    <span className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink-2">
                      {item.decision_id}
                    </span>
                  )}
                  {item.duplicate_span && (
                    <span className="rounded border border-info-border bg-info-bg px-1.5 py-0.5 font-mono text-xs font-medium text-info-text">
                      Duplicate span
                    </span>
                  )}
                  {item.needs_human_check && (
                    <span className="rounded border border-warn-border bg-warn-bg px-1.5 py-0.5 font-mono text-xs font-medium text-warn-text">
                      Fuzzy {Math.round(item.similarity * 100)}% — Check
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Unclear", "Confirmed")}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded border border-ok-border bg-ok-bg px-2.5 py-1 text-xs font-medium text-ok-text hover:bg-ok-hover"
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Unclear", "Missing")}
                    className="min-h-[28px] rounded border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-miss-text hover:border-miss-border hover:bg-miss-bg"
                  >
                    Mark Missing
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectHighlight(item.id)}
                className="mb-2 flex min-h-[32px] w-full items-start justify-between gap-2 rounded border border-line bg-canvas px-2.5 py-1.5 text-left hover:border-line-strong hover:bg-subtle"
              >
                <span className="font-mono text-[13px] text-ink">
                  &ldquo;{item.source_quote}&rdquo;
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-link">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  [{item.source_id ?? "A"}:{item.start}–{item.end}]
                </span>
              </button>

              <p className="text-sm font-medium text-ink">
                {item.summary}
              </p>
              <p className="mt-1 text-xs text-ink-2">
                {item.ambiguity_reason}
              </p>
            </article>
          );
        })}

      {/* Missing Cards */}
      {showMissing &&
        missingDecisions.map((item) => {
          const canRestore = Boolean(item.verifiedSpan);
          return (
            <article
              key={item.id}
              className="rounded-md border border-line bg-surface p-3.5"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="Missing" compact />
                  <span className="text-xs font-semibold text-ink">
                    {BRIEF_DOMAIN_MAP[item.domain].label}
                  </span>
                  {item.decision_id && (
                    <span className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink-2">
                      {item.decision_id}
                    </span>
                  )}
                  {item.downgraded_from_quote && (
                    <span className="inline-flex items-center gap-1 rounded border border-miss-border bg-miss-bg px-2 py-0.5 font-mono text-xs font-medium text-miss-text">
                      <AlertCircle className="h-3 w-3" aria-hidden="true" />
                      Downgraded unverified quote
                    </span>
                  )}
                </div>

                {canRestore ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onReclassify(item.id, "Missing", "Confirmed")}
                      className="min-h-[28px] rounded border border-ok-border bg-ok-bg px-2.5 py-1 text-xs font-medium text-ok-text hover:bg-ok-hover"
                    >
                      Restore Confirmed
                    </button>
                    <button
                      type="button"
                      onClick={() => onReclassify(item.id, "Missing", "Unclear")}
                      className="min-h-[28px] rounded border border-warn-border bg-warn-bg px-2.5 py-1 text-xs font-medium text-warn-text"
                    >
                      Restore Unclear
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-2">
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    Nothing in your text settles this.
                  </span>
                )}
              </div>

              <p className="text-sm font-medium text-ink">{item.topic}</p>
              <p className="mt-1 text-xs text-ink-2">{item.impact}</p>

              {item.downgraded_from_quote && (
                <p className="mt-2 rounded border border-miss-border bg-miss-bg px-2.5 py-1 font-mono text-xs text-miss-text">
                  Rejected ungrounded quote: &ldquo;{item.downgraded_from_quote}&rdquo;
                </p>
              )}
            </article>
          );
        })}

      {counts[effectiveFilter] === 0 && (
        <div className="rounded-md border border-line bg-surface p-6 text-center text-sm text-ink-2">
          No audit items in the <strong>{effectiveFilter}</strong> category.
        </div>
      )}
    </div>
  );
}
