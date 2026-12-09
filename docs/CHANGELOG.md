# Changelog

All notable changes to BriefReady are documented here for Round 2 and Round 3 judging verification.

## [Unreleased]
### Fixed — 2026-12-09 (Env Model & Key Quote Normalization)
- Added `normalizeEnvValue`, `resolveModelName`, `DEFAULT_GEMINI_MODEL`, and `DEFAULT_GROQ_MODEL` in `src/lib/pipeline/llm-client.ts` (reused in `src/lib/pipeline/questions.ts`, with matching key normalization in `src/lib/pipeline/health.ts`) so accidental wrapping quotes, whitespace, or blank `GEMINI_MODEL` / `GROQ_MODEL` env values normalize cleanly instead of producing `400 unexpected model name format` or `404 model_not_found`.
- Marked `"unexpected model name format"` as non-retryable in `isNonRetryableError` (`llm-client.ts`) and added Test 38 in `tests/verifier.test.ts` (`40/40` passing).

### Changed — 2026-12-08 (Simple-First UX Simplification §2, §4 & §7 — Zero Pipeline Changes)
- Updated `src/lib/workspace-helpers.ts` with plain-language §2/§4 helpers (`BRIEF_HEADER_DISCLAIMER`, `FRIENDLY_QUESTIONS_INTRO`, `computeSummaryCardData`, updated `computeReadinessSummary`, `formatTrustStripSummary`, `getModeBannerInfo`, `formatQuestionsForCopy`, and `getDefaultExcludedQuestionIds` keeping `Ask first` checked and `Ask later` unchecked by default).
- Added `src/components/workspace/SummaryCard.tsx` showing the readiness verdict (`Ready to start` / `Almost ready` / `Not ready yet — ask these first`), 8-area status counts (`Confirmed`, `Unclear`, `Missing`), unmentioned scope risks (`Hosting`, `Revisions`, `Text/copy`, `Post-launch updates`), and `Copy questions for client` + `Copy brief` actions.
- Refactored `src/components/workspace/AuditPanel.tsx` into the simple-first `Review` view: dismissible `sessionStorage`-remembered first-time help banner, default 8-area accordion sorted attention-first with `Client said: “...”` / `Not mentioned` previews, `Simple | Detailed` view toggle, filter chips with one-line status explanations, and `Change status` controls with click-to-highlight in `SourcePane`.
- Updated `src/components/workspace/BriefEditor.tsx` with plain-language headings and `"Ask about this"` buttons on every `To be confirmed` line (including empty deliverables checklist) jumping directly to the corresponding domain in `Questions`.
- Refactored `src/components/workspace/QuestionsPanel.tsx` to group pre-checked `Ask first` items above a collapsed-by-default/unchecked `Ask later` section, using compact question cards with collapsed `"Why?"` disclosures and `"…"` overflow menus (`Move to Ask later`/`Move to Ask first`, `Remove`), `Email | Chat | MD` segmented picker, mobile-sticky `Copy message` button, collapsible `Preview of message`, and friendly intro text.
- Updated `StatusBadge.tsx`, `TrustStrip.tsx`, `SourcePane.tsx`, `AuthHistoryBar.tsx`, `src/app/layout.tsx`, and `BriefReadyWorkspace.tsx` to remove technical acronyms (`P1`, `P2`, `RLS`, `LLM`, `ISO`) and jargon from UI copy, display `Verdict:` + `Review | Brief | Questions (N)` tabs (Ask-first count only on `Questions`), and keep `font-mono` strictly on client quotes.
- Updated Tests 6, 22, 24 and added Test 37 in `tests/verifier.test.ts` (`39/39` passing; `src/lib/pipeline/*` untouched).

