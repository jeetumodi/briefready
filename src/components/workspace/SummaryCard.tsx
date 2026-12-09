"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  XCircle,
} from "lucide-react";
import type { SummaryModel } from "@/lib/pipeline/summary";

interface SummaryCardProps {
  model: SummaryModel;
  hasIncludedQuestions: boolean;
  onCopyQuestions: () => Promise<boolean>;
}

function getVerdictBadgeStyle(verdict: SummaryModel["verdict"]) {
  switch (verdict) {
    case "ready":
      return {
        bg: "bg-ok-bg",
        border: "border-ok-border",
        text: "text-ok-text",
        Icon: CheckCircle2,
      };
    case "almost":
      return {
        bg: "bg-warn-bg",
        border: "border-warn-border",
        text: "text-warn-text",
        Icon: AlertTriangle,
      };
    case "not_ready":
      return {
        bg: "bg-miss-bg",
        border: "border-miss-border",
        text: "text-miss-text",
        Icon: XCircle,
      };
    case "insufficient":
      return {
        bg: "bg-info-bg",
        border: "border-info-border",
        text: "text-info-text",
        Icon: Info,
      };
  }
}

/**
 * Slim one-line verdict bar displayed above the workspace tabs.
 * Full details live inside SummaryPanel (the default Summary tab).
 */
export function SummaryCard({
  model,
  hasIncludedQuestions,
  onCopyQuestions,
}: SummaryCardProps) {
  const [copied, setCopied] = useState(false);
  const style = getVerdictBadgeStyle(model.verdict);
  const VerdictIcon = style.Icon;

  async function handleCopyClick() {
    const ok = await onCopyQuestions();
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface px-3.5 py-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {model.verdict === "insufficient" ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium ${style.bg} ${style.border} ${style.text}`}
          >
            <VerdictIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{model.reasonSentence}</span>
          </span>
        ) : (
          <>
            <span className="text-xs font-semibold text-ink-2">Verdict:</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-semibold ${style.bg} ${style.border} ${style.text}`}
            >
              <VerdictIcon
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{model.verdictLabel}</span>
            </span>
            <span className="text-xs text-ink-2">{model.reasonSentence}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopyClick}
          disabled={!hasIncludedQuestions || model.verdict === "insufficient"}
          className="inline-flex min-h-[30px] items-center gap-1.5 rounded bg-primary px-3 py-1 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:bg-subtle disabled:text-ink-2"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy questions</span>
            </>
          )}
        </button>

        <span aria-live="polite" className="sr-only">
          {copied ? "Copied questions to clipboard." : ""}
        </span>
      </div>
    </div>
  );
}
