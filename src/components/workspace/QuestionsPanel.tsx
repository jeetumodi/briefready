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
  formatQuestionsForCopy,
  type QuestionCopyFormat,
} from "@/lib/workspace-helpers";
import { PriorityBadge } from "./StatusBadge";

interface QuestionsPanelProps {
  questions: PrioritizedQuestion[];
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

  const formattedPreview = useMemo(
    () => formatQuestionsForCopy(sortedQuestions, format),
    [sortedQuestions, format],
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

  const p1Count = sortedQuestions.filter((q) => q.priority === "P1").length;
  const p2Count = sortedQuestions.filter((q) => q.priority === "P2").length;

  return (
    <div className="flex flex-col gap-4">
      {/* Header & Copy Format Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D0D7DE] bg-white px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-[#111827]">
            Prioritized Client Questions
          </h3>
          <p className="font-mono text-xs text-[#4B5563]">
            {p1Count} P1 Blockers · {p2Count} P2 Scope Clarifications
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Question message format"
            className="inline-flex rounded border border-[#D0D7DE] bg-[#F8F9FA] p-0.5"
          >
            <button
              type="button"
              onClick={() => setFormat("email")}
              className={`inline-flex items-center gap-1 rounded-xs px-2.5 py-1 text-xs font-medium ${
                format === "email"
                  ? "bg-white text-[#111827] border border-[#D0D7DE]"
                  : "text-[#4B5563] hover:text-[#111827]"
              }`}
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Email
            </button>
            <button
              type="button"
              onClick={() => setFormat("chat")}
              className={`inline-flex items-center gap-1 rounded-xs px-2.5 py-1 text-xs font-medium ${
                format === "chat"
                  ? "bg-white text-[#111827] border border-[#D0D7DE]"
                  : "text-[#4B5563] hover:text-[#111827]"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => setFormat("markdown")}
              className={`inline-flex items-center gap-1 rounded-xs px-2.5 py-1 text-xs font-medium ${
                format === "markdown"
                  ? "bg-white text-[#111827] border border-[#D0D7DE]"
                  : "text-[#4B5563] hover:text-[#111827]"
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              MD
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyQuestions}
            className="inline-flex items-center gap-1.5 rounded bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied!" : "Copy Message"}
          </button>
        </div>
      </div>

      {/* Editable Question List */}
      <div className="flex flex-col gap-2.5">
        {sortedQuestions.map((q) => (
          <article
            key={q.id}
            className="rounded-md border border-[#D0D7DE] bg-white p-3.5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={q.priority} />
                <span className="font-mono text-xs font-medium text-[#4B5563]">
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
                  className="rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2 py-0.5 font-mono text-[11px] font-medium text-[#111827] hover:bg-[#F1F3F5]"
                >
                  Switch to {q.priority === "P1" ? "P2" : "P1"}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteQuestion(q.id)}
                  aria-label="Delete question"
                  className="rounded p-1 text-[#4B5563] hover:bg-[#FEE2E2] hover:text-[#7F1D1D]"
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
              className="w-full resize-y rounded border border-[#D0D7DE] bg-white px-2.5 py-1.5 text-sm text-[#111827] focus:border-[#1D4ED8] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
            />

            <p className="mt-1.5 text-xs text-[#4B5563]">
              Why ask: {q.rationale}
            </p>
          </article>
        ))}
      </div>

      {/* Add Custom Question */}
      <form
        onSubmit={handleAddSubmit}
        className="flex flex-col gap-2 rounded-md border border-[#D0D7DE] bg-white p-3.5"
      >
        <span className="text-xs font-semibold text-[#111827]">
          Add Custom Clarification Question
        </span>
        <div className="flex flex-wrap gap-2">
          <select
            value={newPriority}
            onChange={(e) =>
              setNewPriority(e.target.value as QuestionPriority)
            }
            aria-label="Priority"
            className="rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1.5 font-mono text-xs text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="P1">P1 Blocker</option>
            <option value="P2">P2 Scope</option>
          </select>

          <select
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value as BriefDomainKey)}
            aria-label="Domain"
            className="rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
          >
            {BRIEF_DOMAINS.map((meta) => (
              <option key={meta.key} value={meta.key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newQuestionText}
            onChange={(e) => setNewQuestionText(e.target.value)}
            placeholder="Write a polite, concrete question for the client..."
            className="w-full rounded border border-[#D0D7DE] bg-white px-3 py-1.5 text-sm text-[#111827] placeholder:text-[#4B5563]/70 focus:border-[#1D4ED8] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={!newQuestionText.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </form>

      {/* Formatted Message Preview */}
      <section className="rounded-md border border-[#D0D7DE] bg-[#F8F9FA] p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-xs font-medium text-[#4B5563]">
            Copy Preview ({format.toUpperCase()})
          </span>
        </div>
        <pre className="max-h-[240px] overflow-y-auto whitespace-pre-wrap rounded border border-[#D0D7DE] bg-white p-3 font-sans text-xs leading-relaxed text-[#111827]">
          {formattedPreview}
        </pre>
      </section>
    </div>
  );
}
