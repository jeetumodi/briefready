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
} from "lucide-react";
import { UNRESOLVED_FALLBACK } from "@/lib/pipeline/hygiene";
import {
  BRIEF_DOMAINS,
  type BriefDomainKey,
  type EditableBrief,
} from "@/lib/pipeline/schema";
import {
  formatBriefAsMarkdown,
  formatBriefAsPlainText,
  type UiDeliverableChecklistItem,
} from "@/lib/workspace-helpers";
import { StatusBadge } from "./StatusBadge";

interface BriefEditorProps {
  editableBrief: EditableBrief;
  checklist: UiDeliverableChecklistItem[];
  onChangeDomainValue: (domain: BriefDomainKey, value: string) => void;
  onResetDomainToFallback: (domain: BriefDomainKey) => void;
  onToggleDeliverable: (id: string) => void;
  onEditDeliverableTitle: (id: string, title: string) => void;
  onAddDeliverable: (title: string) => void;
  onDeleteDeliverable: (id: string) => void;
  onSelectEvidenceByStart: (start: number, end: number) => void;
}

export function BriefEditor({
  editableBrief,
  checklist,
  onChangeDomainValue,
  onResetDomainToFallback,
  onToggleDeliverable,
  onEditDeliverableTitle,
  onAddDeliverable,
  onDeleteDeliverable,
  onSelectEvidenceByStart,
}: BriefEditorProps) {
  const [newDeliverableTitle, setNewDeliverableTitle] = useState("");
  const [copiedMode, setCopiedMode] = useState<"markdown" | "plain" | null>(
    null,
  );

  const unresolvedCount = BRIEF_DOMAINS.filter(
    (meta) =>
      editableBrief[meta.key].value.trim() === "" ||
      editableBrief[meta.key].value.trim() === UNRESOLVED_FALLBACK,
  ).length;

  async function handleCopy(mode: "markdown" | "plain") {
    const content =
      mode === "markdown"
        ? formatBriefAsMarkdown(editableBrief, checklist)
        : formatBriefAsPlainText(editableBrief, checklist);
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
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#D0D7DE] bg-white px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-[#111827]">
            Confirmed-Only Editable Brief
          </h3>
          <p className="text-xs text-[#4B5563]">
            {unresolvedCount} of {BRIEF_DOMAINS.length} domains currently{" "}
            <span className="font-mono">{UNRESOLVED_FALLBACK}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy("markdown")}
            className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
          >
            {copiedMode === "markdown" ? (
              <Check className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
            ) : (
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedMode === "markdown" ? "Copied MD" : "Copy Markdown"}
          </button>

          <button
            type="button"
            onClick={() => handleCopy("plain")}
            className="inline-flex items-center gap-1.5 rounded bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF]"
          >
            {copiedMode === "plain" ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedMode === "plain" ? "Copied Text" : "Copy Plain Text"}
          </button>
        </div>
      </div>

      {/* 8 Canonical Domains */}
      <div className="flex flex-col gap-3">
        {BRIEF_DOMAINS.map((meta) => {
          const entry = editableBrief[meta.key];
          const isFallback = entry.value.trim() === UNRESOLVED_FALLBACK;

          return (
            <section
              key={meta.key}
              className="rounded-md border border-[#D0D7DE] bg-white p-3.5"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-[#111827]">
                    {meta.label}
                  </h4>
                  <StatusBadge status={entry.status} compact />
                </div>

                {!isFallback && entry.status !== "Confirmed" && (
                  <button
                    type="button"
                    onClick={() => onResetDomainToFallback(meta.key)}
                    className="inline-flex items-center gap-1 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#4B5563] hover:text-[#111827]"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset to {UNRESOLVED_FALLBACK}
                  </button>
                )}
              </div>

              <label htmlFor={`brief-${meta.key}`} className="sr-only">
                {meta.label}
              </label>
              <textarea
                id={`brief-${meta.key}`}
                value={entry.value}
                onChange={(e) => onChangeDomainValue(meta.key, e.target.value)}
                rows={Math.max(2, Math.min(5, entry.value.split("\n").length))}
                className={`w-full resize-y rounded border border-[#D0D7DE] px-3 py-2 text-sm leading-relaxed focus:border-[#1D4ED8] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8] ${
                  isFallback
                    ? "bg-[#F8F9FA] font-mono text-xs text-[#4B5563]"
                    : "bg-white text-[#111827]"
                }`}
              />

              {entry.evidence_quotes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {entry.evidence_quotes.map((ev, idx) => (
                    <button
                      key={`${meta.key}-ev-${idx}`}
                      type="button"
                      onClick={() =>
                        onSelectEvidenceByStart(ev.start, ev.end)
                      }
                      className="inline-flex items-center gap-1 rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2 py-0.5 font-mono text-[11px] text-[#4B5563] hover:border-[#8C959F] hover:text-[#111827]"
                    >
                      <MapPin className="h-3 w-3 text-[#1D4ED8]" aria-hidden="true" />
                      <span className="max-w-[260px] truncate">
                        &ldquo;{ev.quote}&rdquo;
                      </span>
                      <span>
                        [{ev.start}:{ev.end}]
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
      <section className="rounded-md border border-[#D0D7DE] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-[#111827]">
              Deliverables Checklist
            </h4>
            <p className="text-xs text-[#4B5563]">
              Populated solely from verified Deliverables quotes or explicit manual
              additions.
            </p>
          </div>
          <span className="font-mono text-xs text-[#4B5563]">
            {checklist.filter((c) => c.done).length} / {checklist.length} done
          </span>
        </div>

        {checklist.length === 0 ? (
          <div className="mb-3 rounded border border-dashed border-[#D0D7DE] bg-[#F8F9FA] px-3 py-3 text-xs text-[#4B5563]">
            <span className="font-mono font-medium text-[#111827]">
              {UNRESOLVED_FALLBACK}:
            </span>{" "}
            No concrete deliverables were verified in the client request. Add
            items below after client confirmation.
          </div>
        ) : (
          <ul className="mb-3 flex flex-col gap-2">
            {checklist.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1.5 rounded border border-[#D0D7DE] bg-[#F8F9FA] p-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => onToggleDeliverable(item.id)}
                    aria-label={`Mark ${item.title} done`}
                    className="h-4 w-4 shrink-0 rounded border-[#8C959F] accent-[#1D4ED8]"
                  />
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) =>
                      onEditDeliverableTitle(item.id, e.target.value)
                    }
                    aria-label="Deliverable title"
                    className={`w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none ${
                      item.done
                        ? "text-[#4B5563] line-through"
                        : "text-[#111827]"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteDeliverable(item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="rounded p-1 text-[#4B5563] hover:bg-[#FEE2E2] hover:text-[#7F1D1D]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {item.manual ? (
                  <span className="pl-6 font-mono text-[11px] text-[#4B5563]">
                    Added manually during brief review
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectEvidenceByStart(item.start, item.end)
                    }
                    className="ml-6 inline-flex w-fit items-center gap-1 font-mono text-[11px] text-[#1D4ED8] hover:underline"
                  >
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    &ldquo;{item.source_quote}&rdquo; [{item.start}:{item.end}]
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAddSubmit} className="flex gap-2">
          <input
            type="text"
            value={newDeliverableTitle}
            onChange={(e) => setNewDeliverableTitle(e.target.value)}
            placeholder="Add confirmed deliverable (e.g., Responsive Home + Pricing pages)..."
            className="w-full rounded border border-[#D0D7DE] bg-white px-3 py-1.5 text-sm text-[#111827] placeholder:text-[#4B5563]/70 focus:border-[#1D4ED8] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={!newDeliverableTitle.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Row
          </button>
        </form>
      </section>
    </div>
  );
}
