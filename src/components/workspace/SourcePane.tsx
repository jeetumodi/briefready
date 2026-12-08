"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  FileText,
  Pencil,
  RotateCcw,
  SearchCheck,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { DEFAULT_MAX_INPUT_CHARS } from "@/lib/pipeline/hygiene";
import { SYNTHETIC_SAMPLES } from "@/lib/pipeline/samples";
import {
  buildHighlightAriaLabel,
  buildSourceHighlightSegments,
  type SourceHighlightSpan,
} from "@/lib/workspace-helpers";

const PRIVACY_DISMISSED_KEY = "briefready_privacy_dismissed";
const privacyListeners = new Set<() => void>();

function subscribePrivacyDismissed(listener: () => void): () => void {
  privacyListeners.add(listener);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", listener);
  }
  return () => {
    privacyListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", listener);
    }
  };
}

function getPrivacyDismissedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(PRIVACY_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

interface SourcePaneProps {
  rawInput: string;
  onChangeInput: (value: string) => void;
  onAnalyze: (textOverride?: string) => void;
  onResetWorkspace: () => void;
  isAnalyzing: boolean;
  errorMessage: string | null;
  displayText: string | null;
  highlights: SourceHighlightSpan[];
  activeHighlightId: string | null;
  onSelectHighlight: (highlightId: string) => void;
  isEditingInput: boolean;
  onToggleEditInput: (editing: boolean) => void;
  smellCount: number;
  strippedTagCount: number;
}

export function SourcePane({
  rawInput,
  onChangeInput,
  onAnalyze,
  onResetWorkspace,
  isAnalyzing,
  errorMessage,
  displayText,
  highlights,
  activeHighlightId,
  onSelectHighlight,
  isEditingInput,
  onToggleEditInput,
  smellCount,
  strippedTagCount,
}: SourcePaneProps) {
  const spanRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const privacyDismissed = useSyncExternalStore(
    subscribePrivacyDismissed,
    getPrivacyDismissedSnapshot,
    () => false,
  );

  function handleDismissPrivacy() {
    try {
      window.sessionStorage.setItem(PRIVACY_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage failures.
    }
    privacyListeners.forEach((listener) => listener());
  }

  const showAnnotated = displayText !== null && !isEditingInput;
  const charCount = rawInput.length;
  const isOverLimit = charCount > DEFAULT_MAX_INPUT_CHARS;
  const isEmpty = rawInput.trim().length === 0;

  const segments = useMemo(() => {
    if (!showAnnotated || displayText === null) return [];
    return buildSourceHighlightSegments(
      displayText,
      highlights,
      activeHighlightId,
    );
  }, [showAnnotated, displayText, highlights, activeHighlightId]);

  useEffect(() => {
    if (!showAnnotated || !activeHighlightId) return;
    const el = spanRefs.current[activeHighlightId];
    if (el) {
      el.scrollIntoView({ block: "center" });
    }
  }, [showAnnotated, activeHighlightId]);

  return (
    <section
      aria-label="Original client request"
      className="flex flex-col rounded-md border border-line bg-surface"
    >
      {/* Pane Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText
            className="h-4 w-4 text-ink-2"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-ink">
            Original Client Request
          </h2>
        </div>

        {displayText !== null && (
          <div className="flex items-center gap-2">
            {showAnnotated ? (
              <button
                type="button"
                onClick={() => onToggleEditInput(true)}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Text
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleEditInput(false)}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
              >
                <SearchCheck className="h-3.5 w-3.5" aria-hidden="true" />
                View Highlights
              </button>
            )}
          </div>
        )}
      </div>

      {/* Dismissible Free-Tier Privacy Banner */}
      {!privacyDismissed && (
        <div
          role="region"
          aria-label="Privacy notice"
          className="flex items-start justify-between gap-2 border-b border-line bg-subtle px-4 py-2.5 text-xs text-ink-2"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-warn-text"
              aria-hidden="true"
            />
            <p>
              <strong className="font-semibold text-ink">
                Privacy notice:
              </strong>{" "}
              Free AI tier: don&apos;t paste confidential or personal client
              data.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismissPrivacy}
            aria-label="Dismiss privacy notice"
            className="inline-flex min-h-[24px] min-w-[24px] shrink-0 items-center justify-center rounded border border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Built-in Synthetic Sample Buttons */}
      <div className="border-b border-line px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-ink-2">
            Quick test samples:
          </span>
          <span className="font-mono text-xs text-ink-2">
            Zero login required
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SYNTHETIC_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={isAnalyzing}
              onClick={() => {
                onChangeInput(sample.text);
                onToggleEditInput(true);
              }}
              className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle disabled:bg-subtle disabled:text-ink-2"
            >
              <span>{sample.label}</span>
              <span className="font-mono text-xs text-ink-2">
                {sample.channelTag}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Source View: Annotated Interactive Text OR Paste Textarea */}
      <div className="flex flex-col gap-3 p-4">
        {strippedTagCount > 0 && (
          <div
            role="status"
            className="rounded border border-info-border bg-info-bg px-3 py-2 text-xs font-medium text-info-text"
          >
            {strippedTagCount} hidden character
            {strippedTagCount === 1 ? "" : "s"} removed before analysis.
          </div>
        )}

        {showAnnotated ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-canvas px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-ink">
                  <span className="inline-block h-3 w-3 border-b-2 border-solid border-ok-line bg-ok-bg" />
                  Confirmed Quote
                </span>
                <span className="inline-flex items-center gap-1.5 text-ink">
                  <span className="inline-block h-3 w-3 border-b-2 border-dashed border-warn-line bg-warn-bg" />
                  Unclear / Smell
                </span>
              </div>
              <span className="font-mono text-xs text-ink-2">
                {smellCount} ISO 29148 smell{smellCount === 1 ? "" : "s"}
              </span>
            </div>

            <div
              className="max-h-[460px] min-h-[260px] max-w-[72ch] overflow-y-auto whitespace-pre-wrap rounded border border-line bg-surface p-3.5 text-sm leading-[22px] text-ink"
              data-testid="annotated-source-text"
            >
              {segments.map((seg) => {
                if (!seg.highlight) {
                  return <span key={seg.key}>{seg.text}</span>;
                }

                const isActive = seg.highlight.id === activeHighlightId;
                const highlightClasses =
                  seg.highlight.status === "Confirmed"
                    ? "bg-ok-bg border-b-2 border-solid border-ok-line text-ink"
                    : "bg-warn-bg border-b-2 border-dashed border-warn-line text-ink";

                return (
                  <button
                    key={seg.key}
                    ref={(node) => {
                      if (seg.isHighlightStart && seg.highlight) {
                        spanRefs.current[seg.highlight.id] = node;
                      }
                    }}
                    type="button"
                    aria-label={buildHighlightAriaLabel(
                      seg.highlight,
                      seg.text,
                    )}
                    aria-pressed={isActive}
                    onClick={() => {
                      if (seg.highlight) {
                        onSelectHighlight(seg.highlight.id);
                      }
                    }}
                    title={`${seg.highlight.status} (${seg.highlight.domainLabel}): ${seg.highlight.summary}`}
                    className={`inline min-h-[24px] cursor-pointer px-0.5 text-left ${highlightClasses} ${
                      isActive ? "ring-2 ring-focus rounded-sm" : ""
                    }`}
                  >
                    {seg.text}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-ink-2">
                Select any highlighted phrase (click or Tab + Enter) to inspect
                its audit item.
              </p>
              <button
                type="button"
                onClick={onResetWorkspace}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                New Request
              </button>
            </div>
          </>
        ) : (
          <>
            <label
              htmlFor="client-request-input"
              className="text-xs font-medium text-ink"
            >
              Paste client message, email, or DM
            </label>
            <textarea
              id="client-request-input"
              value={rawInput}
              onChange={(e) => onChangeInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  if (!isAnalyzing && !isEmpty && !isOverLimit) {
                    onAnalyze();
                  }
                }
              }}
              placeholder='Paste an unstructured client email, Slack thread, or DM (e.g., "Build a modern website quickly")...'
              rows={11}
              className="w-full resize-y rounded border border-line-strong bg-surface p-3 text-sm leading-[22px] text-ink placeholder:text-ink-2 focus:border-primary focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`font-mono text-xs ${
                  isOverLimit ? "font-semibold text-miss-text" : "text-ink-2"
                }`}
              >
                {charCount.toLocaleString("en-US")} /{" "}
                {DEFAULT_MAX_INPUT_CHARS.toLocaleString("en-US")} chars
              </span>

              <div className="flex items-center gap-2">
                {rawInput.length > 0 && (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={onResetWorkspace}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle disabled:bg-subtle disabled:text-ink-2"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                )}

                <button
                  type="button"
                  aria-busy={isAnalyzing}
                  disabled={isAnalyzing || isEmpty || isOverLimit}
                  onClick={() => onAnalyze()}
                  className="inline-flex min-h-[36px] items-center gap-2 rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-2"
                >
                  <SearchCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{isAnalyzing ? "Analyzing…" : "Analyze Request"}</span>
                </button>
              </div>
            </div>
          </>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded border border-miss-border bg-miss-bg px-3 py-2 text-xs font-medium text-miss-text"
          >
            {errorMessage}
          </div>
        )}
      </div>
    </section>
  );
}
