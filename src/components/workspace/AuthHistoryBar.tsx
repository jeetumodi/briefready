"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  BookmarkPlus,
  Check,
  FolderOpen,
  Loader2,
  LogIn,
  LogOut,
  Trash2,
  X,
} from "lucide-react";
import type {
  EditableBrief,
  PrioritizedQuestion,
  VerifiedAnalysisResult,
} from "@/lib/pipeline/schema";
import {
  deriveBriefTitle,
  type SavedBriefRecord,
} from "@/lib/supabase/briefs-schema";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { UiDeliverableChecklistItem } from "@/lib/workspace-helpers";

interface AuthHistoryBarProps {
  hasAnalysis: boolean;
  activeSavedBriefId: string | null;
  buildSavePayload: () => {
    raw_text: string;
    analysis_json: VerifiedAnalysisResult;
    editable_brief_json: EditableBrief;
    deliverables_json: UiDeliverableChecklistItem[];
    questions_json: PrioritizedQuestion[];
  } | null;
  onSavedBriefIdChange: (id: string | null) => void;
  onLoadSavedBrief: (record: SavedBriefRecord) => void;
}

export function AuthHistoryBar({
  hasAnalysis,
  activeSavedBriefId,
  buildSavePayload,
  onSavedBriefIdChange,
  onLoadSavedBrief,
}: AuthHistoryBarProps) {
  const supabaseEnabled = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [authStatusMsg, setAuthStatusMsg] = useState<string | null>(null);
  const [authErrorMsg, setAuthErrorMsg] = useState<string | null>(null);
  const [isSendingLink, setIsSendingLink] = useState(false);

  const [savedBriefs, setSavedBriefs] = useState<SavedBriefRecord[]>([]);
  const [isLoadingBriefs, setIsLoadingBriefs] = useState(false);
  const [isSavingBrief, setIsSavingBrief] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const fetchSavedBriefs = useCallback(async () => {
    setIsLoadingBriefs(true);
    setHistoryError(null);
    try {
      const response = await fetch("/api/briefs");
      if (!response.ok) {
        if (response.status !== 401) {
          setHistoryError("Unable to load saved briefs.");
        }
        return;
      }
      const data = (await response.json()) as { briefs?: SavedBriefRecord[] };
      setSavedBriefs(data.briefs ?? []);
    } catch {
      setHistoryError("Network error while loading saved briefs.");
    } finally {
      setIsLoadingBriefs(false);
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let mounted = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      setUser(data.user ?? null);
      if (data.user) {
        void fetchSavedBriefs();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void fetchSavedBriefs();
      } else {
        setSavedBriefs([]);
        onSavedBriefIdChange(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchSavedBriefs, onSavedBriefIdChange]);

  if (!supabaseEnabled) {
    return (
      <span className="rounded border border-[#D0D7DE] bg-[#F1F3F5] px-2.5 py-1 font-mono text-[11px] font-medium text-[#4B5563]">
        Guest Mode · Zero DB Writes
      </span>
    );
  }

  async function handleSendMagicLink(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const trimmed = emailInput.trim();
    if (!trimmed) return;

    setIsSendingLink(true);
    setAuthErrorMsg(null);
    setAuthStatusMsg(null);

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setAuthErrorMsg(error.message);
      } else {
        setAuthStatusMsg(
          `Check ${trimmed} for your sign-in link. You can continue working in Guest Mode meanwhile.`,
        );
      }
    } catch {
      setAuthErrorMsg("Could not send magic link. Please try again.");
    } finally {
      setIsSendingLink(false);
    }
  }

  async function handleSignOut() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setShowHistoryDrawer(false);
    onSavedBriefIdChange(null);
  }

  async function handleSaveCurrentBrief() {
    const payload = buildSavePayload();
    if (!payload) return;

    setIsSavingBrief(true);
    setHistoryError(null);

    try {
      const title = deriveBriefTitle(payload.raw_text);
      const isUpdate = Boolean(activeSavedBriefId);
      const url = isUpdate
        ? `/api/briefs/${activeSavedBriefId}`
        : "/api/briefs";
      const method = isUpdate ? "PATCH" : "POST";
      const body = isUpdate
        ? {
            title,
            editable_brief_json: payload.editable_brief_json,
            deliverables_json: payload.deliverables_json,
            questions_json: payload.questions_json,
          }
        : {
            title,
            ...payload,
          };

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        setHistoryError("Could not save brief. Please try again.");
        return;
      }

      const data = (await response.json()) as { brief: SavedBriefRecord };
      onSavedBriefIdChange(data.brief.id);
      await fetchSavedBriefs();
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 1800);
    } catch {
      setHistoryError("Network error while saving brief.");
    } finally {
      setIsSavingBrief(false);
    }
  }

  async function handleDeleteSavedBrief(id: string) {
    try {
      const response = await fetch(`/api/briefs/${id}`, { method: "DELETE" });
      if (!response.ok) {
        setHistoryError("Could not delete brief.");
        return;
      }
      if (activeSavedBriefId === id) {
        onSavedBriefIdChange(null);
      }
      setSavedBriefs((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setHistoryError("Network error while deleting brief.");
    }
  }

  return (
    <div className="relative flex flex-wrap items-center gap-2">
      {!user ? (
        <>
          <span className="rounded border border-[#D0D7DE] bg-[#F1F3F5] px-2.5 py-1 font-mono text-[11px] font-medium text-[#4B5563]">
            Guest Mode
          </span>
          <button
            type="button"
            onClick={() => setShowSignInModal(true)}
            className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            Sign in to Save History
          </button>
        </>
      ) : (
        <>
          <span className="max-w-[180px] truncate rounded border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-1 font-mono text-[11px] font-medium text-[#14532D]">
            {user.email ?? "Signed in"}
          </span>

          {hasAnalysis && (
            <button
              type="button"
              disabled={isSavingBrief}
              onClick={handleSaveCurrentBrief}
              className="inline-flex items-center gap-1.5 rounded bg-[#1D4ED8] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {isSavingBrief ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : justSaved ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {justSaved
                ? "Saved"
                : activeSavedBriefId
                  ? "Update Saved"
                  : "Save Brief"}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowHistoryDrawer((prev) => !prev);
              void fetchSavedBriefs();
            }}
            className="inline-flex items-center gap-1.5 rounded border border-[#D0D7DE] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            History ({savedBriefs.length})
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="inline-flex items-center gap-1 rounded border border-[#D0D7DE] bg-white px-2 py-1 text-xs font-medium text-[#4B5563] hover:bg-[#F1F3F5] hover:text-[#111827]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </>
      )}

      {/* Flat Magic-Link Sign-In Modal */}
      {showSignInModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="signin-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
        >
          <div className="w-full max-w-md rounded-md border border-[#D0D7DE] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2
                id="signin-dialog-title"
                className="text-sm font-semibold text-[#111827]"
              >
                Optional Sign-In for Saved Brief History
              </h2>
              <button
                type="button"
                onClick={() => setShowSignInModal(false)}
                aria-label="Close sign-in dialog"
                className="rounded p-1 text-[#4B5563] hover:bg-[#F1F3F5]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mb-3 text-xs leading-relaxed text-[#4B5563]">
              BriefReady works fully in Guest Mode with zero login. Sign in via
              one-time email link only if you want to save and revisit past
              briefs under private Row-Level Security.
            </p>

            <form onSubmit={handleSendMagicLink} className="flex flex-col gap-3">
              <div>
                <label
                  htmlFor="supabase-signin-email"
                  className="mb-1 block text-xs font-medium text-[#111827]"
                >
                  Work Email
                </label>
                <input
                  id="supabase-signin-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@studio.com"
                  className="w-full rounded border border-[#D0D7DE] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#1D4ED8] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
                />
              </div>

              {authErrorMsg && (
                <p className="rounded border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs text-[#7F1D1D]">
                  {authErrorMsg}
                </p>
              )}

              {authStatusMsg && (
                <p className="rounded border border-[#86EFAC] bg-[#DCFCE7] px-3 py-2 text-xs text-[#14532D]">
                  {authStatusMsg}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSignInModal(false)}
                  className="rounded border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
                >
                  Continue as Guest
                </button>
                <button
                  type="submit"
                  disabled={isSendingLink}
                  className="inline-flex items-center gap-1.5 rounded bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {isSendingLink && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Send Magic Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Flat Saved Briefs History Panel */}
      {showHistoryDrawer && user && (
        <div
          role="dialog"
          aria-label="Saved brief history"
          className="fixed inset-0 z-50 flex items-start justify-end bg-[#111827]/30 p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-md border border-[#D0D7DE] bg-white">
            <div className="flex items-center justify-between border-b border-[#D0D7DE] px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-[#111827]">
                  Saved Brief History
                </h2>
                <p className="font-mono text-[11px] text-[#4B5563]">
                  Protected by Supabase RLS (owner-only)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryDrawer(false)}
                aria-label="Close history panel"
                className="rounded p-1 text-[#4B5563] hover:bg-[#F1F3F5]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {historyError && (
                <p className="mb-3 rounded border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs text-[#7F1D1D]">
                  {historyError}
                </p>
              )}

              {isLoadingBriefs ? (
                <div className="flex items-center gap-2 py-6 text-xs text-[#4B5563]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading saved briefs...
                </div>
              ) : savedBriefs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#4B5563]">
                  No saved briefs yet. Analyze a request and click{" "}
                  <strong>Save Brief</strong>.
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {savedBriefs.map((record) => (
                    <li
                      key={record.id}
                      className={`rounded border p-3 ${
                        record.id === activeSavedBriefId
                          ? "border-[#1D4ED8] bg-[#F8F9FA]"
                          : "border-[#D0D7DE] bg-white"
                      }`}
                    >
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111827]">
                          {record.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedBrief(record.id)}
                          aria-label={`Delete ${record.title}`}
                          className="rounded p-1 text-[#4B5563] hover:bg-[#FEE2E2] hover:text-[#7F1D1D]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[#4B5563]">
                          {new Date(record.updated_at).toLocaleDateString(
                            "en-US",
                            {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onLoadSavedBrief(record);
                            setShowHistoryDrawer(false);
                          }}
                          className="rounded border border-[#D0D7DE] bg-[#F8F9FA] px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5]"
                        >
                          Open Brief
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