### Added — 2026-12-08 (Light / Dark / System Theme System §5 & Groq Speed Optimization)
- Added `src/lib/theme.ts` (`THEME_STORAGE_KEY = "briefready-theme"`, `THEME_INIT_SCRIPT`, `parseThemePreference`, `resolveTheme`, `readStoredTheme`, `writeStoredTheme`, `applyThemePreference`) and updated `src/app/layout.tsx` with `suppressHydrationWarning` on `<html>` plus the flash-free inline `<head>` script.
- Updated `src/app/globals.css` with `:root` (Light) and `html.dark` (Dark) CSS variables mapped cleanly via `@theme inline` (`canvas`, `surface`, `subtle`, `line`, `line-strong`, `ink`, `ink-2`, `primary`, `primary-hover`, `on-primary`, `link`, `focus`, `ok-*`, `warn-*`, `miss-*`, `info-*`, `scrim`) plus `color-scheme` support.
- Added `src/components/workspace/ThemeToggle.tsx` (`role="group" aria-label="Theme"`, keyboard-operable `Light | Dark | System` buttons with `aria-pressed`, `localStorage` persistence wrapped in `try/catch`, and live `matchMedia("(prefers-color-scheme: dark)")` tracking) in the workspace header.
- Replaced all hard-coded hex colors across `src/app/layout.tsx` and all `src/components/workspace/*.tsx` files (highlights, badges, inputs, textareas, selects, banners, toasts, modals, and drawers) with semantic CSS-variable tokens, preserving flat styling and dual-coding (`CheckCircle2`/`AlertTriangle`/`CircleDashed` icons + text + solid vs dashed underline).
- Adjusted dark `--primary-hover` (`#1D4ED8`), `--link` (`#60A5FA`), and dark status container borders (`#15803D`, `#B45309`, `#DC2626`, `#2563EB`) so all text (`>= 4.5:1`) and border/underline/focus (`>= 3.0:1`) pairs meet WCAG 2.2 AA in both themes (`docs/a11y-audit.md`).
- Updated `src/lib/pipeline/llm-client.ts` and `src/lib/pipeline/questions.ts` to set `max_completion_tokens: 4096`/`2048` and `reasoning_effort: "low"` for Groq `openai/gpt-oss-*` models, reducing latency across synthetic samples while keeping `0` discarded quotes.
- Extended Test 26 (asserting zero hard-coded hex in `.tsx`) and added Tests 35–36 in `tests/verifier.test.ts` verifying theme resolution, FOUC `<head>` script, and automated WCAG AA contrast ratios across both CSS themes (`38/38` passing).

### Changed — 2026-12-08 (UX Simplification §1–§3 Question Logic & Deferred Smells — No UI Changes)
- Updated `src/lib/pipeline/smell-scanner.ts` and `src/lib/pipeline/schema.ts` to add `deferred` (TBD, TBC, "to be decided", "not sure yet", "figure out later", "you decide", "up to you", "whatever works", "surprise me") and `relative_date` (ASAP, "next week", "next Friday", "end of month", etc.) smell categories plus §3 open vs builder-delegated reasons (`smellCategoryToTag`, `isDelegatedDeferredTerm`).
- Updated `src/lib/pipeline/span-verifier.ts` and `src/lib/pipeline/llm-client.ts` to deterministically downgrade claims overlapping `deferred`, `relative_date`, or ISO 29148 smell spans to `Unclear` with canonical `smellTags` and §3 ambiguity reasons (raised `VerifiedAnalysisResultSchema.prioritized_questions` max to `13`).
- Updated `src/lib/pipeline/questions.ts`:
  - Implemented `conflict > decision-specific > smell > generic` template priority so `D2 + "pages TBD"` asks the page-count question and `L1 + "ASAP"` asks the date question cleanly.
  - Split `content` questions (`C1` copy in Ask first, `C2` photos/logo and `C3` languages in Ask later) and added `BUNDLED_SCOPE_RISK_QUESTION` ("Before we start", shown once in Ask first only when `T2`/`R3`/`R4` is unsettled).
  - Enforced `Ask first <= 5 (+ bundled)`, `Ask later <= 7`, `<= 25 words` per regular question (`countWords`, `fitQuotedQuestion`, `fitConflictQuestion`), typographic `“ ”` quotes, and exported `getReadinessVerdict` (`"Ready to start"`, `"Almost ready"`, `"Not ready yet — ask these first"`).
- Updated `Tests 19–20` and added `Tests 31–34` in `tests/verifier.test.ts` verifying all 7 §3 example rows, `deferred` detection and reasons, template priority precedence, content splitting, bundled scope-risk behavior, word/count limits, typographic quotes, and `getReadinessVerdict` (`36/36` passing).

