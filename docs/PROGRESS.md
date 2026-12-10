# BriefReady — Project Progress Tracker

**Team:** Loosers | **Builder:** Jeetu Kumar | **Current Stage:** Round 2 — The Build
**Live demo:** [VERCEL_URL] | **Repo:** [REPO_URL] | **Last updated:** [DATE]

## Round 1: The Plan (Completed)
- [x] Problem definition, empirical evidence, and target user analysis
- [x] 3-layer Verify-Before-Write architecture & 8-domain schema
- [x] Responsible design (WCAG 2.2 AA, OWASP LLM 2025, RLS privacy)
- [x] Round 1 PPT submitted

## The Three Named Improvements
| # | Improvement | Metric | Status |
|---|---|---|---|
| I1 | Verify-Before-Write (mechanical quote verification, zero silent fabrication) | >=95% exact quotes, 0 displayed fabrications | Core done; hardening + Trust strip in progress |
| I2 | Ambiguity & Conflict Engine (hedges, relative dates, unquantified scope, contradictions) | >=90% smell recall | Lexicon done; hedges/conflicts not started |
| I3 | Client-Reply Loop (paste client's answer -> "To be confirmed" items resolve, with change log) | P1 open count drops after reply | Not started |

## Round 2: The Build (Active MVP)
### Phase A: Core Verification Backend
- [x] `hygiene.ts` — Input cap, Unicode tag strip, XML delimiters
- [x] `smell-scanner.ts` — ISO 29148 vague-term regex lexicon
- [x] `schema.ts` — Zod contracts for 8 domains + brief output
- [x] `llm-client.ts` — Gemini 2.5 Flash + Groq fallback + offline deterministic fallback
- [x] `span-verifier.ts` — Exact-first / fuzzy-fallback verifier + deterministic brief assembler
- [x] `api/analyze/route.ts` + `rate-limit.ts` sliding-window limiter

### Phase B: Flat Split-Pane Workspace UI
- [x] `SourcePane` — Original text + click-to-highlight + privacy banner
- [x] `AuditPanel` — Confirmed / Unclear / Missing filter, dual-coded badges, reclassification
- [x] `BriefEditor` — Confirmed-only editable brief, checklist, Markdown/Text copy
- [x] `QuestionsPanel` — P1/P2 questions + Email/Chat/MD copy
- [x] 3 synthetic sample requests

### Phase C: Optional Auth & Validation
- [x] Supabase Auth (guest default, RLS history)
- [x] Unit tests (42/42 passing via `npm test`)
- [ ] Deploy to Vercel Hobby (Free) *(pending `docs -> main` merge & live smoke test)*
- [x] User feedback sessions (0/8 done)

### Phase D: Improvement Work (branch: round2-improvements)
- [x] Improvement plan, pipeline spec, prompts, design system v2, test plan added to `/docs`
- [x] Audit of current code vs spec (read-only)
- [x] T1 Decision catalog + deterministic Missing logic
- [x] T2 Verifier hardening (normalized match, offset map, number check)
- [ ] T3 Ambiguity & Conflict Engine (I2)
- [x] T4 Template questions + brief assembler + readiness summary
- [x] T5 UI: Trust strip, mode banner, a11y tokens, responsive tabs
- [x] Simple-first UI simplification (§2, §4, §7 of `docs/07_UX_SIMPLIFICATION_AND_THEMING.md`)
- [x] Summary section default first tab (`docs/08_SUMMARY_SECTION.md`)
- [x] T6 Reliability: Upstash rate limit, circuit breaker, `/api/health`
- [ ] T7 Client-Reply Loop (I3)
- [ ] T8 Benchmark + red-team scripts
- [ ] T9 README, ARCHITECTURE, AI_DISCLOSURE, CONTRIBUTIONS

## Round 3: The Finish (Upcoming)
- [ ] 20-request golden benchmark (>=95% exact quote verification, 0% silent fabrication)
- [ ] Adversarial red-team tests (injections, typos, empty/huge inputs)
- [x] Offline deterministic fallback mode (implemented in `llm-client.ts` + tested)
- [x] Full WCAG 2.2 AA keyboard + contrast audit (`docs/a11y-audit.md`)
- [ ] Final presentation + known limitations + roadmap

## Changelog
- 2026-12-10: Added Round 2 submission PDF (`docs/BriefReady_Round2_Submission.pdf`, 12 landscape 16:9 slides embedding all 11 live screenshots, Round 1 -> Round 2 pivots, Round 3 three major improvements, and submission declaration) and updated `README.md` with Round 2 Submission Summary, Round 3 Commitments (Three Major Improvements), and Originality & Submission Declaration.
- 2026-12-09: Implemented Summary section (`docs/08_SUMMARY_SECTION.md`): created pure `src/lib/pipeline/summary.ts` (`buildSummary`, `summaryToText`, `summaryToMarkdown` reusing `getReadinessVerdict` and verified claims without altering extraction/question logic), created `SummaryPanel.tsx` as the first/default tab (`Summary | Review | Brief | Questions (n)`), replaced the large top card in `SummaryCard.tsx` with a slim one-line verdict bar, wired focus-moving `"See all in Review"` / `"+N more"` / `"Go to all questions"` links in `AuditPanel.tsx`, `QuestionsPanel.tsx`, and `BriefReadyWorkspace.tsx`, added `aria-live="polite"` copy feedback and `role="status"` verdict announcements, and added §7 Tests 39–40 checking verdicts, worst-status 8-area counts, conflicts, 3-sample text/Markdown snapshots, and verified-substring guarantees (`42/42` passing).
- 2026-12-09: Fixed env model/key quote & whitespace sanitization (`normalizeEnvValue`, `resolveModelName`) across `llm-client.ts`, `questions.ts`, and `health.ts` so accidental quotes or blank `GEMINI_MODEL`/`GROQ_MODEL` strings fall back cleanly instead of throwing `400 unexpected model name format` / `404 model_not_found`; added Test 38 (`40/40` passing).
- 2026-12-08: Completed simple-first UI (`docs/07_UX_SIMPLIFICATION_AND_THEMING.md` §2, §4, §7): renamed jargon labels to plain language (`Review`, `Brief`, `Questions`, `Ask first`, `Ask later`, `Change status`, `Why?`, zero `P1`/`P2`/`RLS`/`LLM`/`ISO` UI text), added `SummaryCard` (`Verdict`, 8-area counts, `Scope risks not mentioned`, `Copy questions for client`, `Copy brief`), moved count badge to `Questions` tab only, refactored `Review` (`AuditPanel`) to an attention-sorted 8-area accordion + `Detailed` toggle + status filter/one-line help + dismissible first-time help banner, added `"Ask about this"` links on `To be confirmed` rows in `BriefEditor`, refactored `QuestionsPanel` to pre-checked `Ask first` and collapsed/unchecked `Ask later` compact cards with `"Why?"` disclosure + `"…"` overflow menu + sticky mobile `Copy message` + collapsible `Preview of message` with friendly intro, enforced sentence-case sans labels (`font-mono` strictly for quotes); zero `src/lib/pipeline/` changes; 39/39 tests passing.
- 2026-12-08: Implemented Light/Dark/System theme system (`docs/07_UX_SIMPLIFICATION_AND_THEMING.md` §5): CSS variables + `@theme inline` mappings in `src/app/globals.css`, flash-free head script & `suppressHydrationWarning` in `src/app/layout.tsx` (`src/lib/theme.ts`), `ThemeToggle` (`Light | Dark | System` persisted via `briefready-theme` + live OS `matchMedia`), replaced all hard-coded component hex values with semantic tokens, verified WCAG AA contrast pairs in `docs/a11y-audit.md`, and tuned Groq `openai/gpt-oss-*` (`reasoning_effort: "low"`, `max_completion_tokens: 4096`) cutting sample latency to ~3.5s; 38/38 tests passing.
- 2026-12-08: Completed §1–§3 question-logic and `deferred` smell fixes (`smell-scanner.ts`, `schema.ts`, `span-verifier.ts`, `llm-client.ts`, `questions.ts`): enforced `conflict > decision-specific > smell > generic` template priority, added `deferred` and `relative_date` smell categories with §3 open/delegated reasons, fixed `"pages TBD"` -> page count and `"ASAP"` -> date templates, kept content split (`C1` Ask first, `C2` & `C3` languages Ask later), bundled `"Before we start"` scope-risk question (when `T2`/`R3`/`R4` unsettled), enforced Ask first `<= 5 (+ bundled)`, Ask later `<= 7`, `<= 25` words per regular question, and typographic `“ ”` quotes, and added deterministic `getReadinessVerdict` (0 / 1–2 / 3+ open P1); 36/36 tests passing (no UI changes).
- 2026-12-08: Completed T6 (SHA-256 hashed client IPs in `rate-limit.ts` with zero-dependency Upstash Redis REST sliding window + one-time startup warning fallback to `InMemoryRateLimiter`, per-provider `ProviderCircuitBreaker` in `circuit-breaker.ts` skipping open providers for 60s after 3 failures + single exponential-backoff retry in `llm-client.ts`, `GET /api/health` returning `{ ok, providers: { gemini, groq }, mode, rate_limit }` with no secrets, metadata-only `/api/analyze` logging, and live `/api/health` header mode badge in `BriefReadyWorkspace`; 32/32 tests passing).
- 2026-12-08: Completed T5 (flat Design System v2 UI updates per `03_DESIGN_SYSTEM.md`: `TrustStrip` with `"What does verified mean?"` toggle and discarded notice, `ModeBanner` for Offline/Groq failover modes, `globals.css` v2 tokens + `#111827` 2px focus ring + reduced-motion support, focusable highlighted evidence buttons with `aria-label`, dismissible session-stored Privacy Notice, hidden-characters warning, `AuditPanel` click-to-focus scroll, `QuestionsPanel` per-question Include checkboxes + `aria-live="polite"` copy toasts, `BriefReadyWorkspace` skip link + header Samples picker + `<1024px` 4-tab bar preserving `activeHighlightId`; zero pipeline changes; 28/28 tests passing).
- 2026-12-08: Completed T4 (deterministic template-based questions per `02_LLM_PROMPTS.md` §3 with `>=3` domain merging and `P1<=6` / `total<=12` caps, optional `ENABLE_QUESTION_POLISH` hook off by default, §7 brief assembler with `[A:start–end]` source tags, Unclear `(client said "...")`, `(TBC)` checklist items, disclaimer + readiness summary, `Restore original` + `User-added` promotion flow; 25/25 tests passing).
- 2026-12-08: Completed T2 verifier hardening (NFKC/lowercase normalized offset map with emoji + zero-width safety, 3–300 char bounds, token-window `>= 0.92` fuzzy matcher + number/date/currency guard, `claims`/`discarded`/`stats`, duplicate-span flagging, minimal two-source A/B verification; 20/20 tests passing).
- 2026-12-08: Completed read-only audit and T1 (23-decision catalog, 8 canonical domain mapping, `{decisions, extra_items}` prompt/schema with 1 JSON repair attempt, deterministic Missing logic, 13/13 tests passing). Known local blocker: `next build` fails on Windows with `@tailwindcss/turbopack` `connect EACCES 127.0.0.1:57955`.