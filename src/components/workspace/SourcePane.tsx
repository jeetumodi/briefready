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
      className="flex flex-col rounded-md border border-[#D0D7DE] bg-white"
    >
      {/* Pane Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D0D7DE] px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText
            className="h-4 w-4 text-[#4B5563]"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-[#111827]">
            Original Client Request
          </h2>
        </div>

        {displayText !== null && (
          <div className="flex items-center gap-2">
            {showAnnotated ? (
              <button
                type="button"
                onClick={() => onToggleEditInput(true)}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:border-[#6B7280] hover:bg-[#F1F3F5]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Text
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleEditInput(false)}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:border-[#6B7280] hover:bg-[#F1F3F5]"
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
          className="flex items-start justify-between gap-2 border-b border-[#D0D7DE] bg-[#F1F3F5] px-4 py-2.5 text-xs text-[#4B5563]"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-[#78350F]"
              aria-hidden="true"
            />
            <p>
              <strong className="font-semibold text-[#111827]">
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
            className="inline-flex min-h-[24px] min-w-[24px] shrink-0 items-center justify-center rounded border border-[#D0D7DE] bg-white text-[#4B5563] hover:border-[#6B7280] hover:text-[#111827]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Built-in Synthetic Sample Buttons */}
      <div className="border-b border-[#D0D7DE] px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#4B5563]">
            Quick test samples:
          </span>
          <span className="font-mono text-xs text-[#4B5563]">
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
              className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1 text-xs font-medium text-[#111827] hover:border-[#6B7280] hover:bg-[#F1F3F5] disabled:bg-[#E5E7EB] disabled:text-[#6B7280]"
            >
              <span>{sample.label}</span>
              <span className="font-mono text-xs text-[#4B5563]">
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
            className="rounded border border-[#93C5FD] bg-[#EFF6FF] px-3 py-2 text-xs font-medium text-[#1E3A8A]"
          >
            {strippedTagCount} hidden character
            {strippedTagCount === 1 ? "" : "s"} removed before analysis.
          </div>
        )}

        {showAnnotated ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#111827]">
                  <span className="inline-block h-3 w-3 border-b-2 border-solid border-[#15803D] bg-[#DCFCE7]" />
                  Confirmed Quote
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#111827]">
                  <span className="inline-block h-3 w-3 border-b-2 border-dashed border-[#B45309] bg-[#FEF3C7]" />
                  Unclear / Smell
                </span>
              </div>
              <span className="font-mono text-xs text-[#4B5563]">
                {smellCount} ISO 29148 smell{smellCount === 1 ? "" : "s"}
              </span>
            </div>

            <div
              className="max-h-[460px] min-h-[260px] max-w-[72ch] overflow-y-auto whitespace-pre-wrap rounded border border-[#D0D7DE] bg-white p-3.5 text-sm leading-[22px] text-[#111827]"
              data-testid="annotated-source-text"
            >
              {segments.map((seg) => {
                if (!seg.highlight) {
                  return <span key={seg.key}>{seg.text}</span>;
                }

                const isActive = seg.highlight.id === activeHighlightId;
                const highlightClasses =
                  seg.highlight.status === "Confirmed"
                    ? "bg-[#DCFCE7] border-b-2 border-solid border-[#15803D] text-[#111827]"
                    : "bg-[#FEF3C7] border-b-2 border-dashed border-[#B45309] text-[#111827]";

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
                      isActive ? "ring-2 ring-[#111827] rounded-sm" : ""
                    }`}
                  >
                    {seg.text}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-[#4B5563]">
                Select any highlighted phrase (click or Tab + Enter) to inspect
                its audit item.
              </p>
              <button
                type="button"
                onClick={onResetWorkspace}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:border-[#6B7280] hover:bg-[#F1F3F5]"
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
              className="text-xs font-medium text-[#111827]"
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
              className="w-full resize-y rounded border border-[#6B7280] bg-white p-3 text-sm leading-[22px] text-[#111827] placeholder:text-[#4B5563] focus:border-[#1D4ED8] focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`font-mono text-xs ${
                  isOverLimit ? "font-semibold text-[#B91C1C]" : "text-[#4B5563]"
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
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:border-[#6B7280] hover:bg-[#F1F3F5] disabled:bg-[#E5E7EB] disabled:text-[#6B7280]"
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
                  className="inline-flex min-h-[36px] items-center gap-2 rounded bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:bg-[#E5E7EB] disabled:text-[#6B7280]"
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
            className="rounded border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#7F1D1D]"
          >
            {errorMessage}
          </div>
        )}
      </div>
    </section>
  );
}
