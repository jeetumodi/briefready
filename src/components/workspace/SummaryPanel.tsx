"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  FileText,
  Info,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { AuditStatus } from "@/lib/pipeline/schema";
import {
  summaryToMarkdown,
  summaryToText,
  type SummaryModel,
} from "@/lib/pipeline/summary";

interface SummaryPanelProps {
  model: SummaryModel;
  hasIncludedQuestions: boolean;
  onSeeReview: (filter?: "All" | AuditStatus) => void;
  onGoToQuestions: () => void;
  onCopyQuestions: () => Promise<boolean>;
  onCopySummary: (text: string) => Promise<boolean>;
  onCopyBrief: () => Promise<boolean>;
  onViewChangeLog?: () => void;
}

function getVerdictVisual(verdict: SummaryModel["verdict"]) {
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

function getModeDisplayLabel(mode: SummaryModel["trust"]["mode"]): string {
  switch (mode) {
    case "gemini":
      return "Gemini";
    case "groq":
      return "Backup model";
    case "offline":
      return "Offline";
  }
}

export function SummaryPanel({
  model,
  hasIncludedQuestions,
  onSeeReview,
  onGoToQuestions,
  onCopyQuestions,
  onCopySummary,
  onCopyBrief,
  onViewChangeLog,
}: SummaryPanelProps) {
  const [copiedFeedback, setCopiedFeedback] = useState<
    "questions" | "summary" | "markdown" | "brief" | null
  >(null);

  const verdictStyle = getVerdictVisual(model.verdict);
  const VerdictIcon = verdictStyle.Icon;

  function triggerCopied(
    target: "questions" | "summary" | "markdown" | "brief",
  ) {
    setCopiedFeedback(target);
    window.setTimeout(() => {
      setCopiedFeedback((curr) => (curr === target ? null : curr));
    }, 2000);
  }

  async function handleCopyQuestionsClick() {
    if (await onCopyQuestions()) {
      triggerCopied("questions");
    }
  }

  async function handleCopySummaryTextClick() {
    if (await onCopySummary(summaryToText(model))) {
      triggerCopied("summary");
    }
  }

  async function handleCopySummaryMarkdownClick() {
    if (await onCopySummary(summaryToMarkdown(model))) {
      triggerCopied("markdown");
    }
  }

  async function handleCopyBriefClick() {
    if (await onCopyBrief()) {
      triggerCopied("brief");
    }
  }

  const totalChecked = model.trust.verified + model.trust.removed;
  const visibleConfirmed = model.areas.confirmed.slice(0, 3);
  const extraConfirmedCount = Math.max(0, model.areas.confirmed.length - 3);
  const visibleUnclear = model.areas.unclear.slice(0, 3);
  const extraUnclearCount = Math.max(0, model.areas.unclear.length - 3);
  const visibleMissing = model.areas.missing.slice(0, 3);
  const extraMissingCount = Math.max(0, model.areas.missing.length - 3);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Verdict Block */}
      <section
        aria-labelledby="summary-verdict-heading"
        className="order-1 rounded-md border border-line bg-surface p-4"
      >
        <h2
          id="summary-verdict-heading"
          className="mb-2 text-xs font-semibold text-ink-2"
        >
          Verdict
        </h2>

        <div role="status" className="flex flex-wrap items-center gap-2.5">
          {model.verdict === "insufficient" ? (
            <div
              className={`flex w-full items-start gap-2 rounded border px-3 py-2.5 text-sm font-medium ${verdictStyle.bg} ${verdictStyle.border} ${verdictStyle.text}`}
            >
              <VerdictIcon
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{model.reasonSentence}</span>
            </div>
          ) : (
            <>
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold ${verdictStyle.bg} ${verdictStyle.border} ${verdictStyle.text}`}
              >
                <VerdictIcon
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{model.verdictLabel}</span>
              </span>
              <span className="text-sm font-medium text-ink">
                {model.reasonSentence}
              </span>
            </>
          )}
        </div>

        {model.conflicts.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {model.conflicts.map((conflict, idx) => (
              <li
                key={`${conflict.domain}-${idx}`}
                className="flex items-start gap-2 rounded border border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn-text"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 leading-relaxed">
                  The client said two different things about{" "}
                  {conflict.topicLabel}:{" "}
                  <span className="font-mono text-ink">
                    “{conflict.quoteA}”
                  </span>{" "}
                  vs{" "}
                  <span className="font-mono text-ink">
                    “{conflict.quoteB}”
                  </span>
                  .
                </span>
              </li>
            ))}
          </ul>
        )}

        {model.offlineNotice && (
          <div className="mt-3 flex items-start gap-2 rounded border border-info-border bg-info-bg px-3 py-2 text-xs text-info-text">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{model.offlineNotice}</span>
          </div>
        )}
      </section>

      {model.verdict !== "insufficient" && (
        <>
          {/* 2. What the client asked for */}
          <section
            aria-labelledby="summary-asked-heading"
            className="order-2 rounded-md border border-line bg-surface p-4 lg:order-2"
          >
            <h2
              id="summary-asked-heading"
              className="mb-2 text-xs font-semibold text-ink-2"
            >
              What the client asked for
            </h2>

            {model.asked.primary ? (
              <p className="text-sm text-ink">
                <span className="font-medium text-ink-2">
                  Client asked for:{" "}
                </span>
                <span className="font-mono text-ink">
                  “{model.asked.primary.text}”
                </span>
              </p>
            ) : (
              <p className="text-sm text-ink-2">
                The request doesn&apos;t clearly say what is being built.
              </p>
            )}

            {model.asked.also.length > 0 && (
              <p className="mt-2 text-xs leading-relaxed text-ink-2">
                <span className="font-medium">Also stated: </span>
                {model.asked.also.map((quote, idx) => (
                  <span key={`${quote.text}-${idx}`}>
                    {idx > 0 && " · "}
                    <span className="font-mono text-ink">“{quote.text}”</span>
                  </span>
                ))}
              </p>
            )}
          </section>

          {/* 3. At a glance (3-column grid on desktop, 4th block on mobile) */}
          <section
            aria-labelledby="summary-glance-heading"
            className="order-4 rounded-md border border-line bg-surface p-4 lg:order-3"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2
                id="summary-glance-heading"
                className="text-xs font-semibold text-ink-2"
              >
                At a glance
              </h2>
              <button
                type="button"
                onClick={() => onSeeReview("All")}
                className="inline-flex min-h-[28px] items-center gap-1 text-xs font-medium text-link hover:underline"
              >
                <span>See all in Review</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {/* Confirmed Card */}
              <div className="rounded border border-ok-border bg-ok-bg p-3">
                <div className="flex items-center justify-between gap-2 text-ok-text">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-semibold">Confirmed</h3>
                  </div>
                  <span className="text-sm font-bold">
                    {model.areas.counts.confirmed}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ok-text">
                  Client was clear about:
                </p>
                {visibleConfirmed.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-2">None yet</p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-1 text-xs text-ink">
                    {visibleConfirmed.map((area) => (
                      <li key={area.domain} className="break-words">
                        • {area.label}
                        {area.userChanged ? " (changed by you)" : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {extraConfirmedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onSeeReview("Confirmed")}
                    className="mt-2 text-xs font-medium text-link hover:underline"
                  >
                    +{extraConfirmedCount} more
                  </button>
                )}
              </div>

              {/* Unclear Card */}
              <div className="rounded border border-warn-border bg-warn-bg p-3">
                <div className="flex items-center justify-between gap-2 text-warn-text">
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-semibold">Unclear</h3>
                  </div>
                  <span className="text-sm font-bold">
                    {model.areas.counts.unclear}
                  </span>
                </div>
                <p className="mt-1 text-xs text-warn-text">
                  Could mean different things:
                </p>
                {visibleUnclear.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-2">Nothing unclear</p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-1 text-xs text-ink">
                    {visibleUnclear.map((item, idx) => (
                      <li
                        key={`${item.domain}-${idx}`}
                        className="break-words"
                      >
                        •{" "}
                        <span className="font-mono text-ink">
                          “{item.quote}”
                        </span>
                        {item.userChanged ? " (changed by you)" : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {extraUnclearCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onSeeReview("Unclear")}
                    className="mt-2 text-xs font-medium text-link hover:underline"
                  >
                    +{extraUnclearCount} more
                  </button>
                )}
              </div>

              {/* Missing Card */}
              <div className="rounded border border-miss-border bg-miss-bg p-3">
                <div className="flex items-center justify-between gap-2 text-miss-text">
                  <div className="flex items-center gap-1.5">
                    <XCircle
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-semibold">Missing</h3>
                  </div>
                  <span className="text-sm font-bold">
                    {model.areas.counts.missing}
                  </span>
                </div>
                <p className="mt-1 text-xs text-miss-text">
                  Not mentioned at all:
                </p>
                {visibleMissing.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-2">Nothing missing</p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-1 text-xs text-ink">
                    {visibleMissing.map((area) => (
                      <li key={area.domain} className="break-words">
                        • {area.label}
                        {area.userChanged ? " (changed by you)" : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {extraMissingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onSeeReview("Missing")}
                    className="mt-2 text-xs font-medium text-link hover:underline"
                  >
                    +{extraMissingCount} more
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 4. Scope risks — not mentioned (hidden when all clear or none) */}
          {!model.allClear && model.scopeRisks.length > 0 && (
            <section
              aria-labelledby="summary-scope-risks-heading"
              className="order-5 rounded-md border border-line bg-surface p-4 lg:order-4"
            >
              <h2
                id="summary-scope-risks-heading"
                className="mb-1.5 text-xs font-semibold text-ink-2"
              >
                Scope risks — not mentioned
              </h2>
              <p className="text-sm font-medium text-ink">
                {model.scopeRisks.map((risk) => risk.label).join(" · ")}
              </p>
              <p className="mt-1 text-xs text-ink-2">
                These often cause extra work later. Ask about them before you
                start.
              </p>
            </section>
          )}

          {/* 5. Ask these first (3rd on mobile, 5th on desktop; hidden when all clear) */}
          {!model.allClear && model.topQuestions.length > 0 && (
            <section
              aria-labelledby="summary-questions-heading"
              className="order-3 rounded-md border border-line bg-surface p-4 lg:order-5"
            >
              <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="summary-questions-heading"
                  className="text-xs font-semibold text-ink-2"
                >
                  Ask these first
                </h2>
                <span className="text-xs text-ink-2">
                  {model.totalQuestions}{" "}
                  {model.totalQuestions === 1 ? "question" : "questions"} in
                  total
                </span>
              </div>

              <ol className="flex flex-col gap-2 text-sm text-ink">
                {model.topQuestions.map((q, idx) => (
                  <li
                    key={q.id}
                    className="whitespace-pre-line break-words leading-snug"
                  >
                    {idx + 1}. {q.text}
                  </li>
                ))}
              </ol>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onGoToQuestions}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-line-strong bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                >
                  <span>Go to all questions</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleCopyQuestionsClick}
                  disabled={!hasIncludedQuestions}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:bg-subtle disabled:text-ink-2"
                >
                  {copiedFeedback === "questions" ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy questions for client</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          {/* Optional Since last time (Client-Reply Loop hook) */}
          {model.sinceReply && (
            <section
              aria-labelledby="summary-reply-heading"
              className="order-6 rounded-md border border-info-border bg-info-bg p-4"
            >
              <h2
                id="summary-reply-heading"
                className="mb-1 text-xs font-semibold text-info-text"
              >
                Since last time
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-info-text">
                <span>
                  Since the client replied: {model.sinceReply.resolved}{" "}
                  {model.sinceReply.resolved === 1 ? "item" : "items"}{" "}
                  resolved, {model.sinceReply.newConflicts} new{" "}
                  {model.sinceReply.newConflicts === 1
                    ? "conflict"
                    : "conflicts"}
                  .
                </span>
                <button
                  type="button"
                  onClick={onViewChangeLog ?? (() => onSeeReview("All"))}
                  className="font-medium text-link underline-offset-2 hover:underline"
                >
                  View change log
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* 6. Trust line + Actions */}
      <section
        aria-labelledby="summary-trust-heading"
        className="order-7 rounded-md border border-line bg-surface p-4"
      >
        <h2
          id="summary-trust-heading"
          className="mb-2 text-xs font-semibold text-ink-2"
        >
          Verification summary
        </h2>

        <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
          <ShieldCheck
            className="h-4 w-4 shrink-0 text-ok-line"
            aria-hidden="true"
          />
          <span>
            {totalChecked === 0
              ? "No quotes were checked against the client's message."
              : `All ${totalChecked} quotes were checked against the client's message.`}
            {model.trust.removed > 0
              ? ` ${model.trust.removed} AI suggestion${model.trust.removed === 1 ? " was" : "s were"} removed because ${model.trust.removed === 1 ? "it wasn't" : "they weren't"} found there.`
              : ""}{" "}
            · Mode: {getModeDisplayLabel(model.trust.mode)}
          </span>
        </p>

        <div className="mt-3 border-t border-line pt-3">
          <h3 className="mb-2 text-xs font-semibold text-ink-2">Actions</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummaryTextClick}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
            >
              {copiedFeedback === "summary" ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-ok-line"
                    aria-hidden="true"
                  />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy summary</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopySummaryMarkdownClick}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
            >
              {copiedFeedback === "markdown" ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-ok-line"
                    aria-hidden="true"
                  />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy summary Markdown</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyBriefClick}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
            >
              {copiedFeedback === "brief" ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-ok-line"
                    aria-hidden="true"
                  />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy brief</span>
                </>
              )}
            </button>

            <span
              aria-live="polite"
              className={
                copiedFeedback
                  ? "rounded border border-ok-border bg-ok-bg px-2.5 py-1 text-xs font-medium text-ok-text"
                  : "sr-only"
              }
            >
              {copiedFeedback ? "Copied" : ""}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
