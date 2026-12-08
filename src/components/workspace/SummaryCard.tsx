"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  XCircle,
} from "lucide-react";
import type { SummaryCardData } from "@/lib/workspace-helpers";

interface SummaryCardProps {
  data: SummaryCardData;
  hasQuestions: boolean;
  onCopyQuestions: () => Promise<boolean>;
  onCopyBrief: () => Promise<boolean>;
}

function getVerdictStyle(verdict: SummaryCardData["verdict"]) {
  switch (verdict) {
    case "Ready to start":
      return {
        bg: "bg-ok-bg",
        border: "border-ok-border",
        text: "text-ok-text",
        Icon: CheckCircle2,
      };
    case "Almost ready":
      return {
        bg: "bg-warn-bg",
        border: "border-warn-border",
        text: "text-warn-text",
        Icon: AlertTriangle,
      };
    case "Not ready yet — ask these first":
      return {
        bg: "bg-miss-bg",
        border: "border-miss-border",
        text: "text-miss-text",
        Icon: XCircle,
      };
  }
}

export function SummaryCard({
  data,
  hasQuestions,
  onCopyQuestions,
  onCopyBrief,
}: SummaryCardProps) {
  const [copiedTarget, setCopiedTarget] = useState<"questions" | "brief" | null>(
    null,
  );
  const verdictStyle = getVerdictStyle(data.verdict);
  const VerdictIcon = verdictStyle.Icon;

  async function handleCopyQuestionsClick() {
    const ok = await onCopyQuestions();
    if (!ok) return;
    setCopiedTarget("questions");
    window.setTimeout(() => {
      setCopiedTarget((curr) => (curr === "questions" ? null : curr));
    }, 2000);
  }

  async function handleCopyBriefClick() {
    const ok = await onCopyBrief();
    if (!ok) return;
    setCopiedTarget("brief");
    window.setTimeout(() => {
      setCopiedTarget((curr) => (curr === "brief" ? null : curr));
    }, 2000);
  }

  return (
    <section
      aria-label="Project readiness summary"
      className="rounded-md border border-line bg-surface p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-ink-2">Verdict:</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold ${verdictStyle.bg} ${verdictStyle.border} ${verdictStyle.text}`}
            >
              <VerdictIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{data.verdict}</span>
            </span>

            <span className="text-xs text-ink-2">
              {data.askFirstCount > 0
                ? `${data.askFirstCount} ${data.askFirstCount === 1 ? "thing" : "things"} to ask first`
                : "No blocking questions left"}
            </span>
          </div>

          <p className="text-xs text-ink-2">
            Across the {data.areaCounts.total} project areas:
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyQuestionsClick}
            disabled={!hasQuestions}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:bg-subtle disabled:text-ink-2"
          >
            {copiedTarget === "questions" ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied questions
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy questions for client
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyBriefClick}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
          >
            {copiedTarget === "brief" ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied brief
              </>
            ) : (
              <>
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Copy brief
              </>
            )}
          </button>
        </div>
      </div>

      {/* 8-Area Status Counts */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded border border-ok-border bg-ok-bg px-2.5 py-1 text-xs font-medium text-ok-text">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Confirmed: {data.areaCounts.confirmed}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded border border-warn-border bg-warn-bg px-2.5 py-1 text-xs font-medium text-warn-text">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Unclear: {data.areaCounts.unclear}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded border border-miss-border bg-miss-bg px-2.5 py-1 text-xs font-medium text-miss-text">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Missing: {data.areaCounts.missing}</span>
        </span>
      </div>

      {/* Scope Risks Line */}
      <div className="mt-3 rounded border border-line bg-canvas px-3 py-2 text-xs text-ink-2">
        {data.scopeRisksNotMentioned.length > 0 ? (
          <span>
            <strong className="font-medium text-ink">
              Scope risks not mentioned:
            </strong>{" "}
            {data.scopeRisksNotMentioned.join(" · ")}
          </span>
        ) : (
          <span className="text-ok-text">
            All common scope risks (Hosting, Revisions, Text/copy, Post-launch
            updates) are covered.
          </span>
        )}
      </div>

      <span className="sr-only" aria-live="polite">
        {copiedTarget === "questions"
          ? "Questions copied to clipboard."
          : copiedTarget === "brief"
            ? "Brief copied to clipboard."
            : ""}
      </span>
    </section>
  );
}
