"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  Mail,
  MessageSquare,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import {
  BRIEF_DOMAINS,
  BRIEF_DOMAIN_MAP,
  type BriefDomainKey,
  type PrioritizedQuestion,
  type QuestionPriority,
} from "@/lib/pipeline/schema";
import {
  filterIncludedQuestions,
  formatQuestionsForCopy,
  type QuestionCopyFormat,
} from "@/lib/workspace-helpers";

interface QuestionsPanelProps {
  questions: PrioritizedQuestion[];
  excludedQuestionIds: Set<string>;
  focusDomainRequest?: { domain: BriefDomainKey; seq: number } | null;
  focusHeadingSeq?: number;
  onToggleIncludeQuestion: (id: string) => void;
  onUpdateQuestion: (
    id: string,
    patch: Partial<Pick<PrioritizedQuestion, "question" | "priority" | "domain">>,
  ) => void;
  onAddQuestion: (question: {
    question: string;
    priority: QuestionPriority;
    domain: BriefDomainKey;
  }) => void;
  onDeleteQuestion: (id: string) => void;
}

const FORMAT_OPTIONS: {
  key: QuestionCopyFormat;
  label: string;
  Icon: typeof Mail;
}[] = [
  { key: "email", label: "Email", Icon: Mail },
  { key: "chat", label: "Chat", Icon: MessageSquare },
  { key: "markdown", label: "MD", Icon: FileCode2 },
];

