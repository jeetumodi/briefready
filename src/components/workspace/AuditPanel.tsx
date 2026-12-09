"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ChevronDown,
  ChevronRight,
  HelpCircle,
  MapPin,
  X,
} from "lucide-react";
import {
  BRIEF_DOMAINS,
  BRIEF_DOMAIN_MAP,
  type AuditStatus,
  type BriefDomainKey,
  type EditableBrief,
  type VerifiedConfirmedItem,
  type VerifiedUnclearItem,
} from "@/lib/pipeline/schema";
import type { SmellMatch } from "@/lib/pipeline/smell-scanner";
import type { UiMissingDecision } from "@/lib/workspace-helpers";
import { StatusBadge } from "./StatusBadge";

type FilterOption = "All" | AuditStatus;
type ReviewViewMode = "simple" | "detailed";

const HELP_BANNER_STORAGE_KEY = "briefready.review_help_dismissed";
const HELP_BANNER_EVENT = "briefready-help-banner-change";

function subscribeHelpBanner(callback: () => void) {
  window.addEventListener(HELP_BANNER_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(HELP_BANNER_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getHelpBannerSnapshot(): boolean {
  try {
    return window.sessionStorage.getItem(HELP_BANNER_STORAGE_KEY) !== "1";
  } catch {
    return true;
  }
}

function getHelpBannerServerSnapshot(): boolean {
  return true;
}

interface AuditPanelProps {
  confirmedItems: VerifiedConfirmedItem[];
  unclearItems: VerifiedUnclearItem[];
  missingDecisions: UiMissingDecision[];
  smellMatches: SmellMatch[];
  editableBrief?: EditableBrief;
  activeHighlightId: string | null;
  focusRequestSeq?: number;
  requestedFilter?: { filter: FilterOption; seq: number } | null;
  focusHeadingSeq?: number;
  onSelectHighlight: (highlightId: string) => void;
  onReclassify: (
    itemId: string,
    fromStatus: AuditStatus,
    toStatus: AuditStatus,
  ) => void;
}

interface AreaGroup {
  domain: BriefDomainKey;
  label: string;
  worstStatus: AuditStatus;
  previewQuote: string | null;
  confirmed: VerifiedConfirmedItem[];
  unclear: VerifiedUnclearItem[];
  missing: UiMissingDecision[];
}

function getStatusSortRank(status: AuditStatus): number {
  switch (status) {
    case "Unclear":
      return 0;
    case "Missing":
      return 1;
    case "Confirmed":
      return 2;
  }
}

export function AuditPanel({
  confirmedItems,
  unclearItems,
  missingDecisions,
  smellMatches,
  editableBrief,
  activeHighlightId,
  focusRequestSeq = 0,
  requestedFilter = null,
  focusHeadingSeq = 0,
  onSelectHighlight,
  onReclassify,
}: AuditPanelProps) {
  const externalFilterSeq = requestedFilter?.seq ?? 0;
  const [viewMode, setViewMode] = useState<ReviewViewMode>("simple");
  const [filterState, setFilterState] = useState<{
    filter: FilterOption;
    highlightSeq: number;
    externalSeq: number;
  }>({ filter: "All", highlightSeq: 0, externalSeq: 0 });
  const [manuallyExpandedDomains, setManuallyExpandedDomains] = useState<
    Set<BriefDomainKey>
  >(() => new Set());
  const [closedFocusSeqByDomain, setClosedFocusSeqByDomain] = useState<
    Partial<Record<BriefDomainKey, number>>
  >({});

  const showHelpBanner = useSyncExternalStore(
    subscribeHelpBanner,
    getHelpBannerSnapshot,
    getHelpBannerServerSnapshot,
  );

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (focusHeadingSeq > 0) {
      headingRef.current?.focus();
    }
  }, [focusHeadingSeq]);

  function handleDismissHelpBanner() {
    try {
      window.sessionStorage.setItem(HELP_BANNER_STORAGE_KEY, "1");
      window.dispatchEvent(new Event(HELP_BANNER_EVENT));
    } catch {
      // Ignore storage access errors.
    }
  }

  const filter: FilterOption =
    focusRequestSeq > filterState.highlightSeq
      ? "All"
      : externalFilterSeq > filterState.externalSeq
        ? (requestedFilter?.filter ?? "All")
        : filterState.filter;

  function setFilter(nextFilter: FilterOption) {
    setFilterState({
      filter: nextFilter,
      highlightSeq: focusRequestSeq,
      externalSeq: externalFilterSeq,
    });
  }

  const focusedItem = useMemo(() => {
    if (focusRequestSeq <= 0 || !activeHighlightId) return undefined;
    return (
      confirmedItems.find((i) => i.id === activeHighlightId) ??
      unclearItems.find((i) => i.id === activeHighlightId)
    );
  }, [focusRequestSeq, activeHighlightId, confirmedItems, unclearItems]);

  // Group findings across the 8 project areas and sort attention-needed first.
  const areaGroups: AreaGroup[] = useMemo(() => {
    const groups: AreaGroup[] = BRIEF_DOMAINS.map((meta) => {
      const confirmed = confirmedItems.filter((i) => i.domain === meta.key);
      const unclear = unclearItems.filter((i) => i.domain === meta.key);
      const missing = missingDecisions.filter((i) => i.domain === meta.key);

      let worstStatus: AuditStatus;
      if (editableBrief?.[meta.key]?.user_added) {
        worstStatus = "Confirmed";
      } else if (unclear.length > 0) {
        worstStatus = "Unclear";
      } else if (confirmed.length > 0) {
        worstStatus = "Confirmed";
      } else if (missing.length > 0) {
        worstStatus = "Missing";
      } else {
        worstStatus = editableBrief?.[meta.key]?.status ?? "Missing";
      }

      const previewQuote =
        unclear[0]?.source_quote ?? confirmed[0]?.source_quote ?? null;

      return {
        domain: meta.key,
        label: meta.label,
        worstStatus,
        previewQuote,
        confirmed,
        unclear,
        missing,
      };
    });

    return groups.sort((a, b) => {
      const diff =
        getStatusSortRank(a.worstStatus) - getStatusSortRank(b.worstStatus);
      if (diff !== 0) return diff;
      return (
        BRIEF_DOMAINS.findIndex((d) => d.key === a.domain) -
        BRIEF_DOMAINS.findIndex((d) => d.key === b.domain)
      );
    });
  }, [confirmedItems, unclearItems, missingDecisions, editableBrief]);

  // Scroll highlighted finding into view when clicked from the message pane.
  useEffect(() => {
    if (focusRequestSeq <= 0 || !activeHighlightId) {
      return;
    }

    const timer = window.setTimeout(() => {
      const node = itemRefs.current[activeHighlightId];
      if (node && typeof node.scrollIntoView === "function") {
        node.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }, 30);

    return () => window.clearTimeout(timer);
  }, [focusRequestSeq, activeHighlightId]);

  function isDomainExpanded(domain: BriefDomainKey): boolean {
    if (manuallyExpandedDomains.has(domain)) return true;
    return (
      focusRequestSeq > 0 &&
      focusedItem?.domain === domain &&
      closedFocusSeqByDomain[domain] !== focusRequestSeq
    );
  }

  function toggleDomain(domain: BriefDomainKey) {
    const currentlyOpen = isDomainExpanded(domain);
    setManuallyExpandedDomains((prev) => {
      const next = new Set(prev);
      if (currentlyOpen) {
        next.delete(domain);
      } else {
        next.add(domain);
      }
      return next;
    });
    if (currentlyOpen && focusRequestSeq > 0) {
      setClosedFocusSeqByDomain((prev) => ({
        ...prev,
        [domain]: focusRequestSeq,
      }));
    }
  }

  const totalCount =
    confirmedItems.length + unclearItems.length + missingDecisions.length;

  const filteredAreas = useMemo(() => {
    if (filter === "All") return areaGroups;
    return areaGroups.filter((group) => {
      if (filter === "Confirmed") return group.confirmed.length > 0;
      if (filter === "Unclear") return group.unclear.length > 0;
      return group.missing.length > 0 || group.worstStatus === "Missing";
    });
  }, [areaGroups, filter]);

  const showConfirmed = filter === "All" || filter === "Confirmed";
  const showUnclear = filter === "All" || filter === "Unclear";
  const showMissing = filter === "All" || filter === "Missing";

  function renderConfirmedCard(item: VerifiedConfirmedItem) {
    const isActive = item.id === activeHighlightId;
    return (
      <div
        key={item.id}
        ref={(el) => {
          itemRefs.current[item.id] = el;
        }}
        className={`rounded border p-3 ${
          isActive
            ? "border-ok-line bg-ok-bg"
            : "border-line bg-surface"
        }`}
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="Confirmed" compact />
            <span className="text-xs font-semibold text-ink">
              {BRIEF_DOMAIN_MAP[item.domain].label}
            </span>
            {item.needs_human_check && (
              <span className="rounded border border-warn-border bg-warn-bg px-1.5 py-0.5 text-xs font-medium text-warn-text">
                Check wording
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectHighlight(item.id)}
            className="inline-flex min-h-[26px] items-center gap-1 rounded border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
          >
            <MapPin className="h-3 w-3 text-ok-line" aria-hidden="true" />
            Show in message
          </button>
        </div>

        <p className="mb-1.5 text-sm text-ink">{item.summary}</p>

        <button
          type="button"
          onClick={() => onSelectHighlight(item.id)}
          className="mb-2 block w-full rounded border border-ok-border bg-ok-bg px-2.5 py-1.5 text-left font-mono text-xs text-ink hover:bg-ok-hover"
        >
          “{item.source_quote}”
        </button>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2 text-xs text-ink-2">
          <span>Change status:</span>
          <button
            type="button"
            onClick={() => onReclassify(item.id, "Confirmed", "Unclear")}
            className="rounded border border-line bg-canvas px-2 py-0.5 font-medium text-ink hover:border-line-strong hover:bg-subtle"
          >
            Mark unclear
          </button>
          <button
            type="button"
            onClick={() => onReclassify(item.id, "Confirmed", "Missing")}
            className="rounded border border-line bg-canvas px-2 py-0.5 font-medium text-ink hover:border-line-strong hover:bg-subtle"
          >
            Mark missing
          </button>
        </div>
      </div>
    );
  }

  function renderUnclearCard(item: VerifiedUnclearItem) {
    const isActive = item.id === activeHighlightId;
    return (
      <div
        key={item.id}
        ref={(el) => {
          itemRefs.current[item.id] = el;
        }}
        className={`rounded border p-3 ${
          isActive
            ? "border-warn-line bg-warn-bg"
            : "border-line bg-surface"
        }`}
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="Unclear" compact />
            <span className="text-xs font-semibold text-ink">
              {BRIEF_DOMAIN_MAP[item.domain].label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelectHighlight(item.id)}
            className="inline-flex min-h-[26px] items-center gap-1 rounded border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle"
          >
            <MapPin className="h-3 w-3 text-warn-line" aria-hidden="true" />
            Show in message
          </button>
        </div>

        <p className="mb-1 text-sm font-medium text-ink">{item.summary}</p>
        <p className="mb-1.5 text-xs text-warn-text">{item.ambiguity_reason}</p>

        <button
          type="button"
          onClick={() => onSelectHighlight(item.id)}
          className="mb-2 block w-full rounded border border-warn-border bg-warn-bg px-2.5 py-1.5 text-left font-mono text-xs text-ink"
        >
          “{item.source_quote}”
        </button>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2 text-xs text-ink-2">
          <span>Change status:</span>
          <button
            type="button"
            onClick={() => onReclassify(item.id, "Unclear", "Confirmed")}
            className="rounded border border-ok-border bg-ok-bg px-2 py-0.5 font-medium text-ok-text hover:bg-ok-hover"
          >
            Confirm
          </button>
          <button
            type="button"
            onClick={() => onReclassify(item.id, "Unclear", "Missing")}
            className="rounded border border-line bg-canvas px-2 py-0.5 font-medium text-ink hover:border-line-strong hover:bg-subtle"
          >
            Mark missing
          </button>
        </div>
      </div>
    );
  }

  function renderMissingCard(item: UiMissingDecision) {
    return (
      <div
        key={item.id}
        className="rounded border border-line bg-surface p-3"
      >
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <StatusBadge status="Missing" compact />
          <span className="text-xs font-semibold text-ink">
            {BRIEF_DOMAIN_MAP[item.domain].label}
          </span>
        </div>

        <p className="mb-1 text-sm font-medium text-ink">{item.topic}</p>
        <p className="text-xs text-ink-2">{item.impact}</p>

        {item.verifiedSpan && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-xs text-ink-2">
            <span>Change status:</span>
            <button
              type="button"
              onClick={() => onReclassify(item.id, "Missing", "Confirmed")}
              className="rounded border border-ok-border bg-ok-bg px-2 py-0.5 font-medium text-ok-text hover:bg-ok-hover"
            >
              Restore as confirmed
            </button>
            <button
              type="button"
              onClick={() => onReclassify(item.id, "Missing", "Unclear")}
              className="rounded border border-warn-border bg-warn-bg px-2 py-0.5 font-medium text-warn-text"
            >
              Restore as unclear
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Dismissible First-Time Help Banner */}
      {showHelpBanner && (
        <div
          role="note"
          className="flex items-start justify-between gap-3 rounded-md border border-info-border bg-info-bg px-3.5 py-2.5 text-xs text-info-text"
        >
          <div className="flex items-start gap-2">
            <HelpCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-link"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              Green = client was clear. Yellow = could mean different things.
              Red = not mentioned. Start with the questions.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismissHelpBanner}
            aria-label="Dismiss help banner"
            className="inline-flex min-h-[24px] min-w-[24px] shrink-0 items-center justify-center rounded border border-info-border bg-surface text-link hover:bg-subtle"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Filter Chips + Simple/Detailed View Toggle */}
      <div className="rounded-md border border-line bg-surface p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Review
          </h2>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filter items by status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { key: "All", label: `All (${totalCount})` },
                {
                  key: "Confirmed",
                  label: `Confirmed (${confirmedItems.length})`,
                },
                { key: "Unclear", label: `Unclear (${unclearItems.length})` },
                {
                  key: "Missing",
                  label: `Missing (${missingDecisions.length})`,
                },
              ] as const
            ).map((chip) => {
              const selected = filter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(chip.key)}
                  className={`inline-flex min-h-[30px] items-center rounded border px-2.5 py-1 text-xs font-medium ${
                    selected
                      ? "border-primary bg-primary text-on-primary"
                      : "border-line bg-canvas text-ink hover:border-line-strong hover:bg-subtle"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Review view mode"
            className="inline-flex rounded border border-line bg-canvas p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "simple"}
              onClick={() => setViewMode("simple")}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                viewMode === "simple"
                  ? "bg-primary text-on-primary"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "detailed"}
              onClick={() => setViewMode("detailed")}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                viewMode === "detailed"
                  ? "bg-primary text-on-primary"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              Detailed
            </button>
          </div>
        </div>

        <p className="mt-2.5 border-t border-line pt-2 text-xs text-ink-2">
          <strong className="font-medium text-ink">Confirmed</strong> — the
          client clearly said this ·{" "}
          <strong className="font-medium text-ink">Unclear</strong> — could be
          read more than one way ·{" "}
          <strong className="font-medium text-ink">Missing</strong> — not
          mentioned
        </p>
      </div>

      {/* Simple View: 8-Area Accordion */}
      {viewMode === "simple" ? (
        filteredAreas.length === 0 ? (
          <div className="rounded-md border border-line bg-surface p-6 text-center text-sm text-ink-2">
            No project areas match the {filter} filter.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filteredAreas.map((group) => {
              const isExpanded = isDomainExpanded(group.domain);
              const detailCount =
                group.confirmed.length +
                group.unclear.length +
                group.missing.length;

              return (
                <section
                  key={group.domain}
                  className="rounded-md border border-line bg-surface"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleDomain(group.domain)}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-canvas"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isExpanded ? (
                          <ChevronDown
                            className="h-4 w-4 shrink-0 text-ink-2"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-ink-2"
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-sm font-semibold text-ink">
                          {group.label}
                        </span>
                        <StatusBadge status={group.worstStatus} compact />
                      </div>

                      <p className="mt-1 truncate pl-6 text-xs text-ink-2">
                        {group.previewQuote ? (
                          <>
                            Client said:{" "}
                            <span className="font-mono text-ink">
                              “{group.previewQuote}”
                            </span>
                          </>
                        ) : (
                          <span>Not mentioned</span>
                        )}
                      </p>
                    </div>

                    <span className="shrink-0 text-xs text-ink-2">
                      {detailCount} item{detailCount === 1 ? "" : "s"}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="flex flex-col gap-2.5 border-t border-line bg-canvas p-3.5">
                      {showUnclear && group.unclear.map(renderUnclearCard)}
                      {showConfirmed &&
                        group.confirmed.map(renderConfirmedCard)}
                      {showMissing && group.missing.map(renderMissingCard)}
                      {group.confirmed.length === 0 &&
                        group.unclear.length === 0 &&
                        group.missing.length === 0 && (
                          <p className="text-xs text-ink-2">
                            Not mentioned in the client’s message. Check the
                            Questions tab for what to ask.
                          </p>
                        )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )
      ) : (
        /* Detailed View: Flat list of all findings */
        <div className="flex flex-col gap-3">
          {showUnclear && unclearItems.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-ink-2">
                Unclear items ({unclearItems.length})
              </h3>
              {unclearItems.map(renderUnclearCard)}
            </div>
          )}

          {showConfirmed && confirmedItems.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-ink-2">
                Confirmed quotes ({confirmedItems.length})
              </h3>
              {confirmedItems.map(renderConfirmedCard)}
            </div>
          )}

          {showMissing && missingDecisions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-ink-2">
                Missing details ({missingDecisions.length})
              </h3>
              {missingDecisions.map(renderMissingCard)}
            </div>
          )}

          {filter === "All" && smellMatches.length > 0 && (
            <div className="rounded-md border border-line bg-surface p-3.5">
              <h3 className="mb-2 text-xs font-semibold text-ink">
                Unclear phrases flagged in message ({smellMatches.length})
              </h3>
              <ul className="flex flex-col gap-1.5">
                {smellMatches.map((smell, idx) => (
                  <li
                    key={`${smell.category}-${smell.start}-${idx}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 rounded border border-line bg-canvas px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-mono text-ink">
                      “{smell.matchedText}”
                    </span>
                    <span className="text-ink-2">{smell.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