### Added — 2026-12-08 (T6: Reliability, Hashed Upstash/Fallback Rate Limiting, Circuit Breaker & `/api/health`)
- Updated `src/lib/pipeline/rate-limit.ts` (`hashClientIp` using SHA-256 before storage or Redis calls, `UpstashRedisRateLimiter` sliding-window REST implementation for `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` with fail-open fallback to `InMemoryRateLimiter`, and `createRateLimiter` with a one-time startup warning when Upstash env vars are absent) and documented optional env vars in `.env.example`.
- Added `src/lib/pipeline/circuit-breaker.ts` (`ProviderCircuitBreaker` tracking per-provider failures and skipping Gemini or Groq for 60s after 3 consecutive failures, transitioning through `half_open` on recovery) and updated `src/lib/pipeline/llm-client.ts` (plus `questions.ts` and `.env.example`) with circuit-breaker gating, 1 retry with exponential backoff (skipping non-retryable 401/403/404 model errors), and active default models `gemini-3.5-flash-lite` and `openai/gpt-oss-120b`.
- Added `src/lib/pipeline/health.ts` and `src/app/api/health/route.ts` (`GET /api/health` returning `{ ok, providers: { gemini, groq }, mode, rate_limit }` with no secrets, marked request-dynamic for Next.js 16 Cache Components via `connection()`).
- Updated `src/app/api/analyze/route.ts` to use `createRateLimiter()` and log operational metadata only (zero raw text or raw IP logging), and updated `src/components/workspace/BriefReadyWorkspace.tsx` to surface `/api/health` mode status before and after analysis.
- Added T6 tests (`Tests 27–30`) to `tests/verifier.test.ts` covering IP hashing, missing-Upstash fallback warning, Upstash REST mocking + fail-open recovery, circuit-breaker open/half-open/closed lifecycle + backoff retry, and zero-secret `/api/health` snapshots (`32/32` passing).

### Added — 2026-12-08 (T5: Flat Editorial UI v2, Trust Strip, Mode Banner & Responsive Accessibility)
- Added `src/components/workspace/TrustStrip.tsx` (`verified of total` quotes, `discarded`, `X/8 domains confirmed`, `Y P1 questions open`, removed-suggestion notice when `discarded > 0`, and toggleable `"What does verified mean?"` explanation) and `src/components/workspace/ModeBanner.tsx` (flat `#EFF6FF` banner for `offline-fallback` or `groq` failover mode).
- Updated `src/app/globals.css` with Design System v2 CSS tokens, global `2px solid #111827` (`2px` offset) `:focus-visible` outlines, and `@media (prefers-reduced-motion: reduce)` handling, with zero gradients, zero shadows, and zero `backdrop-blur`.
- Updated `src/lib/workspace-helpers.ts` (`buildHighlightAriaLabel`, `formatTrustStripSummary`, `getModeBannerInfo`, `filterIncludedQuestions`) and UI components (`SourcePane.tsx`, `AuditPanel.tsx`, `QuestionsPanel.tsx`, `BriefEditor.tsx`, `AuthHistoryBar.tsx`, `BriefReadyWorkspace.tsx`) with focusable `<button>` evidence highlights, session-remembered Privacy Notice, `"Analyzing…"`/`aria-busy` state, click-to-focus audit cards, per-question `"Include"` copy toggles, `aria-live="polite"` status/copy announcements, skip link, header `Samples ▾` dropdown, and `<1024px` `Source | Audit | Brief | Questions` responsive tabs preserving `activeHighlightId`.
- Added T5 tests (`Tests 24–26`) to `tests/verifier.test.ts` verifying TrustStrip/ModeBanner copy helpers, highlight ARIA labels, question Include/Exclude filtering, and flat UI compliance across `src/components` and `src/app` (`28/28` passing; zero `src/lib/pipeline/` changes).

### Added — 2026-12-08 (T4: Template-Based Questions & Deterministic Brief Assembler)
- Added `src/lib/pipeline/questions.ts` implementing `generateDeterministicQuestions` per `docs/02_LLM_PROMPTS.md` §3 and `docs/01_PIPELINE_LOGIC.md` §6 (decision/smell templates, client quote embedding for Unclear/conflict items, `>= 3` domain merging, `P1 <= 6` / `total <= 12` caps) plus `polishQuestionsTone` gated behind `ENABLE_QUESTION_POLISH=true` (off by default).
- Updated `src/lib/pipeline/schema.ts` (`original_value`, `user_added`, checklist `status`, `prioritized_questions.max(12)`), `src/lib/supabase/briefs-schema.ts`, `src/lib/pipeline/span-verifier.ts` (`Unclear > Confirmed` domain status precedence, `(TBC)` checklist entries for unclear deliverables/features, deterministic question generation), and `src/app/api/analyze/route.ts`.
- Updated `src/lib/workspace-helpers.ts`, `src/components/workspace/BriefEditor.tsx`, and `src/components/workspace/BriefReadyWorkspace.tsx` with `BRIEF_HEADER_DISCLAIMER`, `computeReadinessSummary` (`X of 8 domains confirmed. Y P1 questions open.`), §7 Markdown/Plain Text formatting (`"{quote}" [A:start–end]`, `To be confirmed (client said "...")`), per-field `Restore original`, and explicit `"User-added"` promotion confirmation.
- Expanded `tests/verifier.test.ts` to 25/25 passing tests covering §3 templates, `>= 3` domain merging, `P1 <= 6` / `total <= 12` caps, optional polish safety, §7 brief formatting + readiness summary, and `User-added` edit persistence.