export function QuestionsPanel({
  questions,
  excludedQuestionIds,
  focusDomainRequest = null,
  focusHeadingSeq = 0,
  onToggleIncludeQuestion,
  onUpdateQuestion,
  onAddQuestion,
  onDeleteQuestion,
}: QuestionsPanelProps) {
  const [format, setFormat] = useState<QuestionCopyFormat>("email");
  const [newQuestionText, setNewQuestionText] = useState("");
  const [newDomain, setNewDomain] = useState<BriefDomainKey>("timeline");
  const [newPriority, setNewPriority] = useState<QuestionPriority>("P1");
  const [copied, setCopied] = useState(false);
  const [askLaterOpen, setAskLaterOpen] = useState(false);
  const [askLaterClosedSeq, setAskLaterClosedSeq] = useState(0);
  const [showPreview, setShowPreview] = useState(false);
  const [expandedWhyIds, setExpandedWhyIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [dismissedHighlightSeq, setDismissedHighlightSeq] = useState(0);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => {
    if (focusHeadingSeq > 0) {
      headingRef.current?.focus();
    }
  }, [focusHeadingSeq]);

  const askFirstQuestions = useMemo(
    () => questions.filter((q) => q.priority === "P1"),
    [questions],
  );
  const askLaterQuestions = useMemo(
    () => questions.filter((q) => q.priority === "P2"),
    [questions],
  );

  const focusSeq = focusDomainRequest?.seq ?? 0;
  const focusedTarget = useMemo(() => {
    if (!focusDomainRequest || focusDomainRequest.seq <= 0) return null;
    return (
      askFirstQuestions.find((q) => q.domain === focusDomainRequest.domain) ??
      askLaterQuestions.find((q) => q.domain === focusDomainRequest.domain) ??
      null
    );
  }, [focusDomainRequest, askFirstQuestions, askLaterQuestions]);

  const showAskLater =
    askLaterOpen ||
    Boolean(
      focusSeq > 0 &&
        focusedTarget?.priority === "P2" &&
        askLaterClosedSeq !== focusSeq,
    );

  const highlightedQuestionId =
    focusSeq > 0 && dismissedHighlightSeq !== focusSeq
      ? (focusedTarget?.id ?? null)
      : null;

  const sortedQuestions = useMemo(
    () => [...askFirstQuestions, ...askLaterQuestions],
    [askFirstQuestions, askLaterQuestions],
  );

  const includedQuestions = useMemo(
    () => filterIncludedQuestions(sortedQuestions, excludedQuestionIds),
    [sortedQuestions, excludedQuestionIds],
  );

  const formattedPreview = useMemo(
    () => formatQuestionsForCopy(includedQuestions, format),
    [includedQuestions, format],
  );

  // Close overflow menu on outside click or Escape key.
  useEffect(() => {
    if (!openMenuId) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-question-menu]")) return;
      setOpenMenuId(null);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenuId(null);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuId]);

  // Scroll and briefly highlight the focused domain's question when jumped from "Ask about this".
  useEffect(() => {
    if (!focusDomainRequest || focusDomainRequest.seq <= 0 || !focusedTarget) {
      return;
    }

    const activeSeq = focusDomainRequest.seq;
    const scrollTimer = window.setTimeout(() => {
      const node = cardRefs.current[focusedTarget.id];
      if (node && typeof node.scrollIntoView === "function") {
        node.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 40);

    const clearTimer = window.setTimeout(() => {
      setDismissedHighlightSeq(activeSeq);
    }, 2400);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusDomainRequest, focusedTarget]);

  async function handleCopyQuestions() {
    if (includedQuestions.length === 0) return;
    try {
      await navigator.clipboard.writeText(formattedPreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure in headless/restricted environments.
    }
  }

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newQuestionText.trim();
    if (!trimmed) return;
    onAddQuestion({
      question: trimmed,
      priority: newPriority,
      domain: newDomain,
    });
    if (newPriority === "P2") {
      setAskLaterOpen(true);
    }
    setNewQuestionText("");
  }

  function toggleWhyDisclosure(id: string) {
    setExpandedWhyIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const includedAskFirstCount = includedQuestions.filter(
    (q) => q.priority === "P1",
  ).length;
  const includedAskLaterCount = includedQuestions.filter(
    (q) => q.priority === "P2",
  ).length;

  function renderQuestionCard(q: PrioritizedQuestion) {
    const isIncluded = !excludedQuestionIds.has(q.id);
    const isWhyOpen = expandedWhyIds.has(q.id);
    const isMenuOpen = openMenuId === q.id;
    const isHighlighted = highlightedQuestionId === q.id;
    const domainLabel = BRIEF_DOMAIN_MAP[q.domain].label;

    return (
      <li
        key={q.id}
        ref={(el) => {
          cardRefs.current[q.id] = el;
        }}
        className={`rounded-md border p-3 ${
          isHighlighted
            ? "border-primary bg-info-bg"
            : isIncluded
              ? "border-line bg-surface"
              : "border-line bg-canvas"
        }`}
      >
        <div className="flex items-start gap-2.5">
          <input
            type="checkbox"
            checked={isIncluded}
            onChange={() => onToggleIncludeQuestion(q.id)}
            aria-label={`Include question for ${domainLabel}`}
            className="mt-1 h-4 w-4 shrink-0 rounded border-line-strong accent-primary"
          />

          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-2">
                {domainLabel}
              </span>

              <div className="relative" data-question-menu>
                <button
                  type="button"
                  aria-label={`Actions for ${domainLabel} question`}
                  aria-haspopup="menu"
                  aria-expanded={isMenuOpen}
                  onClick={() => setOpenMenuId(isMenuOpen ? null : q.id)}
                  className="inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded border border-transparent text-ink-2 hover:border-line hover:bg-subtle hover:text-ink"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>

                {isMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-7 z-20 min-w-[168px] rounded border border-line-strong bg-surface py-1"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onUpdateQuestion(q.id, {
                          priority: q.priority === "P1" ? "P2" : "P1",
                        });
                        setOpenMenuId(null);
                      }}
                      className="block w-full px-3 py-1.5 text-left text-xs text-ink hover:bg-subtle"
                    >
                      {q.priority === "P1"
                        ? "Move to Ask later"
                        : "Move to Ask first"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onDeleteQuestion(q.id);
                        setOpenMenuId(null);
                      }}
                      className="block w-full px-3 py-1.5 text-left text-xs text-miss-text hover:bg-miss-bg"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>

            <textarea
              value={q.question}
              onChange={(e) =>
                onUpdateQuestion(q.id, { question: e.target.value })
              }
              rows={Math.min(
                4,
                Math.max(1, q.question.split("\n").length),
              )}
              aria-label={`Edit question for ${domainLabel}`}
              className={`w-full resize-none rounded border border-transparent bg-transparent px-1.5 py-1 text-sm leading-snug focus:border-primary focus:bg-surface focus:outline-none ${
                isIncluded ? "text-ink" : "text-ink-2 line-through"
              }`}
            />

            <div className="mt-1">
              <button
                type="button"
                aria-expanded={isWhyOpen}
                onClick={() => toggleWhyDisclosure(q.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink"
              >
                {isWhyOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Why?</span>
              </button>

              {isWhyOpen && (
                <p className="mt-1.5 rounded border border-line bg-canvas px-2.5 py-1.5 text-xs leading-relaxed text-ink-2">
                  {q.rationale}
                </p>
              )}
            </div>
          </div>
        </div>
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header & Segmented Format Picker */}
      <div className="rounded-md border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Client questions
            </h2>
            <p className="text-xs text-ink-2">
              {includedAskFirstCount} to ask first · {includedAskLaterCount} to
              ask later ({includedQuestions.length} selected)
            </p>
          </div>

          <div
            role="group"
            aria-label="Message format"
            className="inline-flex rounded border border-line bg-canvas p-0.5"
          >
            {FORMAT_OPTIONS.map(({ key, label, Icon }) => {
              const selected = format === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFormat(key)}
                  className={`inline-flex min-h-[28px] items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
                    selected
                      ? "bg-primary text-on-primary"
                      : "text-ink-2 hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Primary Action Bar (sticky on mobile, inline on desktop) */}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface px-3.5 py-2.5 lg:static">
        <button
          type="button"
          onClick={handleCopyQuestions}
          disabled={includedQuestions.length === 0}
          className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:bg-subtle disabled:text-ink-2 sm:flex-initial"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy message ({includedQuestions.length})
            </>
          )}
        </button>

        <button
          type="button"
          aria-expanded={showPreview}
          onClick={() => setShowPreview((prev) => !prev)}
          className="inline-flex min-h-[32px] items-center gap-1 rounded border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
        >
          {showPreview ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Preview of message</span>
        </button>

        <span
          role="status"
          aria-live="polite"
          className={
            copied
              ? "rounded border border-ok-border bg-ok-bg px-2 py-1 text-xs font-medium text-ok-text"
              : "sr-only"
          }
        >
          {copied ? "Copied message to clipboard" : ""}
        </span>
      </div>

      {/* Collapsible Message Preview */}
      {showPreview && (
        <div className="rounded-md border border-line bg-surface p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">
              Message preview
            </span>
            <span className="text-xs text-ink-2">
              {FORMAT_OPTIONS.find((opt) => opt.key === format)?.label ??
                "Email"}{" "}
              format
            </span>
          </div>
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded border border-line bg-canvas p-3 font-sans text-xs leading-relaxed text-ink">
            {formattedPreview}
          </pre>
        </div>
      )}

      {/* Ask First Section */}
      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <h4 className="text-xs font-semibold text-ink">
            Ask first ({askFirstQuestions.length})
          </h4>
          <span className="text-xs text-ink-2">
            Needed before quoting or starting
          </span>
        </div>

        {askFirstQuestions.length === 0 ? (
          <div className="rounded-md border border-dashed border-line bg-surface px-4 py-4 text-center text-xs text-ink-2">
            No blocking questions remain.
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {askFirstQuestions.map(renderQuestionCard)}
          </ul>
        )}
      </section>

      {/* Ask Later Section (Collapsed & Unchecked by Default) */}
      {askLaterQuestions.length > 0 && (
        <section className="rounded-md border border-line bg-surface">
          <button
            type="button"
            aria-expanded={showAskLater}
            onClick={() => {
              if (showAskLater) {
                setAskLaterOpen(false);
                if (focusSeq > 0) setAskLaterClosedSeq(focusSeq);
              } else {
                setAskLaterOpen(true);
              }
            }}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-canvas"
          >
            <div className="flex items-center gap-2">
              {showAskLater ? (
                <ChevronDown
                  className="h-4 w-4 text-ink-2"
                  aria-hidden="true"
                />
              ) : (
                <ChevronRight
                  className="h-4 w-4 text-ink-2"
                  aria-hidden="true"
                />
              )}
              <span className="text-xs font-semibold text-ink">
                Ask later ({askLaterQuestions.length})
              </span>
              <span className="text-xs text-ink-2">
                {includedAskLaterCount > 0
                  ? `${includedAskLaterCount} included`
                  : "Unchecked by default"}
              </span>
            </div>
            <span className="text-xs text-ink-2">
              {showAskLater ? "Hide" : "Show"}
            </span>
          </button>

          {showAskLater && (
            <div className="border-t border-line bg-canvas p-3">
              <ul className="flex flex-col gap-2">
                {askLaterQuestions.map(renderQuestionCard)}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Add Custom Follow-Up Question */}
      <form
        onSubmit={handleAddSubmit}
        className="flex flex-col gap-2.5 rounded-md border border-line bg-surface p-3.5"
      >
        <span className="text-xs font-semibold text-ink">
          Add a question
        </span>
        <div className="flex flex-wrap gap-2">
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as QuestionPriority)}
            aria-label="New question timing"
            className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
          >
            <option value="P1">Ask first</option>
            <option value="P2">Ask later</option>
          </select>

          <select
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value as BriefDomainKey)}
            aria-label="New question area"
            className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
          >
            {BRIEF_DOMAINS.map((meta) => (
              <option key={meta.key} value={meta.key}>
                {meta.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={newQuestionText}
            onChange={(e) => setNewQuestionText(e.target.value)}
            placeholder="Write a clear question for the client..."
            aria-label="New question text"
            className="min-h-[32px] min-w-[200px] flex-1 rounded border border-line-strong bg-canvas px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-2 focus:border-primary focus:outline-none"
          />

          <button
            type="submit"
            disabled={!newQuestionText.trim()}
            className="inline-flex min-h-[32px] items-center gap-1 rounded bg-primary px-3 py-1.5 text-xs font-medium text-on-primary hover:bg-primary-hover disabled:bg-subtle disabled:text-ink-2"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </form>
    </div>
  );
}
