"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  FileCode2,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
} from "lucide-react";
import { UNRESOLVED_FALLBACK } from "@/lib/pipeline/hygiene";
import {
  BRIEF_DOMAINS,
  type BriefDomainKey,
  type EditableBrief,
  type PrioritizedQuestion,
} from "@/lib/pipeline/schema";
import {
  BRIEF_HEADER_DISCLAIMER,
  computeReadinessSummary,
  formatBriefAsMarkdown,
  formatBriefAsPlainText,
  type UiDeliverableChecklistItem,
} from "@/lib/workspace-helpers";
import { StatusBadge } from "./StatusBadge";

interface BriefEditorProps {
  editableBrief: EditableBrief;
  checklist: UiDeliverableChecklistItem[];
  questions: PrioritizedQuestion[];
  onChangeDomainValue: (domain: BriefDomainKey, value: string) => void;
  onRestoreOriginalDomain: (domain: BriefDomainKey) => void;
  onPromoteDomainToUserAdded: (domain: BriefDomainKey) => void;
  onToggleDeliverable: (id: string) => void;
  onEditDeliverableTitle: (id: string, title: string) => void;
  onAddDeliverable: (title: string) => void;
  onDeleteDeliverable: (id: string) => void;
  onSelectEvidenceByStart: (start: number, end: number) => void;
  onAskAboutDomain?: (domain: BriefDomainKey) => void;
}