### Added — 2026-12-08 (T2: Verifier Hardening & Two-Source Grounding)
- Updated `src/lib/pipeline/schema.ts` with `SourceIdSchema` (`A` / `B`), `ClaimSchema`, `DiscardedQuoteSchema`, `VerificationStatsSchema`, `duplicate_span`, and `claims` / `discarded` / `stats` fields on `VerifiedAnalysisResultSchema`.
- Hardened `src/lib/pipeline/span-verifier.ts`:
  - Implemented `NFKC` + whitespace collapse + curly-quote/dash + lowercase + invisible character (`U+E0000–U+E007F`, zero-width, bidi) normalization with UTF-16 code-unit index mapping back to raw offsets (preserving astral emojis and zero-width offsets).
  - Upgraded fuzzy fallback (`FUZZY_SIMILARITY_THRESHOLD = 0.92`) to token-window similarity (`>= 0.92`) plus exact number, date, and currency token checking (`"5 pages"` vs `"6 pages"` rejected).
  - Enforced `< 3` and `> 300` character bounds via `verifyQuoteSpanWithReason`, pushing rejected items to `discarded` (never `claims`), replacing `editable_brief` and checklist text exclusively with verified source substrings, flagging duplicate spans (`duplicateSpan: true`), returning `{ verified, discarded, exact, normalized, fuzzy }` stats, and verifying `source_id` (`A` / `B`) quotes strictly against their own source.
- Updated `src/lib/pipeline/llm-client.ts` (`normalizeLlmExtraction`) to preserve optional `source_id` on parsed decisions.
- Expanded `tests/verifier.test.ts` to 20/20 passing tests covering exact/normalized/NFKC/case matching, truncated quotes, paraphrases, number/currency/date swaps, `< 3` / `> 300` char rejection, duplicate spans, emoji + zero-width offsets, stats, and two-source (`A`/`B`) verification.

### Added — 2026-12-08 (T1: Decision Catalog & Deterministic Missing Logic)
- Added `src/lib/pipeline/catalog.ts` defining the 23-entry `DECISION_CATALOG` (`D1–D3`, `F1–F3`, `C1–C3`, `A1–A3`, `T1–T3`, `L1–L2`, `B1–B2`, `R1–R4`) with canonical domains, labels, descriptions, and `P1`/`P2` priorities.
- Updated `src/lib/pipeline/schema.ts` to align the 8 canonical domain keys (`deliverables`, `features`, `content`, `audience_style`, `technical`, `timeline`, `budget`, `responsibilities_acceptance`) and adopt the `{ decisions[], extra_items[] }` LLM extraction contract with `quote`-first Gemini `propertyOrdering`.
- Updated `src/lib/pipeline/llm-client.ts` to the `docs/02_LLM_PROMPTS.md` §1 system prompt with `{{CATALOG_JSON}}`, added a single JSON-repair attempt before `Gemini -> Groq -> offline-fallback` failover, and updated the offline fallback extractor to emit catalog decisions.
- Updated `src/lib/pipeline/span-verifier.ts` (`verifyAndAssemble`) to verify `decisions[]` and `extra_items[]` quotes mechanically, keep Confirmed `summary` strictly verbatim, discard and count fabricated quotes, and compute `missing_decisions` deterministically from `DECISION_CATALOG`.
- Expanded `tests/verifier.test.ts` to 13/13 passing tests covering catalog completeness, deterministic Missing logic, prompt injection boundaries, 1-retry JSON repair, and mocked fabricated-quote rejection.

