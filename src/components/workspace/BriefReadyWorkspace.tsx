"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  ClipboardList,
  FileCheck2,
  FileText,
  LayoutList,
  MessageSquareQuote,
  ShieldCheck,
} from "lucide-react";
import { UNRESOLVED_FALLBACK } from "@/lib/pipeline/hygiene";
import type { HealthStatus } from "@/lib/pipeline/health";
import { SYNTHETIC_SAMPLES } from "@/lib/pipeline/samples";
import {
  BRIEF_DOMAIN_MAP,
  type AuditStatus,
  type BriefDomainKey,
  type EditableBrief,
  type PrioritizedQuestion,
  type QuestionPriority,
  type VerifiedAnalysisResult,
  type VerifiedConfirmedItem,
  type VerifiedUnclearItem,
} from "@/lib/pipeline/schema";
import type { SmellMatch } from "@/lib/pipeline/smell-scanner";
import { buildSummary } from "@/lib/pipeline/summary";
import {
  computeReadinessSummary,
  extractMissingDecisionsWithIds,
  filterIncludedQuestions,
  formatBriefAsPlainText,
  formatQuestionsForCopy,
  getDefaultExcludedQuestionIds,
  syncBriefAfterAuditChange,
  type SourceHighlightSpan,
  type UiDeliverableChecklistItem,
  type UiMissingDecision,
} from "@/lib/workspace-helpers";
import type { SavedBriefRecord } from "@/lib/supabase/briefs-schema";
import { AuditPanel } from "./AuditPanel";
import { AuthHistoryBar } from "./AuthHistoryBar";
import { BriefEditor } from "./BriefEditor";
import { ModeBanner } from "./ModeBanner";
import { QuestionsPanel } from "./QuestionsPanel";
import { SourcePane } from "./SourcePane";
import { StatusBadge } from "./StatusBadge";
import { SummaryCard } from "./SummaryCard";
import { SummaryPanel } from "./SummaryPanel";
import { ThemeToggle } from "./ThemeToggle";
import { TrustStrip } from "./TrustStrip";

type WorkspaceTab = "summary" | "audit" | "brief" | "questions";
type MobileWorkspaceTab = "source" | WorkspaceTab;

function formatProviderLabel(meta: VerifiedAnalysisResult["meta"]): string {
  switch (meta.provider) {
    case "gemini":
      return `Gemini (${meta.model})`;
    case "groq":
      return `Backup model (${meta.model})`;
    case "offline-fallback":
      return "Offline mode";
  }
}

function formatHealthModeLabel(health: HealthStatus): string {
  switch (health.mode) {
    case "gemini":
      return "Ready: Gemini";
    case "groq":
      return health.providers.gemini.circuit === "open"
        ? `Backup mode (Gemini paused ${health.providers.gemini.cooldown_remaining_seconds}s)`
        : "Backup mode";
    case "offline-fallback":
      return health.providers.gemini.circuit === "open" ||
        health.providers.groq.circuit === "open"
        ? "Offline mode (AI paused)"
        : "Offline mode";
  }
}

