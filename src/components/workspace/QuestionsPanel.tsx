"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  FileCode2,
  Mail,
  MessageSquare,
  Plus,
  Trash2,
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
import { PriorityBadge } from "./StatusBadge";

interface QuestionsPanelProps {
  questions: PrioritizedQuestion[];
  excludedQuestionIds: Set<string>;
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

export function QuestionsPanel({
  questions,
  excludedQuestionIds,
  onToggleIncludeQuestion,
  onUpdateQuestion,
  onAddQuestion,
  onDeleteQuestion,
}: QuestionsPanelProps) {
  const [format, setFormat] = useState<QuestionCopyFormat>("email");
  const [copied, setCopied] = useState(false);
  const [newQuestionText, setNewQuestionText] = useState("");
  const [newPriority, setNewPriority] = useState<QuestionPriority>("P1");
  const [newDomain, setNewDomain] = useState<BriefDomainKey>("deliverables");

  const sortedQuestions = useMemo(() => {
    return [...questions].sort((a, b) =>
      a.priority === b.priority ? 0 : a.priority === "P1" ? -1 : 1,
    );
  }, [questions]);

  const includedQuestions = useMemo(
    () => filterIncludedQuestions(sortedQuestions, excludedQuestionIds),
    [sortedQuestions, excludedQuestionIds],
  );

  const formattedPreview = useMemo(
    () => formatQuestionsForCopy(includedQuestions, format),
    [includedQuestions, format],
  );

  async function handleCopyQuestions() {
    try {
      await navigator.clipboard.writeText(formattedPreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable; ignore cleanly.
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
    setNewQuestionText("");
  }

  const p1Count = includedQuestions.filter((q) => q.priority === "P1").length;
  const p2Count = includedQuestions.filter((q) => q.priority === "P2").length;

  return (
    <div className="flex flex-col gap-4">
      {/* Header & Copy Format Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Prioritized Client Questions
          </h3>
          <p className="font-mono text-xs text-ink-2">
            {p1Count} P1 Blockers · {p2Count} P2 Scope Clarifications ({includedQuestions.length} included)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Question message format"
            className="inline-flex rounded border border-line bg-canvas p-0.5"
          >
            <button
              type="button"
              onClick={() => setFormat("email")}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-xs px-2.5 py-1 text-xs font-medium ${
                format === "email"
                  ? "bg-surface text-ink border border-line"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Email
            </button>
            <button
              type="button"
              onClick={() => setFormat("chat")}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-xs px-2.5 py-1 text-xs font-medium ${
                format === "chat"
                  ? "bg-surface text-ink border border-line"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => setFormat("markdown")}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-xs px-2.5 py-1 text-xs font-medium ${
                format === "markdown"
                  ? "bg-surface text-ink border border-line"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              MD
            </button>
          </div>

          <button
            type="button"
            disabled={includedQuestions.length === 0}
            onClick={handleCopyQuestions}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-medium text-on-primary hover:bg-primary-hover disabled:bg-subtle disabled:text-ink-2"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy Message"}
          </button>

          <span
            role="status"
            aria-live="polite"
            className={
              copied
                ? "rounded border border-ok-border bg-ok-bg px-2 py-1 font-mono text-xs font-medium text-ok-text"
                : "sr-only"
            }
          >
            {copied ? "Copied" : ""}
          </span>
        </div>
      </div>

      {/* Editable Question List */}
      <div className="flex flex-col gap-2.5">
        {sortedQuestions.map((q) => {
          const isIncluded = !excludedQuestionIds.has(q.id);
          return (
            <article
              key={q.id}
              className={`rounded-md border border-line bg-surface p-3.5 ${
                isIncluded ? "" : "opacity-65"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[24px] cursor-pointer items-center gap-1.5 rounded border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      onChange={() => onToggleIncludeQuestion(q.id)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>Include</span>
                  </label>
                  <PriorityBadge priority={q.priority} />
                  <span className="font-mono text-xs font-medium text-ink-2">
                    {BRIEF_DOMAIN_MAP[q.domain].label}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateQuestion(q.id, {
                        priority: q.priority === "P1" ? "P2" : "P1",
                      })
                    }
                    className="min-h-[28px] rounded border border-line bg-canvas px-2.5 py-1 font-mono text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
                  >
                    Switch to {q.priority === "P1" ? "P2" : "P1"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(q.id)}
                    aria-label="Delete question"
                    className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded p-1 text-ink-2 hover:bg-miss-bg hover:text-miss-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <label htmlFor={`question-${q.id}`} className="sr-only">
                Question text
              </label>
              <textarea
                id={`question-${q.id}`}
                value={q.question}
                onChange={(e) =>
                  onUpdateQuestion(q.id, { question: e.target.value })
                }
                rows={2}
                className="w-full resize-y rounded border border-line-strong bg-surface px-2.5 py-1.5 text-sm text-ink focus:border-primary focus:outline-none"
              />

              <p className="mt-1.5 text-xs text-ink-2">
                Why ask: {q.rationale}
              </p>
            </article>
          );
        })}
      </div>

      {/* Add Custom Question */}
      <form
        onSubmit={handleAddSubmit}
        className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3.5"
      >
        <span className="text-xs font-semibold text-ink">
          Add Custom Clarification Question
        </span>
        <div className="flex flex-wrap gap-2">
          <select
            value={newPriority}
            onChange={(e) =>
              setNewPriority(e.target.value as QuestionPriority)
            }
            aria-label="Priority"
            className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink focus:border-primary focus:outline-none"
          >
            <option value="P1">P1 Blocker</option>
            <option value="P2">P2 Scope</option>
          </select>

          <select
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value as BriefDomainKey)}
            aria-label="Domain"
            className="min-h-[32px] rounded border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
          >
            {BRIEF_DOMAINS.map((meta) => (
              <option key={meta.key} value={meta.key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <label htmlFor="custom-question-input" className="sr-only">
            Custom clarification question
          </label>
          <input
            id="custom-question-input"
            type="text"
            value={newQuestionText}
            onChange={(e) => setNewQuestionText(e.target.value)}
            placeholder="Write a polite, concrete question for the client..."
            className="w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-ink-2 focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newQuestionText.trim()}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle disabled:bg-subtle disabled:text-ink-2"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </form>

      {/* Formatted Message Preview */}
      <section className="rounded-md border border-line bg-canvas p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-xs font-medium text-ink-2">
            Copy Preview ({format.toUpperCase()})
          </span>
        </div>
        <pre className="max-h-[240px] overflow-y-auto whitespace-pre-wrap rounded border border-line bg-surface p-3 font-sans text-xs leading-relaxed text-ink">
          {formattedPreview}
        </pre>
      </section>
    </div>
  );
}