### Added — 2026-12-07 (Phase C: Opt-In Supabase Auth, RLS Brief History & Validation)
- Added `supabase/migrations/001_briefs_rls.sql` defining the `public.briefs` table with strict owner-only Row-Level Security (`auth.uid() = user_id`).
- Implemented graceful Supabase SSR helpers (`src/lib/supabase/config.ts`, `client.ts`, `server.ts`), Next.js 16 session refresh (`src/proxy.ts`), PKCE callback (`src/app/auth/callback/route.ts`), and Zod-validated `/api/briefs` + `/api/briefs/[id]` endpoints that preserve Guest Mode when env vars are unset.
- Added `src/components/workspace/AuthHistoryBar.tsx` integrated into `BriefReadyWorkspace.tsx` for optional magic-link sign-in, saving/updating briefs, and loading/deleting saved history with zero gradients or glassmorphism.
- Expanded `tests/verifier.test.ts` to 9/9 passing tests covering Guest Mode fallback, saved-brief Zod schemas, and title derivation, verified with `npm run lint`, `npx tsc --noEmit`, and `npm run build`.

### Added — 2026-12-07 (Phase B: Flat Zero-Gradient Split-Pane Workspace UI)
- Updated `src/app/layout.tsx` and `src/app/globals.css` with `Inter` and `JetBrains Mono` typography on the flat `#F8F9FA` canvas and `#111827` primary ink (zero gradients, zero backdrop blur, zero heavy shadows).
- Added `src/lib/pipeline/samples.ts` with 3 built-in synthetic samples (`Vague Website DM`, `Half-Specified App Email`, `Messy Redesign Thread`) and `src/lib/workspace-helpers.ts` for non-overlapping highlight segmentation, audit-to-brief synchronization, and Markdown/Plain Text/Email/Chat copy formatting.
- Built `src/components/workspace/StatusBadge.tsx`, `SourcePane.tsx`, `AuditPanel.tsx`, `BriefEditor.tsx`, `QuestionsPanel.tsx`, and `BriefReadyWorkspace.tsx` wired into `src/app/page.tsx` with WCAG 2.2 AA dual-coded status badges, click-to-scroll quote highlights, inline audit reclassification, and guest-mode zero-login flow.
- Extended `tests/verifier.test.ts` to 8/8 passing tests covering highlight segmentation, sample coverage, and export formatters.

### Added — 2026-12-07 (Phase A: 3-Layer Verification Pipeline)
- Implemented `src/lib/pipeline/hygiene.ts` enforcing `MAX_INPUT_CHARS` (10,000), empty-input checks, `U+E0000`–`U+E007F` Unicode tag stripping on an isolated analysis copy, and `<client_request>` XML delimiter escaping/wrapping (OWASP LLM01).
- Implemented `src/lib/pipeline/smell-scanner.ts` deterministic ISO/IEC/IEEE 29148 regex scanner with `[start, end]` offsets across vague adjectives/adverbs, comparatives, loopholes, and totality terms.
- Implemented `src/lib/pipeline/schema.ts` Zod v4 contracts for the 8 canonical domains, `source_quote`-first extraction candidates, 4–7 P1/P2 questions, and Gemini-compatible JSON schema generation.
- Implemented `src/lib/pipeline/llm-client.ts` with Google Gemini (`gemini-2.5-flash`, `temperature: 0`), automatic Groq (`llama-3.3-70b-versatile`) failover, and deterministic offline fallback.
- Implemented `src/lib/pipeline/span-verifier.ts` with exact-first and normalized-exact substring verification, bounded `>= 0.90` fuzzy matching (`needs_human_check: true`), hard downgrade of unverified quotes to `Missing` / `To be confirmed`, and deterministic `editable_brief` + `deliverables_checklist` assembly.
- Implemented `src/lib/pipeline/rate-limit.ts` and `src/app/api/analyze/route.ts` executing the strict 3-layer pipeline with per-IP rate limiting.
- Added `tests/verifier.test.ts` (`npm test`) covering span verification, quote downgrades, ISO 29148 smell scanning, Unicode/delimiter hygiene, LLM failover, and rate limiting.

### Added — Initial Setup
- Initialized project repository, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, and `docs/PROGRESS.md`.
- Configured 100% free-tier environment template (`.env.example`) supporting Gemini Free Tier, Groq Free Tier fallback, and Supabase Free Tier.

### Changed
- Standardized UI design system to a strictly flat, zero-gradient editorial palette meeting WCAG 2.2 AA contrast.