export function BriefReadyWorkspace() {
  const [rawInput, setRawInput] = useState("");
  const [isEditingInput, setIsEditingInput] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [analysisMeta, setAnalysisMeta] = useState<
    VerifiedAnalysisResult["meta"] | null
  >(null);
  const [displayText, setDisplayText] = useState<string | null>(null);
  const [smellMatches, setSmellMatches] = useState<SmellMatch[]>([]);
  const [confirmedItems, setConfirmedItems] = useState<VerifiedConfirmedItem[]>(
    [],
  );
  const [unclearItems, setUnclearItems] = useState<VerifiedUnclearItem[]>([]);
  const [missingDecisions, setMissingDecisions] = useState<UiMissingDecision[]>(
    [],
  );
  const [editableBrief, setEditableBrief] = useState<EditableBrief | null>(
    null,
  );
  const [originalBrief, setOriginalBrief] = useState<EditableBrief | null>(
    null,
  );
  const [manuallyEditedDomains, setManuallyEditedDomains] = useState<
    Set<BriefDomainKey>
  >(new Set());
  const [userAddedDomains, setUserAddedDomains] = useState<
    Set<BriefDomainKey>
  >(new Set());
  const [reclassifiedDomains, setReclassifiedDomains] = useState<
    Set<BriefDomainKey>
  >(new Set());
  const [checklist, setChecklist] = useState<UiDeliverableChecklistItem[]>([]);
  const [questions, setQuestions] = useState<PrioritizedQuestion[]>([]);
  const [excludedQuestionIds, setExcludedQuestionIds] = useState<Set<string>>(
    new Set(),
  );

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("summary");
  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>("source");
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(
    null,
  );
  const [auditFocusSeq, setAuditFocusSeq] = useState(0);
  const [reviewHeadingFocusSeq, setReviewHeadingFocusSeq] = useState(0);
  const [reviewRequestedFilter, setReviewRequestedFilter] = useState<{
    filter: "All" | AuditStatus;
    seq: number;
  } | null>(null);
  const [questionsHeadingFocusSeq, setQuestionsHeadingFocusSeq] = useState(0);
  const [questionFocusRequest, setQuestionFocusRequest] = useState<{
    domain: BriefDomainKey;
    seq: number;
  } | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [lastAnalysisResult, setLastAnalysisResult] =
    useState<VerifiedAnalysisResult | null>(null);
  const [activeSavedBriefId, setActiveSavedBriefId] = useState<string | null>(
    null,
  );
  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/health", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: HealthStatus | null) => {
        if (data?.ok) {
          setHealthStatus(data);
        }
      })
      .catch(() => {
        // Ignore offline/abort errors for non-blocking health probe.
      });
    return () => controller.abort();
  }, []);

  const summaryModel = useMemo(() => {
    if (!lastAnalysisResult || !editableBrief) return null;
    const overridden = new Set<BriefDomainKey>([
      ...userAddedDomains,
      ...reclassifiedDomains,
    ]);
    return buildSummary(lastAnalysisResult, {
      brief: editableBrief,
      confirmedItems,
      unclearItems,
      claims: lastAnalysisResult.claims,
      questions,
      excludedQuestionIds,
      userOverriddenDomains: overridden,
    });
  }, [
    lastAnalysisResult,
    editableBrief,
    confirmedItems,
    unclearItems,
    questions,
    excludedQuestionIds,
    userAddedDomains,
    reclassifiedDomains,
  ]);

  const includedQuestionCount = useMemo(() => {
    return filterIncludedQuestions(questions, excludedQuestionIds).length;
  }, [questions, excludedQuestionIds]);

  const highlights: SourceHighlightSpan[] = useMemo(() => {
    const confirmedSpans: SourceHighlightSpan[] = confirmedItems.map((item) => ({
      id: item.id,
      start: item.start,
      end: item.end,
      status: "Confirmed",
      domainLabel: BRIEF_DOMAIN_MAP[item.domain].label,
      summary: item.summary,
    }));

    const unclearSpans: SourceHighlightSpan[] = unclearItems.map((item) => ({
      id: item.id,
      start: item.start,
      end: item.end,
      status: "Unclear",
      domainLabel: BRIEF_DOMAIN_MAP[item.domain].label,
      summary: item.summary,
    }));

    return [...confirmedSpans, ...unclearSpans];
  }, [confirmedItems, unclearItems]);

  async function handleAnalyze(textOverride?: string) {
    const payloadText = textOverride ?? rawInput;
    setIsAnalyzing(true);
    setErrorMessage(null);
    setLiveAnnouncement("Analyzing client request.");

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: payloadText }),
      });

      const data = await response.json();
      if (!response.ok) {
        const message =
          typeof data?.error === "string"
            ? data.error
            : "Unable to analyze this request. Please check your input and try again.";
        setErrorMessage(message);
        setLiveAnnouncement(message);
        return;
      }

      const result = data as VerifiedAnalysisResult;
      const nextReadiness = computeReadinessSummary(
        result.editable_brief,
        result.prioritized_questions,
      );
      setLastAnalysisResult(result);
      setActiveSavedBriefId(null);
      setAnalysisMeta(result.meta);
      setDisplayText(result.display_text);
      setSmellMatches(result.smell_matches);
      setConfirmedItems(result.confirmed_items);
      setUnclearItems(result.unclear_items);
      setMissingDecisions(extractMissingDecisionsWithIds(result));
      setEditableBrief(result.editable_brief);
      setOriginalBrief(result.editable_brief);
      setManuallyEditedDomains(new Set());
      setUserAddedDomains(new Set());
      setReclassifiedDomains(new Set());
      setChecklist(result.deliverables_checklist);
      setQuestions(result.prioritized_questions);
      setExcludedQuestionIds(
        getDefaultExcludedQuestionIds(result.prioritized_questions),
      );
      setActiveHighlightId(
        result.confirmed_items[0]?.id ?? result.unclear_items[0]?.id ?? null,
      );
      setAuditFocusSeq(0);
      setReviewHeadingFocusSeq(0);
      setReviewRequestedFilter(null);
      setQuestionsHeadingFocusSeq(0);
      setQuestionFocusRequest(null);
      setIsEditingInput(false);
      setActiveTab("summary");
      setMobileTab("summary");
      setLiveAnnouncement(
        `Analysis complete. ${result.stats.verified} quotes checked. ${nextReadiness.text}`,
      );
    } catch {
      const message =
        "Network error while contacting /api/analyze. Please verify the server is running and try again.";
      setErrorMessage(message);
      setLiveAnnouncement(message);
    } finally {
      setIsAnalyzing(false);
      void fetch("/api/health")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: HealthStatus | null) => {
          if (data?.ok) {
            setHealthStatus(data);
          }
        })
        .catch(() => {
          // Ignore non-blocking health refresh failures.
        });
    }
  }

  function handleResetWorkspace() {
    setRawInput("");
    setIsEditingInput(true);
    setErrorMessage(null);
    setLastAnalysisResult(null);
    setActiveSavedBriefId(null);
    setAnalysisMeta(null);
    setDisplayText(null);
    setSmellMatches([]);
    setConfirmedItems([]);
    setUnclearItems([]);
    setMissingDecisions([]);
    setEditableBrief(null);
    setOriginalBrief(null);
    setManuallyEditedDomains(new Set());
    setUserAddedDomains(new Set());
    setReclassifiedDomains(new Set());
    setChecklist([]);
    setQuestions([]);
    setExcludedQuestionIds(new Set());
    setActiveHighlightId(null);
    setAuditFocusSeq(0);
    setReviewHeadingFocusSeq(0);
    setReviewRequestedFilter(null);
    setQuestionsHeadingFocusSeq(0);
    setQuestionFocusRequest(null);
    setActiveTab("summary");
    setMobileTab("source");
    setLiveAnnouncement("Workspace cleared.");
  }

  function handleSelectHeaderSample(sampleId: string) {
    const sample = SYNTHETIC_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setRawInput(sample.text);
    setIsEditingInput(true);
    setMobileTab("source");
    void handleAnalyze(sample.text);
  }

  function handleSelectHighlight(
    highlightId: string,
    fromSourcePane = false,
  ) {
    setActiveHighlightId(highlightId);
    setIsEditingInput(false);
    if (fromSourcePane) {
      setActiveTab("audit");
      setMobileTab("audit");
      setAuditFocusSeq((prev) => prev + 1);
    }
  }

  function handleSelectEvidenceByStart(start: number, end: number) {
    const matched =
      confirmedItems.find((i) => i.start === start && i.end === end) ??
      unclearItems.find((i) => i.start === start && i.end === end);
    if (matched) {
      setActiveHighlightId(matched.id);
      setIsEditingInput(false);
      setMobileTab("source");
    }
  }

  function handleReclassify(
    itemId: string,
    fromStatus: AuditStatus,
    toStatus: AuditStatus,
  ) {
    if (fromStatus === toStatus || !editableBrief) return;

    let nextConfirmed = [...confirmedItems];
    let nextUnclear = [...unclearItems];
    let nextMissing = [...missingDecisions];
    let nextHighlightId = activeHighlightId;
    const nextUserAddedDomains = new Set(userAddedDomains);
    let touchedDomain: BriefDomainKey | null = null;

    if (fromStatus === "Confirmed") {
      const target = nextConfirmed.find((i) => i.id === itemId);
      if (!target) return;
      touchedDomain = target.domain;
      nextConfirmed = nextConfirmed.filter((i) => i.id !== itemId);

      if (toStatus === "Unclear") {
        nextUnclear.push({
          id: target.id,
          ...(target.decision_id ? { decision_id: target.decision_id } : {}),
          source_quote: target.source_quote,
          ...(target.source_id ? { source_id: target.source_id } : {}),
          domain: target.domain,
          summary: target.summary,
          ambiguity_reason: "Marked unclear during brief review.",
          start: target.start,
          end: target.end,
          verification_method: target.verification_method,
          similarity: target.similarity,
          needs_human_check: target.needs_human_check,
        });
      } else {
        nextMissing.unshift({
          id: `missing-reclass-${Date.now()}`,
          domain: target.domain,
          topic: target.summary,
          impact: "Moved to Missing by reviewer; domain reset unless other quotes confirm it.",
          verifiedSpan: {
            source_quote: target.source_quote,
            domain: target.domain,
            summary: target.summary,
            deliverable_candidate: target.deliverable_candidate,
            start: target.start,
            end: target.end,
            verification_method: target.verification_method,
            similarity: target.similarity,
            needs_human_check: target.needs_human_check,
          },
        });
        if (nextHighlightId === itemId) nextHighlightId = null;
      }
    } else if (fromStatus === "Unclear") {
      const target = nextUnclear.find((i) => i.id === itemId);
      if (!target) return;
      touchedDomain = target.domain;
      nextUnclear = nextUnclear.filter((i) => i.id !== itemId);

      if (toStatus === "Confirmed") {
        nextUserAddedDomains.add(target.domain);
        nextConfirmed.push({
          id: target.id,
          source_quote: target.source_quote,
          domain: target.domain,
          summary: target.summary,
          deliverable_candidate:
            target.domain === "deliverables" ? target.source_quote : null,
          start: target.start,
          end: target.end,
          verification_method: target.verification_method,
          similarity: target.similarity,
          needs_human_check: target.needs_human_check,
        });
      } else {
        nextMissing.unshift({
          id: `missing-reclass-${Date.now()}`,
          domain: target.domain,
          topic: target.summary,
          impact: target.ambiguity_reason,
          verifiedSpan: {
            source_quote: target.source_quote,
            domain: target.domain,
            summary: target.summary,
            ambiguity_reason: target.ambiguity_reason,
            start: target.start,
            end: target.end,
            verification_method: target.verification_method,
            similarity: target.similarity,
            needs_human_check: target.needs_human_check,
          },
        });
        if (nextHighlightId === itemId) nextHighlightId = null;
      }
    } else if (fromStatus === "Missing") {
      const target = nextMissing.find((i) => i.id === itemId);
      if (!target?.verifiedSpan) return;
      touchedDomain = target.domain;
      const span = target.verifiedSpan;
      nextMissing = nextMissing.filter((i) => i.id !== itemId);
      const restoredId = `restored-${Date.now()}`;

      if (toStatus === "Confirmed") {
        nextUserAddedDomains.add(span.domain);
        nextConfirmed.push({
          id: restoredId,
          source_quote: span.source_quote,
          domain: span.domain,
          summary: span.summary,
          deliverable_candidate:
            span.deliverable_candidate ??
            (span.domain === "deliverables" ? span.source_quote : null),
          start: span.start,
          end: span.end,
          verification_method: span.verification_method,
          similarity: span.similarity,
          needs_human_check: span.needs_human_check,
        });
      } else {
        nextUnclear.push({
          id: restoredId,
          source_quote: span.source_quote,
          domain: span.domain,
          summary: span.summary,
          ambiguity_reason:
            span.ambiguity_reason ?? "Restored as unclear for client check.",
          start: span.start,
          end: span.end,
          verification_method: span.verification_method,
          similarity: span.similarity,
          needs_human_check: span.needs_human_check,
        });
      }
      nextHighlightId = restoredId;
    }

    const synced = syncBriefAfterAuditChange({
      previousBrief: editableBrief,
      manuallyEditedDomains,
      userAddedDomains: nextUserAddedDomains,
      confirmedItems: nextConfirmed,
      unclearItems: nextUnclear,
    });

    const manualChecklistRows = checklist.filter((item) => item.manual);

    setConfirmedItems(nextConfirmed);
    setUnclearItems(nextUnclear);
    setMissingDecisions(nextMissing);
    setUserAddedDomains(nextUserAddedDomains);
    if (touchedDomain) {
      setReclassifiedDomains((prev) => {
        const next = new Set(prev);
        next.add(touchedDomain);
        return next;
      });
    }
    setEditableBrief(synced.editable_brief);
    setChecklist([...synced.deliverables_checklist, ...manualChecklistRows]);
    setActiveHighlightId(nextHighlightId);
  }

  function handleChangeDomainValue(domain: BriefDomainKey, value: string) {
    if (!editableBrief) return;
    setManuallyEditedDomains((prev) => {
      const next = new Set(prev);
      next.add(domain);
      return next;
    });
    setEditableBrief({
      ...editableBrief,
      [domain]: {
        ...editableBrief[domain],
        value,
      },
    });
  }

  function handlePromoteDomainToUserAdded(domain: BriefDomainKey) {
    if (!editableBrief) return;
    const current = editableBrief[domain];
    const seedValue =
      current.value !== UNRESOLVED_FALLBACK
        ? current.value
        : current.evidence_quotes.length > 0
          ? current.evidence_quotes.map((q) => q.quote).join("\n")
          : "Confirmed by reviewer";

    setManuallyEditedDomains((prev) => {
      const next = new Set(prev);
      next.add(domain);
      return next;
    });
    setUserAddedDomains((prev) => {
      const next = new Set(prev);
      next.add(domain);
      return next;
    });
    setEditableBrief({
      ...editableBrief,
      [domain]: {
        ...current,
        status: "Confirmed",
        user_added: true,
        original_value: current.original_value ?? current.value,
        value: seedValue,
      },
    });
  }

  function handleRestoreOriginalDomain(domain: BriefDomainKey) {
    if (!editableBrief) return;
    const restoredEntry = originalBrief?.[domain];
    setManuallyEditedDomains((prev) => {
      const next = new Set(prev);
      next.delete(domain);
      return next;
    });
    setUserAddedDomains((prev) => {
      const next = new Set(prev);
      next.delete(domain);
      return next;
    });

    if (restoredEntry) {
      setEditableBrief({
        ...editableBrief,
        [domain]: restoredEntry,
      });
      return;
    }

    const current = editableBrief[domain];
    setEditableBrief({
      ...editableBrief,
      [domain]: {
        ...current,
        status:
          current.user_added && current.original_value === UNRESOLVED_FALLBACK
            ? current.evidence_quotes.length > 0
              ? "Unclear"
              : "Missing"
            : current.status,
        user_added: false,
        value: current.original_value ?? UNRESOLVED_FALLBACK,
      },
    });
  }

  function handleToggleDeliverable(id: string) {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item,
      ),
    );
  }

  function handleEditDeliverableTitle(id: string, title: string) {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title } : item)),
    );
  }

  function handleAddDeliverable(title: string) {
    setChecklist((prev) => [
      ...prev,
      {
        id: `manual-deliv-${Date.now()}`,
        title,
        done: false,
        source_quote: "Added during review",
        start: 0,
        end: 1,
        needs_human_check: false,
        manual: true,
      },
    ]);
  }

  function handleDeleteDeliverable(id: string) {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  }

  function handleUpdateQuestion(
    id: string,
    patch: Partial<Pick<PrioritizedQuestion, "question" | "priority" | "domain">>,
  ) {
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    );
  }

  function handleAddQuestion(input: {
    question: string;
    priority: QuestionPriority;
    domain: BriefDomainKey;
  }) {
    setQuestions((prev) => [
      ...prev,
      {
        id: `custom-q-${Date.now()}`,
        priority: input.priority,
        domain: input.domain,
        question: input.question,
        rationale: "Added by reviewer prior to client follow-up.",
      },
    ]);
  }

  function handleDeleteQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    setExcludedQuestionIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function handleToggleIncludeQuestion(id: string) {
    setExcludedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleSeeReviewFromSummary(filter: "All" | AuditStatus = "All") {
    setActiveTab("audit");
    setMobileTab("audit");
    const nextSeq = Math.max(reviewHeadingFocusSeq, reviewRequestedFilter?.seq ?? 0) + 1;
    setReviewRequestedFilter({ filter, seq: nextSeq });
    setReviewHeadingFocusSeq((prev) => prev + 1);
  }

  function handleGoToQuestionsFromSummary() {
    setActiveTab("questions");
    setMobileTab("questions");
    setQuestionsHeadingFocusSeq((prev) => prev + 1);
  }

  function handleAskAboutDomain(domain: BriefDomainKey) {
    setActiveTab("questions");
    setMobileTab("questions");
    setQuestionFocusRequest((prev) => ({
      domain,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }

  async function handleCopySummaryQuestions(): Promise<boolean> {
    const sorted = [
      ...questions.filter((q) => q.priority === "P1"),
      ...questions.filter((q) => q.priority === "P2"),
    ];
    const included = filterIncludedQuestions(sorted, excludedQuestionIds);
    if (included.length === 0) return false;
    try {
      await navigator.clipboard.writeText(
        formatQuestionsForCopy(included, "email"),
      );
      return true;
    } catch {
      return false;
    }
  }

  async function handleCopySummaryText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async function handleCopySummaryBrief(): Promise<boolean> {
    if (!editableBrief) return false;
    try {
      await navigator.clipboard.writeText(
        formatBriefAsPlainText(editableBrief, checklist, questions),
      );
      return true;
    } catch {
      return false;
    }
  }

  function handleLoadSavedBrief(record: SavedBriefRecord) {
    const analysis = record.analysis_json;
    setRawInput(record.raw_text);
    setLastAnalysisResult(analysis);
    setActiveSavedBriefId(record.id);
    setAnalysisMeta(analysis.meta);
    setDisplayText(analysis.display_text);
    setSmellMatches(analysis.smell_matches);
    setConfirmedItems(analysis.confirmed_items);
    setUnclearItems(analysis.unclear_items);
    setMissingDecisions(extractMissingDecisionsWithIds(analysis));
    setEditableBrief(record.editable_brief_json);
    setOriginalBrief(analysis.editable_brief);
    setManuallyEditedDomains(new Set());
    setUserAddedDomains(new Set());
    setReclassifiedDomains(new Set());
    setChecklist(record.deliverables_json);
    setQuestions(record.questions_json);
    setExcludedQuestionIds(
      getDefaultExcludedQuestionIds(record.questions_json),
    );
    setActiveHighlightId(
      analysis.confirmed_items[0]?.id ?? analysis.unclear_items[0]?.id ?? null,
    );
    setAuditFocusSeq(0);
    setReviewHeadingFocusSeq(0);
    setReviewRequestedFilter(null);
    setQuestionsHeadingFocusSeq(0);
    setQuestionFocusRequest(null);
    setIsEditingInput(false);
    setActiveTab("summary");
    setMobileTab("summary");
    setErrorMessage(null);
    setLiveAnnouncement("Loaded saved project brief.");
  }

  function buildSavePayload() {
    if (!lastAnalysisResult || !editableBrief || !displayText) return null;
    return {
      raw_text: displayText,
      analysis_json: lastAnalysisResult,
      editable_brief_json: editableBrief,
      deliverables_json: checklist,
      questions_json: questions,
    };
  }

  const hasResults = editableBrief !== null;
  const trustStats = lastAnalysisResult?.stats ?? {
    verified: confirmedItems.length + unclearItems.length,
    discarded: analysisMeta?.downgraded_count ?? 0,
    exact: confirmedItems.length + unclearItems.length,
    normalized: 0,
    fuzzy: 0,
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:border focus:border-ink focus:bg-surface focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-ink"
      >
        Skip to main content
      </a>

      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Top Editorial Header */}
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-primary text-on-primary">
              <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-ink">
                  BriefReady
                </h1>
                <span className="rounded border border-line bg-subtle px-1.5 py-0.5 text-xs font-medium text-ink-2">
                  Project brief review
                </span>
              </div>
              <p className="text-xs text-ink-2">
                Clear project briefs grounded in the client&apos;s message
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Load sample request"
              value=""
              disabled={isAnalyzing}
              onChange={(event) => {
                if (event.target.value) {
                  handleSelectHeaderSample(event.target.value);
                }
              }}
              className="min-h-[32px] rounded border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-ink disabled:bg-subtle disabled:text-ink-2"
            >
              <option value="" disabled>
                Samples ▾
              </option>
              {SYNTHETIC_SAMPLES.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.label}
                </option>
              ))}
            </select>

            <ThemeToggle />

            {analysisMeta ? (
              <>
                <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-line bg-canvas px-2.5 py-1 text-xs text-ink">
                  <ShieldCheck
                    className="h-3.5 w-3.5 text-ok-line"
                    aria-hidden="true"
                  />
                  {formatProviderLabel(analysisMeta)} · {analysisMeta.latency_ms}ms
                </span>
                {analysisMeta.downgraded_count > 0 && (
                  <span className="inline-flex min-h-[32px] items-center rounded border border-miss-border bg-miss-bg px-2.5 py-1 text-xs font-medium text-miss-text">
                    {analysisMeta.downgraded_count} AI suggestion
                    {analysisMeta.downgraded_count === 1 ? "" : "s"} removed
                  </span>
                )}
              </>
            ) : (
              healthStatus && (
                <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-line bg-canvas px-2.5 py-1 text-xs text-ink">
                  <ShieldCheck
                    className="h-3.5 w-3.5 text-ok-line"
                    aria-hidden="true"
                  />
                  {formatHealthModeLabel(healthStatus)}
                </span>
              )
            )}
            <AuthHistoryBar
              hasAnalysis={hasResults}
              activeSavedBriefId={activeSavedBriefId}
              buildSavePayload={buildSavePayload}
              onSavedBriefIdChange={setActiveSavedBriefId}
              onLoadSavedBrief={handleLoadSavedBrief}
            />
          </div>
        </div>
      </header>

      {hasResults && <TrustStrip stats={trustStats} />}

      {/* Main Split-Pane Workspace */}
      <main
        id="main-workspace"
        className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12"
      >
        {/* Mobile (< 1024px) Single-Pane 5-Tab Bar */}
        <nav
          aria-label="Mobile workspace sections"
          className="col-span-1 flex flex-wrap items-center gap-1 rounded-md border border-line bg-surface p-1.5 lg:hidden"
        >
          <button
            type="button"
            onClick={() => setMobileTab("source")}
            className={`inline-flex min-h-[32px] min-w-fit flex-1 items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold ${
              mobileTab === "source"
                ? "bg-primary text-on-primary"
                : "text-ink-2 hover:bg-subtle hover:text-ink"
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Source</span>
          </button>

          <button
            type="button"
            disabled={!hasResults}
            onClick={() => {
              setMobileTab("summary");
              setActiveTab("summary");
            }}
            className={`inline-flex min-h-[32px] min-w-fit flex-1 items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
              mobileTab === "summary"
                ? "bg-primary text-on-primary"
                : "text-ink-2 hover:bg-subtle hover:text-ink"
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Summary</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileTab("audit");
              setActiveTab("audit");
            }}
            className={`inline-flex min-h-[32px] min-w-fit flex-1 items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold ${
              mobileTab === "audit"
                ? "bg-primary text-on-primary"
                : "text-ink-2 hover:bg-subtle hover:text-ink"
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Review</span>
          </button>

          <button
            type="button"
            disabled={!hasResults}
            onClick={() => {
              setMobileTab("brief");
              setActiveTab("brief");
            }}
            className={`inline-flex min-h-[32px] min-w-fit flex-1 items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
              mobileTab === "brief"
                ? "bg-primary text-on-primary"
                : "text-ink-2 hover:bg-subtle hover:text-ink"
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Brief</span>
          </button>

          <button
            type="button"
            disabled={!hasResults}
            onClick={() => {
              setMobileTab("questions");
              setActiveTab("questions");
            }}
            className={`inline-flex min-h-[32px] min-w-fit flex-1 items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
              mobileTab === "questions"
                ? "bg-primary text-on-primary"
                : "text-ink-2 hover:bg-subtle hover:text-ink"
            }`}
          >
            <MessageSquareQuote className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Questions</span>
            {hasResults && summaryModel && (
              <span
                className={`rounded px-1.5 py-0.5 text-xs ${
                  mobileTab === "questions"
                    ? "bg-primary-hover text-on-primary"
                    : "bg-subtle text-ink"
                }`}
              >
                {summaryModel.openP1}
              </span>
            )}
          </button>
        </nav>

        {/* Left Pane: Persistent Original Request */}
        <div
          className={`${
            mobileTab === "source" ? "block" : "hidden"
          } lg:sticky lg:top-5 lg:col-span-5 lg:block lg:self-start`}
        >
          <SourcePane
            rawInput={rawInput}
            onChangeInput={setRawInput}
            onAnalyze={handleAnalyze}
            onResetWorkspace={handleResetWorkspace}
            isAnalyzing={isAnalyzing}
            errorMessage={errorMessage}
            displayText={displayText}
            highlights={highlights}
            activeHighlightId={activeHighlightId}
            onSelectHighlight={(id) => handleSelectHighlight(id, true)}
            isEditingInput={isEditingInput}
            onToggleEditInput={setIsEditingInput}
            smellCount={smellMatches.length}
            strippedTagCount={analysisMeta?.stripped_unicode_tags ?? 0}
          />
        </div>

        {/* Right Pane: Review | Brief | Questions */}
        <div
          className={`${
            mobileTab === "source" ? "hidden" : "flex"
          } flex-col gap-4 lg:col-span-7 lg:flex`}
        >
          {!hasResults ? (
            <section
              aria-label="Project brief check overview"
              className="rounded-md border border-line bg-surface p-6"
            >
              <h2 className="text-base font-semibold text-ink">
                Turn a messy client message into a clear brief
              </h2>
              <p className="mt-1 text-sm text-ink-2">
                Paste a client email, message, or note on the left — or pick a
                quick sample — to see what is clear, what is unclear, and what
                to ask next.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded border border-line bg-canvas p-3.5">
                  <StatusBadge status="Confirmed" compact />
                  <p className="mt-2 text-xs leading-relaxed text-ink-2">
                    The client clearly said this. Checked word-for-word against
                    their message.
                  </p>
                </div>
                <div className="rounded border border-line bg-canvas p-3.5">
                  <StatusBadge status="Unclear" compact />
                  <p className="mt-2 text-xs leading-relaxed text-ink-2">
                    Could be read more than one way (such as{" "}
                    <span className="font-mono">“modern”</span>,{" "}
                    <span className="font-mono">“quickly”</span>,{" "}
                    <span className="font-mono">“if possible”</span>).
                  </p>
                </div>
                <div className="rounded border border-line bg-canvas p-3.5">
                  <StatusBadge status="Missing" compact />
                  <p className="mt-2 text-xs leading-relaxed text-ink-2">
                    Not mentioned by the client. Kept as{" "}
                    <span className="font-semibold text-ink">
                      {UNRESOLVED_FALLBACK}
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="mt-5 rounded border border-line bg-subtle p-3.5 text-xs text-ink-2">
                <strong className="font-semibold text-ink">
                  No guessing:
                </strong>{" "}
                Nothing becomes Confirmed unless an exact quote matches the
                client&apos;s message. Unanswered questions stay highlighted so
                you can ask before giving a quote.
              </div>
            </section>
          ) : (
            <>
              {summaryModel && editableBrief && (
                <SummaryCard
                  model={summaryModel}
                  hasIncludedQuestions={includedQuestionCount > 0}
                  onCopyQuestions={handleCopySummaryQuestions}
                />
              )}

              {/* Workspace Tab Bar (Desktop >= 1024px) */}
              <nav
                aria-label="Workspace output views"
                className="hidden flex-wrap items-center gap-1 rounded-md border border-line bg-surface p-1.5 lg:flex"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("summary");
                    setMobileTab("summary");
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-2 rounded px-3 py-1.5 text-xs font-semibold ${
                    activeTab === "summary"
                      ? "bg-primary text-on-primary"
                      : "text-ink-2 hover:bg-subtle hover:text-ink"
                  }`}
                >
                  <LayoutList className="h-4 w-4" aria-hidden="true" />
                  <span>Summary</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("audit");
                    setMobileTab("audit");
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-2 rounded px-3 py-1.5 text-xs font-semibold ${
                    activeTab === "audit"
                      ? "bg-primary text-on-primary"
                      : "text-ink-2 hover:bg-subtle hover:text-ink"
                  }`}
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  <span>Review</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("brief");
                    setMobileTab("brief");
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-2 rounded px-3 py-1.5 text-xs font-semibold ${
                    activeTab === "brief"
                      ? "bg-primary text-on-primary"
                      : "text-ink-2 hover:bg-subtle hover:text-ink"
                  }`}
                >
                  <CheckSquare className="h-4 w-4" aria-hidden="true" />
                  <span>Brief</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("questions");
                    setMobileTab("questions");
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-2 rounded px-3 py-1.5 text-xs font-semibold ${
                    activeTab === "questions"
                      ? "bg-primary text-on-primary"
                      : "text-ink-2 hover:bg-subtle hover:text-ink"
                  }`}
                >
                  <MessageSquareQuote className="h-4 w-4" aria-hidden="true" />
                  <span>Questions</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs ${
                      activeTab === "questions"
                        ? "bg-primary-hover text-on-primary"
                        : "bg-subtle text-ink"
                    }`}
                  >
                    {summaryModel?.openP1 ?? 0}
                  </span>
                </button>
              </nav>

              {analysisMeta && <ModeBanner meta={analysisMeta} />}

              {analysisMeta && analysisMeta.warnings.length > 0 && (
                <div className="rounded-md border border-warn-border bg-warn-bg px-3.5 py-2 text-xs text-warn-text">
                  {analysisMeta.warnings.map((warning, idx) => (
                    <p key={idx}>{warning}</p>
                  ))}
                </div>
              )}

              {activeTab === "summary" && summaryModel && (
                <SummaryPanel
                  model={summaryModel}
                  hasIncludedQuestions={includedQuestionCount > 0}
                  onSeeReview={handleSeeReviewFromSummary}
                  onGoToQuestions={handleGoToQuestionsFromSummary}
                  onCopyQuestions={handleCopySummaryQuestions}
                  onCopySummary={handleCopySummaryText}
                  onCopyBrief={handleCopySummaryBrief}
                />
              )}

              {activeTab === "audit" && (
                <AuditPanel
                  confirmedItems={confirmedItems}
                  unclearItems={unclearItems}
                  missingDecisions={missingDecisions}
                  smellMatches={smellMatches}
                  editableBrief={editableBrief ?? undefined}
                  activeHighlightId={activeHighlightId}
                  focusRequestSeq={auditFocusSeq}
                  requestedFilter={reviewRequestedFilter}
                  focusHeadingSeq={reviewHeadingFocusSeq}
                  onSelectHighlight={(id) => handleSelectHighlight(id, false)}
                  onReclassify={handleReclassify}
                />
              )}

              {activeTab === "brief" && editableBrief && (
                <BriefEditor
                  editableBrief={editableBrief}
                  checklist={checklist}
                  questions={questions}
                  onChangeDomainValue={handleChangeDomainValue}
                  onRestoreOriginalDomain={handleRestoreOriginalDomain}
                  onPromoteDomainToUserAdded={handlePromoteDomainToUserAdded}
                  onToggleDeliverable={handleToggleDeliverable}
                  onEditDeliverableTitle={handleEditDeliverableTitle}
                  onAddDeliverable={handleAddDeliverable}
                  onDeleteDeliverable={handleDeleteDeliverable}
                  onSelectEvidenceByStart={handleSelectEvidenceByStart}
                  onAskAboutDomain={handleAskAboutDomain}
                />
              )}

              {activeTab === "questions" && (
                <QuestionsPanel
                  questions={questions}
                  excludedQuestionIds={excludedQuestionIds}
                  focusDomainRequest={questionFocusRequest}
                  focusHeadingSeq={questionsHeadingFocusSeq}
                  onToggleIncludeQuestion={handleToggleIncludeQuestion}
                  onUpdateQuestion={handleUpdateQuestion}
                  onAddQuestion={handleAddQuestion}
                  onDeleteQuestion={handleDeleteQuestion}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
