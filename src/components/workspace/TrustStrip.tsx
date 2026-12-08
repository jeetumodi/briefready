"use client";

import { useState } from "react";
import { Info, ShieldCheck, X } from "lucide-react";
import type { VerificationStats } from "@/lib/pipeline/schema";
import {
  formatTrustStripSummary,
  type ReadinessSummary,
} from "@/lib/workspace-helpers";

interface TrustStripProps {
  stats: VerificationStats;
  readiness: ReadinessSummary;
}

export function TrustStrip({ stats, readiness }: TrustStripProps) {
  const [showInfo, setShowInfo] = useState(false);
  const { summaryLine, discardedNotice } = formatTrustStripSummary({
    stats,
    readiness,
  });

  return (
    <section
      aria-label="Verification trust summary"
      className="border-b border-[#D0D7DE] bg-white"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#111827]">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[#15803D]"
              aria-hidden="true"
            />
            <span className="font-mono font-medium">{summaryLine}</span>
          </div>

          <button
            type="button"
            aria-expanded={showInfo}
            aria-controls="trust-strip-help"
            onClick={() => setShowInfo((prev) => !prev)}
            className="inline-flex min-h-[28px] items-center gap-1 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1 text-xs font-medium text-[#111827] hover:border-[#6B7280] hover:bg-[#F1F3F5]"
          >
            <Info className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
            <span>What does verified mean?</span>
          </button>
        </div>

        {discardedNotice && (
          <p className="rounded border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-1.5 text-xs font-medium text-[#7F1D1D]">
            {discardedNotice}
          </p>
        )}

        {showInfo && (
          <div
            id="trust-strip-help"
            className="flex items-start justify-between gap-3 rounded border border-[#93C5FD] bg-[#EFF6FF] px-3 py-2 text-xs leading-relaxed text-[#1E3A8A]"
          >
            <p>
              Every Confirmed or Unclear quote is mechanically matched against
              your pasted text ({stats.exact} exact, {stats.normalized}{" "}
              normalized, {stats.fuzzy} fuzzy). Any suggestion not found
              verbatim—or whose numbers, dates, or currencies differ—is
              discarded and marked{" "}
              <span className="font-mono font-semibold">To be confirmed</span>.
            </p>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              aria-label="Close verified explanation"
              className="inline-flex min-h-[24px] min-w-[24px] shrink-0 items-center justify-center rounded border border-[#93C5FD] bg-white text-[#1E3A8A] hover:bg-[#EFF6FF]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