export function BriefEditor({
  editableBrief,
  checklist,
  questions,
  onChangeDomainValue,
  onRestoreOriginalDomain,
  onPromoteDomainToUserAdded,
  onToggleDeliverable,
  onEditDeliverableTitle,
  onAddDeliverable,
  onDeleteDeliverable,
  onSelectEvidenceByStart,
  onAskAboutDomain,
}: BriefEditorProps) {
  const [newDeliverableTitle, setNewDeliverableTitle] = useState("");
  const [confirmingDomain, setConfirmingDomain] =
    useState<BriefDomainKey | null>(null);
  const [copiedMode, setCopiedMode] = useState<"markdown" | "plain" | null>(
    null,
  );

  const readiness = computeReadinessSummary(editableBrief, questions);

  async function handleCopy(mode: "markdown" | "plain") {
    const content =
      mode === "markdown"
        ? formatBriefAsMarkdown(editableBrief, checklist, questions)
        : formatBriefAsPlainText(editableBrief, checklist, questions);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      // Clipboard API may fail in non-secure contexts; ignore cleanly.
    }
  }

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newDeliverableTitle.trim();
    if (!trimmed) return;
    onAddDeliverable(trimmed);
    setNewDeliverableTitle("");
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar + Header Disclaimer + Readiness Summary */}
      <div className="flex flex-col gap-2.5 rounded-md border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">Project brief</h3>
            <p className="text-xs text-ink-2">{readiness.text}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy("markdown")}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
            >
              {copiedMode === "markdown" ? (
                <Check className="h-3.5 w-3.5 text-ok-line" aria-hidden="true" />
              ) : (
                <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedMode === "markdown" ? "Copied Markdown" : "Copy Markdown"}
            </button>

            <button
              type="button"
              onClick={() => handleCopy("plain")}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-medium text-on-primary hover:bg-primary-hover"
            >
              {copiedMode === "plain" ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedMode === "plain" ? "Copied text" : "Copy plain text"}
            </button>

            <span
              role="status"
              aria-live="polite"
              className={
                copiedMode
                  ? "rounded border border-ok-border bg-ok-bg px-2 py-1 text-xs font-medium text-ok-text"
                  : "sr-only"
              }
            >
              {copiedMode === "markdown"
                ? "Copied Markdown"
                : copiedMode === "plain"
                  ? "Copied text"
                  : ""}
            </span>
          </div>
        </div>

        <p className="rounded border border-line bg-canvas px-3 py-1.5 text-xs text-ink-2">
          {BRIEF_HEADER_DISCLAIMER}
        </p>
      </div>

      {/* 8 Canonical Domains */}
      <div className="flex flex-col gap-3">
        {BRIEF_DOMAINS.map((meta) => {
          const entry = editableBrief[meta.key];
          const isModified =
            Boolean(entry.user_added) ||
            (entry.original_value !== undefined &&
              entry.value !== entry.original_value);
          const isUnconfirmed = entry.status !== "Confirmed";
          const isAwaitingConfirm = confirmingDomain === meta.key;

          return (
            <section
              key={meta.key}
              className="rounded-md border border-line bg-surface p-3.5"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-ink">
                    {meta.label}
                  </h4>
                  <StatusBadge status={entry.status} compact />
                  {entry.user_added && (
                    <span className="inline-flex items-center gap-1 rounded border border-info-border bg-info-bg px-2 py-0.5 text-xs font-medium text-info-text">
                      <UserCheck className="h-3 w-3" aria-hidden="true" />
                      User-added
                    </span>
                  )}
                </div>

                {isModified && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingDomain(null);
                      onRestoreOriginalDomain(meta.key);
                    }}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-line-strong hover:text-ink"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Restore original
                  </button>
                )}
              </div>

              {isUnconfirmed ? (
                <div className="flex flex-col gap-2">
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                      entry.status === "Unclear"
                        ? "border-warn-border bg-warn-bg text-warn-text"
                        : "border-miss-border bg-miss-bg text-miss-text"
                    }`}
                  >
                    <div>
                      <span className="font-semibold">
                        {UNRESOLVED_FALLBACK}
                      </span>
                      {entry.status === "Unclear" &&
                        entry.evidence_quotes.length > 0 && (
                          <span className="ml-1.5 text-ink">
                            (client said{" "}
                            <span className="font-mono">
                              {entry.evidence_quotes
                                .map((ev) => `“${ev.quote}”`)
                                .join("; ")}
                            </span>
                            )
                          </span>
                        )}
                    </div>

                    {onAskAboutDomain && (
                      <button
                        type="button"
                        onClick={() => onAskAboutDomain(meta.key)}
                        className="shrink-0 font-medium text-link underline-offset-2 hover:underline"
                      >
                        Ask about this
                      </button>
                    )}
                  </div>

                  {isAwaitingConfirm ? (
                    <div
                      role="alertdialog"
                      aria-label={`Confirm promoting ${meta.label}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-info-border bg-info-bg px-3 py-2 text-xs text-info-text"
                    >
                      <span>
                        This detail isn&apos;t in the client&apos;s text. Mark
                        as confirmed by you?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmingDomain(null);
                            onPromoteDomainToUserAdded(meta.key);
                          }}
                          className="min-h-[28px] rounded bg-primary px-2.5 py-1 text-xs font-medium text-on-primary hover:bg-primary-hover"
                        >
                          Mark User-added
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingDomain(null)}
                          className="min-h-[28px] rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmingDomain(meta.key)}
                        className="min-h-[28px] rounded border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
                      >
                        Mark as confirmed by you
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <label htmlFor={`brief-${meta.key}`} className="sr-only">
                    {meta.label}
                  </label>
                  <textarea
                    id={`brief-${meta.key}`}
                    value={entry.value}
                    onChange={(e) =>
                      onChangeDomainValue(meta.key, e.target.value)
                    }
                    rows={Math.max(
                      2,
                      Math.min(5, entry.value.split("\n").length),
                    )}
                    className="w-full resize-y rounded border border-line-strong bg-surface px-3 py-2 text-sm leading-[22px] text-ink focus:border-primary focus:outline-none"
                  />
                </>
              )}

              {entry.evidence_quotes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {entry.evidence_quotes.map((ev, idx) => (
                    <button
                      key={`${meta.key}-ev-${idx}`}
                      type="button"
                      onClick={() =>
                        onSelectEvidenceByStart(ev.start, ev.end)
                      }
                      className="inline-flex min-h-[28px] items-center gap-1 rounded border border-line bg-canvas px-2 py-0.5 text-xs text-ink-2 hover:border-line-strong hover:text-ink"
                    >
                      <MapPin className="h-3 w-3 shrink-0 text-link" aria-hidden="true" />
                      <span className="max-w-[260px] truncate font-mono">
                        “{ev.quote}”
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Interactive Deliverables Checklist */}
      <section className="rounded-md border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-ink">
              Deliverables checklist
            </h4>
            <p className="text-xs text-ink-2">
              Built from verified client quotes or items you add.
            </p>
          </div>
          <span className="text-xs text-ink-2">
            {checklist.filter((c) => c.done).length} / {checklist.length} done
          </span>
        </div>

        {checklist.length === 0 ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-dashed border-line bg-canvas px-3 py-3 text-xs text-ink-2">
            <div>
              <span className="font-medium text-ink">
                {UNRESOLVED_FALLBACK}:
              </span>{" "}
              No concrete deliverables were found in the client&apos;s message. Add
              items below once confirmed.
            </div>
            {onAskAboutDomain && (
              <button
                type="button"
                onClick={() => onAskAboutDomain("deliverables")}
                className="shrink-0 font-medium text-link underline-offset-2 hover:underline"
              >
                Ask about this
              </button>
            )}
          </div>
        ) : (
          <ul className="mb-3 flex flex-col gap-2">
            {checklist.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1.5 rounded border border-line bg-canvas p-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => onToggleDeliverable(item.id)}
                    aria-label={`Mark ${item.title} done`}
                    className="h-4 w-4 shrink-0 rounded border-line-strong accent-primary"
                  />
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) =>
                      onEditDeliverableTitle(item.id, e.target.value)
                    }
                    aria-label="Deliverable title"
                    className={`w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm focus:border-primary focus:bg-surface focus:outline-none ${
                      item.done
                        ? "text-ink-2 line-through"
                        : "text-ink"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteDeliverable(item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded p-1 text-ink-2 hover:bg-miss-bg hover:text-miss-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {item.manual ? (
                  <span className="pl-6 text-xs text-ink-2">
                    Added manually during brief review
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectEvidenceByStart(item.start, item.end)
                    }
                    className="ml-6 inline-flex min-h-[24px] w-fit items-center gap-1 text-xs text-link hover:underline"
                  >
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="font-mono">“{item.source_quote}”</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAddSubmit} className="flex gap-2">
          <label htmlFor="new-deliverable-input" className="sr-only">
            Add confirmed deliverable
          </label>
          <input
            id="new-deliverable-input"
            type="text"
            value={newDeliverableTitle}
            onChange={(e) => setNewDeliverableTitle(e.target.value)}
            placeholder="Add confirmed deliverable (e.g., Responsive Home + Pricing pages)..."
            className="w-full rounded border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-ink-2 focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newDeliverableTitle.trim()}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle disabled:bg-subtle disabled:text-ink-2"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Row
          </button>
        </form>
      </section>
    </div>
  );
}
