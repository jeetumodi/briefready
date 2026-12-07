"use client";

import { useMemo, useState } from "react";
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
  onSelectHighlight,
  onReclassify,
}: AuditPanelProps) {
  const [filter, setFilter] = useState<FilterOption>("All");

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

  const showConfirmed = filter === "All" || filter === "Confirmed";
  const showUnclear = filter === "All" || filter === "Unclear";
  const showMissing = filter === "All" || filter === "Missing";

  return (
    <div className="flex flex-col gap-4">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#D0D7DE] bg-white px-3 py-2.5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter audit items by verification status"
        >
          {filterButtons.map((option) => {
            const active = filter === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setFilter(option)}
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#111827] bg-[#111827] text-white"
                    : "border-[#D0D7DE] bg-[#F8F9FA] text-[#111827] hover:bg-[#F1F3F5]"
                }`}
              >
                <span>{option}</span>
                <span
                  className={`font-mono text-[11px] ${
                    active ? "text-white/80" : "text-[#4B5563]"
                  }`}
                >
                  {counts[option]}
                </span>
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#4B5563]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
          Exact-first span verified
        </span>
      </div>

      {/* Deterministic ISO 29148 Smells Summary */}
      {smellMatches.length > 0 && (
        <div className="rounded-md border border-[#FCD34D] bg-[#FEF3C7]/45 px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#78350F]">
              ISO/IEC/IEEE 29148 Vague Terms Flagged ({smellMatches.length})
            </span>
            <span className="font-mono text-[11px] text-[#78350F]">
              Deterministic regex layer
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {smellMatches.map((smell) => (
              <span
                key={smell.id}
                title={`${smell.category}: ${smell.reason}`}
                className="inline-flex items-center gap-1 rounded border border-[#FCD34D] bg-white px-2 py-0.5 font-mono text-[11px] text-[#78350F]"
              >
                <span>&ldquo;{smell.matchedText}&rdquo;</span>
                <span className="text-[#4B5563]">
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
              className={`rounded-md border bg-white p-3.5 transition-colors ${
                isActive
                  ? "border-[#111827] ring-1 ring-[#111827]"
                  : "border-[#D0D7DE]"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="Confirmed" compact />
                  <span className="text-xs font-semibold text-[#111827]">
                    {BRIEF_DOMAIN_MAP[item.domain].label}
                  </span>
                  {item.needs_human_check && (
                    <span className="rounded border border-[#FCD34D] bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#78350F]">
                      Fuzzy {Math.round(item.similarity * 100)}% — Check
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Confirmed", "Unclear")}
                    className="rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#111827] hover:bg-[#F1F3F5]"
                  >
                    Mark Unclear
                  </button>
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Confirmed", "Missing")}
                    className="rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#7F1D1D] hover:bg-[#FEE2E2]"
                  >
                    Mark Missing
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectHighlight(item.id)}
                className="mb-2 flex w-full items-start justify-between gap-2 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1.5 text-left hover:border-[#8C959F] hover:bg-[#F1F3F5]"
              >
                <span className="font-mono text-xs text-[#111827]">
                  &ldquo;{item.source_quote}&rdquo;
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#1D4ED8]">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  [{item.start}:{item.end}]
                </span>
              </button>

              <p className="text-sm text-[#111827]">{item.summary}</p>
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
              className={`rounded-md border bg-white p-3.5 transition-colors ${
                isActive
                  ? "border-[#111827] ring-1 ring-[#111827]"
                  : "border-[#D0D7DE]"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="Unclear" compact />
                  <span className="text-xs font-semibold text-[#111827]">
                    {BRIEF_DOMAIN_MAP[item.domain].label}
                  </span>
                  {item.needs_human_check && (
                    <span className="rounded border border-[#FCD34D] bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#78350F]">
                      Fuzzy {Math.round(item.similarity * 100)}% — Check
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Unclear", "Confirmed")}
                    className="inline-flex items-center gap-1 rounded border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-medium text-[#14532D] hover:bg-[#BBF7D0]"
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => onReclassify(item.id, "Unclear", "Missing")}
                    className="rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#7F1D1D] hover:bg-[#FEE2E2]"
                  >
                    Mark Missing
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectHighlight(item.id)}
                className="mb-2 flex w-full items-start justify-between gap-2 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1.5 text-left hover:border-[#8C959F] hover:bg-[#F1F3F5]"
              >
                <span className="font-mono text-xs text-[#111827]">
                  &ldquo;{item.source_quote}&rdquo;
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#1D4ED8]">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  [{item.start}:{item.end}]
                </span>
              </button>

              <p className="text-sm font-medium text-[#111827]">
                {item.summary}
              </p>
              <p className="mt-1 text-xs text-[#4B5563]">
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
              className="rounded-md border border-[#D0D7DE] bg-white p-3.5"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="Missing" compact />
                  <span className="text-xs font-semibold text-[#111827]">
                    {BRIEF_DOMAIN_MAP[item.domain].label}
                  </span>
                  {item.downgraded_from_quote && (
                    <span className="inline-flex items-center gap-1 rounded border border-[#FCA5A5] bg-[#FEE2E2] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#7F1D1D]">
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
                      className="rounded border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-medium text-[#14532D]"
                    >
                      Restore Confirmed
                    </button>
                    <button
                      type="button"
                      onClick={() => onReclassify(item.id, "Missing", "Unclear")}
                      className="rounded border border-[#FCD34D] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#78350F]"
                    >
                      Restore Unclear
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#4B5563]">
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    Brief set to To be confirmed
                  </span>
                )}
              </div>

              <p className="text-sm font-medium text-[#111827]">{item.topic}</p>
              <p className="mt-1 text-xs text-[#4B5563]">{item.impact}</p>

              {item.downgraded_from_quote && (
                <p className="mt-2 rounded border border-[#FCA5A5] bg-[#FEE2E2]/40 px-2.5 py-1 font-mono text-xs text-[#7F1D1D]">
                  Rejected ungrounded quote: &ldquo;{item.downgraded_from_quote}&rdquo;
                </p>
              )}
            </article>
          );
        })}

      {counts[filter] === 0 && (
        <div className="rounded-md border border-[#D0D7DE] bg-white p-6 text-center text-sm text-[#4B5563]">
          No audit items in the <strong>{filter}</strong> category.
        </div>
      )}
    </div>
  );
}
