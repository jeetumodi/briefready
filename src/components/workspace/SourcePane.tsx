"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  FileText,
  Loader2,
  Pencil,
  RotateCcw,
  SearchCheck,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { DEFAULT_MAX_INPUT_CHARS } from "@/lib/pipeline/hygiene";
import { SYNTHETIC_SAMPLES } from "@/lib/pipeline/samples";
import {
  buildSourceHighlightSegments,
  type SourceHighlightSpan,
} from "@/lib/workspace-helpers";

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
      el.scrollIntoView({ behavior: "smooth", block: "center" });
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
          <h2 className="text-sm font-semibold text-[#111827]">
            Original Client Request
          </h2>
        </div>

        {displayText !== null && (
          <div className="flex items-center gap-2">
            {showAnnotated ? (
              <button
                type="button"
                onClick={() => onToggleEditInput(true)}
                className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Text
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleEditInput(false)}
                className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
              >
                <SearchCheck className="h-3.5 w-3.5" aria-hidden="true" />
                View Highlights
              </button>
            )}
          </div>
        )}
      </div>

      {/* Honest Free-Tier Privacy Banner */}
      <div className="flex items-start gap-2 border-b border-[#D0D7DE] bg-[#F1F3F5] px-4 py-2.5 text-xs text-[#4B5563]">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-[#78350F]"
          aria-hidden="true"
        />
        <p>
          <strong className="font-semibold text-[#111827]">
            Privacy notice:
          </strong>{" "}
          Demo uses free-tier AI APIs — do not paste confidential PII, client
          credentials, or passwords.
        </p>
      </div>

      {/* Built-in Synthetic Sample Buttons */}
      <div className="border-b border-[#D0D7DE] px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#4B5563]">
            Quick test samples:
          </span>
          <span className="font-mono text-[11px] text-[#4B5563]">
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
              className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1 text-xs font-medium text-[#111827] transition-colors hover:border-[#8C959F] hover:bg-[#F1F3F5] disabled:opacity-50"
            >
              <span>{sample.label}</span>
              <span className="font-mono text-[10px] text-[#4B5563]">
                {sample.channelTag}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Source View: Annotated Interactive Text OR Paste Textarea */}
      <div className="flex flex-col gap-3 p-4">
        {showAnnotated ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#111827]">
                  <span className="inline-block h-3 w-3 border-b-2 border-[#16A34A] bg-[#DCFCE7]" />
                  Confirmed Quote
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#111827]">
                  <span className="inline-block h-3 w-3 border-b-2 border-[#D97706] bg-[#FEF3C7]" />
                  Unclear / Smell
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#4B5563]">
                {smellCount} ISO 29148 smell{smellCount === 1 ? "" : "s"}
                {strippedTagCount > 0
                  ? ` · ${strippedTagCount} hidden tag${strippedTagCount === 1 ? "" : "s"} stripped`
                  : ""}
              </span>
            </div>

            <div
              className="max-h-[460px] min-h-[260px] overflow-y-auto whitespace-pre-wrap rounded border border-[#D0D7DE] bg-white p-3.5 text-sm leading-relaxed text-[#111827]"
              data-testid="annotated-source-text"
            >
              {segments.map((seg) => {
                if (!seg.highlight) {
                  return <span key={seg.key}>{seg.text}</span>;
                }

                const isActive = seg.highlight.id === activeHighlightId;
                const highlightClasses =
                  seg.highlight.status === "Confirmed"
                    ? "bg-[#DCFCE7] border-b-2 border-[#16A34A] text-[#111827]"
                    : "bg-[#FEF3C7] border-b-2 border-[#D97706] text-[#111827]";

                return (
                  <button
                    key={seg.key}
                    ref={(node) => {
                      if (seg.isHighlightStart && seg.highlight) {
                        spanRefs.current[seg.highlight.id] = node;
                      }
                    }}
                    type="button"
                    onClick={() => {
                      if (seg.highlight) {
                        onSelectHighlight(seg.highlight.id);
                      }
                    }}
                    title={`${seg.highlight.status} (${seg.highlight.domainLabel}): ${seg.highlight.summary}`}
                    className={`inline cursor-pointer px-0.5 text-left transition-colors ${highlightClasses} ${
                      isActive ? "ring-2 ring-[#111827] rounded-xs" : ""
                    }`}
                  >
                    {seg.text}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-[#4B5563]">
                Click any highlighted phrase to inspect its audit item, or click
                an audit citation to scroll here.
              </p>
              <button
                type="button"
                onClick={onResetWorkspace}
                className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                New Request
              </button>
            </div>
          </>
        ) : (
          <>
            <label htmlFor="client-request-input" className="sr-only">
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
              className="w-full resize-y rounded border border-[#D0D7DE] bg-white p-3 text-sm leading-relaxed text-[#111827] placeholder:text-[#4B5563]/70 focus:border-[#1D4ED8] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`font-mono text-xs ${
                  isOverLimit ? "font-semibold text-[#7F1D1D]" : "text-[#4B5563]"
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
                    className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                )}

                <button
                  type="button"
                  disabled={isAnalyzing || isEmpty || isOverLimit}
                  onClick={() => onAnalyze()}
                  className="inline-flex items-center gap-2 rounded bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Verifying Brief...
                    </>
                  ) : (
                    <>
                      <SearchCheck className="h-4 w-4" aria-hidden="true" />
                      Analyze Request
                    </>
                  )}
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
