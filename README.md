# BriefReady — Project Brief Review

Turn one unstructured client message into an evidence-grounded, editable project brief and a ready-to-send client follow-up message — **without silent AI assumptions**.

- **Repository:** [github.com/jeetumodi/briefready](https://github.com/jeetumodi/briefready)
- **Team:** Loosers (Builder: Jeetu Kumar)
- **Mode:** Guest Mode works out of the box with zero login or database writes; optional Supabase Auth + Postgres history with Row-Level Security.
- **Live Demo:** Pending Vercel deployment *(see [Known Issues & Accepted Limitations](#known-issues--accepted-limitations))*

---

## Contents

- [Why BriefReady Exists](#why-briefready-exists)
- [Product Walkthrough & Screenshots](#product-walkthrough--screenshots)
- [Architecture & 3-Layer Verification Pipeline](#architecture--3-layer-verification-pipeline)
- [Status of Named Improvements](#status-of-named-improvements)
- [Round 2 Submission Summary](#round-2-submission-summary)
- [Round 3 Commitments (Three Major Improvements)](#round-3-commitments-three-major-improvements)
- [Key Architectural Decisions](#key-architectural-decisions)
- [Known Issues & Accepted Limitations](#known-issues--accepted-limitations)
- [Tech Stack & Project Layout](#tech-stack--project-layout)
- [Run Locally](#run-locally)
- [Environment Variables](#environment-variables)
- [Documentation Index](#documentation-index)
- [Originality & Submission Declaration](#originality--submission-declaration)

---

## Why BriefReady Exists

Freelancers and small product teams regularly receive requests like *"Build a modern website quickly"*. Page count, features, copy ownership, hosting, deadlines, budget, and acceptance criteria are left unstated. When AI tools silently invent missing details, teams start with hidden scope creep and mismatched expectations.

BriefReady enforces a strict **Verify-Before-Write** boundary:

1. **AI proposes quotes; code verifies every word.** Every extracted claim is matched back to the pasted client message (`exact -> normalized exact -> >= 0.92 token-window fuzzy with number/date/currency guard`).
2. **Unverified claims are discarded, never assumed.** Any suggestion whose quote cannot be found verbatim—or whose numbers, dates, or currencies differ—is rejected, counted transparently, and locked to **`To be confirmed`**.
3. **Deterministic assembly and plain-language review.** Brief fields, checklists, the 5-second Summary tab, and client follow-up questions are assembled by TypeScript templates from verified items alone, never free-form LLM prose.

---

## Product Walkthrough & Screenshots

Every screenshot below was captured live against [`http://localhost:3000`](http://localhost:3000), covering all built-in samples, all three readiness verdicts (`Ready to start`, `Almost ready`, `Not ready yet`), conflict detection, every workspace tab, Light/Dark themes, backup failover, and mobile layout:

### 1. Start Workspace & Core `Not ready yet` Summary (Light Mode)

| 1. Start Workspace & Privacy Guard | 2. Summary Tab — `Not ready yet` (`Half-Specified App Email`, Live Gemini) |
|---|---|
| ![BriefReady initial workspace with privacy notice, 3 sample buttons, character counter, and Confirmed/Unclear/Missing explanation cards](./docs/screenshots/01-start-workspace.png) | ![BriefReady Summary tab in Light mode with dual-coded highlights, slim Verdict bar, 3-column At-a-glance area cards, Scope risks, and Ask these first](./docs/screenshots/02-summary-light.png) |
| Guest Mode works immediately with a dismissible free-tier privacy warning, 3 synthetic samples, and clear definitions before analysis. | Live Gemini (`gemini-3.5-flash-lite`) run: solid green vs dashed amber underlines map to verified spans; Verdict + 8-area counts + Scope risks answer *"Can I start?"* in seconds. |

### 2. Readiness Verdict Variations & Contradiction Detection

| 3. `Ready to start` Verdict (8/8 Areas Confirmed, Zero Open Questions) | 4. `Almost ready` Verdict + Conflict Alerts (Deadline & Budget Contradictions) |
|---|---|
| ![BriefReady Summary tab showing Ready to start verdict, 8 Confirmed areas, 23 verified quotes, and hidden scope-risk/question blocks](./docs/screenshots/09-verdict-ready-to-start.png) | ![BriefReady Summary tab showing Almost ready verdict with two highlighted deadline and budget conflict alerts and conflict clarification questions](./docs/screenshots/10-verdict-almost-ready-conflicts.png) |
| When all 23 quotes check out with zero open blockers, `Questions` drops to `0` and Scope risks / Ask-first lists hide cleanly (`No open questions.`). | Contradictory deadline/budget statements stay quoted side-by-side (`“by May 10, 2027” vs “June 20, 2027”`) and generate targeted clarification questions. |

### 3. Multi-Speaker Threads & Dark Mode Failover

| 5. Slack Export Thread (`Messy Redesign Thread`) | 6. Dark Mode + Live Groq Failover (`Vague Website DM`) |
|---|---|
| ![BriefReady Summary tab analyzing multi-speaker Slack export thread with 3 Confirmed, 2 Unclear, and 3 Missing areas](./docs/screenshots/11-sample-messy-redesign-thread.png) | ![BriefReady Summary tab in Dark mode showing automatic failover to Groq backup model after a Gemini 503 unavailable error](./docs/screenshots/07-summary-dark-failover.png) |
| Separates concrete scope (`3 case-study templates`, Notion copy status) from hedged terms (`"Budget around $2,500 if possible"`). | When Gemini returned `503 UNAVAILABLE`, BriefReady switched cleanly to Groq (`openai/gpt-oss-120b`) and still mechanically verified every displayed quote. |

### 4. Evidence Review Views (`Simple` 8-Area Accordion & `Detailed` Inspector)

| 7. Review Tab — 8-Area Accordion (`Simple`) | 8. Review Tab — Flat List (`Detailed`) & Verification Explainer |
|---|---|
| ![BriefReady Review tab showing attention-sorted 8-area accordion with Features & Scope expanded and Change status buttons](./docs/screenshots/03-review-accordion.png) | ![BriefReady Detailed Review list and expanded How quotes are checked explainer showing exact match counts and flagged vague phrases](./docs/screenshots/04-review-detailed-trust.png) |
| Sorts attention-needed areas (`Unclear`, `Missing`) ahead of `Confirmed`, shows inline quotes and reasons, and supports manual reclassification (`Change status`). | Expanding **`How quotes are checked`** shows exact/formatted/near counts; **`Detailed`** inspects all 23 catalog decisions alongside flagged vague terms. |

### 5. Confirmed-Only Project Brief · Friendly Client Follow-Up Questions

| 9. Brief Tab & Interactive Deliverables Checklist | 10. Questions Tab & Friendly `Email` Message Preview |
|---|---|
| ![BriefReady Brief tab with verified Confirmed fields, locked To be confirmed lines with Ask about this links, and Deliverables checklist](./docs/screenshots/05-brief-editor.png) | ![BriefReady Questions tab showing Ask first pre-checked cards, collapsed Ask later section, and friendly email message preview](./docs/screenshots/06-questions-preview.png) |
| Verified quotes prefill editable fields; unstated/unclear domains stay locked to `To be confirmed` with **`Ask about this`** jump links and `(TBC)` checklist rows. | Pre-checked **`Ask first`** keeps messages focused (`<= 5 + 1 bundled scope-risk question`), keeps **`Ask later`** (`<= 7`) collapsed, and formats **`Email` / `Chat` / `MD`** replies. |

### 6. Mobile Responsive Layout (`375 × 812`)

| 11. Mobile Workspace Navigation & Sticky Controls (`375px`) |
|---|
| ![BriefReady responsive mobile layout at 375px width with stacked navigation tabs, slim Verdict bar, and zero overflow](./docs/screenshots/08-mobile-responsive.png) |
| Uses semantic Light/Dark/System CSS-variable tokens (`>= 4.5:1` AA contrast), 5 mobile workspace tabs (`Source \| Summary \| Review \| Brief \| Questions`), and zero horizontal overflow down to `320px–375px`. |

---

## Architecture & 3-Layer Verification Pipeline

Every `POST /api/analyze` call executes in strict sequence across [`src/app/api/analyze/route.ts`](./src/app/api/analyze/route.ts) and [`src/lib/pipeline/`](./src/lib/pipeline):

```mermaid
flowchart LR
  Input["Client Message Input"] --> Hygiene["1. hygiene.ts (cap, strip tags, XML wrap)"]
  Hygiene --> Limit["2. rate-limit.ts (hashed IP: Upstash / memory)"]
  Limit --> Smell["3. smell-scanner.ts (vague, hedge, deferred, dates)"]
  Smell --> LLM["4. llm-client.ts (Gemini -> Groq -> Offline)"]
  LLM --> Verifier["5. span-verifier.ts (exact -> normalized -> fuzzy)"]
  Smell --> Verifier
  Verifier --> Outputs["6. questions.ts + summary.ts"]
  Outputs --> UI["Split-Pane UI (Summary | Review | Brief | Questions)"]
  UI -. "Opt-in Save (RLS)" .-> DB[("Supabase Postgres")]
```

| Stage | Module | Responsibility |
|---|---|---|
| **1. Input Hygiene** | [`hygiene.ts`](./src/lib/pipeline/hygiene.ts) | Normalizes line endings, enforces character cap (`DEFAULT_MAX_INPUT_CHARS = 10,000`), strips invisible Unicode tags (`U+E0000–U+E007F`), escapes & wraps text inside `<client_request>` delimiters. |
| **2. Rate Limiting** | [`rate-limit.ts`](./src/lib/pipeline/rate-limit.ts) | Hashes client IPs with SHA-256 (`RATE_LIMIT_HASH_SALT`) before storage. Uses Upstash Redis REST sliding window when configured; fails open with a one-time warning to `InMemoryRateLimiter`. |
| **3. Ambiguity Scan** | [`smell-scanner.ts`](./src/lib/pipeline/smell-scanner.ts) | Deterministic regex scan for vague adjectives/adverbs, comparatives, loopholes/hedges, totality terms, relative dates (`ASAP`, `next Friday`), and `deferred` delegations (`TBD`, `you decide`, `up to you`). Rules can only downgrade `Confirmed -> Unclear`. |
| **4. Structured Extraction & Failover** | [`llm-client.ts`](./src/lib/pipeline/llm-client.ts), [`circuit-breaker.ts`](./src/lib/pipeline/circuit-breaker.ts), [`catalog.ts`](./src/lib/pipeline/catalog.ts) | Prompts against the 23-decision catalog (`temperature: 0`, 1 JSON repair attempt, 1 transient retry, 60s circuit breaker after 3 failures): Gemini (`gemini-3.5-flash-lite`) -> Groq (`openai/gpt-oss-120b`) -> `deterministic-iso29148-v1` offline fallback. Also normalizes accidental quotes/whitespace in env model values (`resolveModelName`). |
| **5. Span Verifier & Assembler** | [`span-verifier.ts`](./src/lib/pipeline/span-verifier.ts) | Maps normalized matches back to raw UTF-16 character offsets (safe with emojis/zero-width chars), enforces `>= 0.92` fuzzy similarity + critical number/date/currency match, logs discarded suggestions, detects conflicts, and computes `missing_decisions` deterministically from [`catalog.ts`](./src/lib/pipeline/catalog.ts). |
| **6. Questions & Summary** | [`questions.ts`](./src/lib/pipeline/questions.ts), [`summary.ts`](./src/lib/pipeline/summary.ts) | Deterministic question templates (`conflict > decision > smell > generic`), `Ask first <= 5 (+ 1 bundled scope-risk question)`, `Ask later <= 7`, `<= 25` words per regular question, `getReadinessVerdict`, plus pure `buildSummary`, `summaryToText`, and `summaryToMarkdown`. |

---

## Status of Named Improvements

Tracked in [`docs/PROGRESS.md`](./docs/PROGRESS.md) and [`docs/00_PLAN_AND_GAPS.md`](./docs/00_PLAN_AND_GAPS.md):

| Improvement | Current Implementation Status |
|---|---|
| **I1 — Verify-Before-Write** | Core complete: exact/normalized/fuzzy (`>= 0.92` + critical token check) quote verifier, discarded-claim tracking, Trust strip, Mode banner, pure Summary & Brief templates. *Pending: 20-request golden benchmark measurement (`T8`).* |
| **I2 — Ambiguity & Conflict Engine** | Core rules active: vague terms, hedges, totality, relative dates (`ASAP`), `deferred` lexicon (`TBD`, `you decide`), and `conflict_quotes` verification (`T3` / deeper rule expansion planned). |
| **I3 — Client-Reply Loop** | `SummaryModel.sinceReply` and `Since last time` UI block implemented; multi-source A/B verification tested in [`span-verifier.ts`](./src/lib/pipeline/span-verifier.ts). *Pending: Source-B reply paste flow and interactive change log (`T7`).* |

---

## Round 2 Submission Summary

Concise judge-ready summary of what is shipped in Round 2 (expanded with screenshots, code links, and trade-offs below):

| Submission Question | Concise Summary |
|---|---|
| **What was built & completed features** | Instant **Guest Mode** split-pane app (zero login required) converting messy client text (up to `10,000` chars) into: (1) a 5-second **Summary** verdict tab (`Ready to start`, `Almost ready`, `Not ready yet`), (2) clickable **dual-coded source highlights**, (3) a **Review** tab (`Simple` 8-area accordion + `Detailed` 23-decision inspector with `Change status` overrides and verification stats), (4) an editable **Confirmed-only Brief** (`To be confirmed` locks, `(TBC)` checklist, `Ask about this` links), and (5) deterministic **Questions** (`Ask first <= 5 + 1`, collapsed `Ask later <= 7`, `Why?` context, `Email`/`Chat`/`MD` preview). Includes 3 samples, Light/Dark/System themes, mobile 5-tab layout (`320px–375px`), `/api/health`, hashed IP rate limiting, and opt-in Supabase RLS history. |
| **Technology & hard implementation details** | Next.js `16.5.0`, React `19.3.1`, TypeScript, Tailwind CSS `4.3.3` (zero gradients/shadows/blur), Zod, `@google/genai`, `groq-sdk`, optional `@supabase/ssr` + Upstash Redis REST, verified by `42/42` `node:test` contracts. Key engineering work: strict 6-stage `POST /api/analyze` pipeline (`hygiene` -> `rate-limit` -> `smell-scanner` -> `llm-client` -> `span-verifier` -> `questions`/`summary`), Gemini (`gemini-3.5-flash-lite`) -> Groq (`openai/gpt-oss-120b`) -> `deterministic-iso29148-v1` offline failover with 60s circuit breaker, and a character-level NFKC/Raw UTF-16 offset map in `span-verifier.ts` so `exact -> normalized -> >= 0.92` fuzzy matching preserves emoji/zero-width highlight positions while enforcing exact number/date/currency checks. |
| **What changed since Round 1, and why** | 1. Replaced paid OpenAI/Gemini assumptions with a 3-tier free-tier failover chain + offline fallback after hitting `404`/`503` provider errors.<br>2. Replaced jargon-heavy flat audits (`P1/P2`, percentage scores, 12 default questions) with a default 5-second `Summary` tab, 8-area counts, plain labels, and focused `Ask first <= 5 + 1` caps.<br>3. Added deterministic `deferred` detection (`TBD`, `you decide`) with specific templates (`"pages TBD"`, `"ASAP"`), Light/Dark/System themes, optional Upstash limiting, `10,000`-char input cap, and `node:test` runner.<br>4. Kept Client-Reply UI, deep negation/count conflict rules, and golden benchmarks scoped cleanly into Round 3 while shipping verified core single-message analysis first. |
| **What does not work yet (honest gaps)** | 1. **Unbuilt UI flows:** Interactive Client-Reply (`Source B`) paste box & diff UI (`T7`) and cross-sentence numeric/negation rules (`T3`) remain unbuilt (only backend/test foundations exist).<br>2. **Three minor UI glitches observed live:** Missing rows in `Review` expose catalog IDs (`F2:`, `P2 decision...`), backup banner shows raw provider error JSON, and bundled question `3.` nests inner `1./2./3.` numbering.<br>3. **Deploy/env & validation gaps:** Live Vercel URL (`docs -> main` merge) pending; Supabase auth/history returns `503` unless Supabase keys + `001_briefs_rls.sql` are configured; offline mode yields more `Missing` fields; `20`-request benchmark (`T8`), red-team script, `0/8` tester sessions, and NVDA screen-reader pass remain open; Windows local `npm run build` hits Turbopack `EACCES 127.0.0.1` (`eslint`/`tsc`/`dev`/`test` pass).<br>4. **Scope limits:** English-first, `10,000`-char cap, relative dates flagged only, web/app catalog, copy-paste only. |

---

## Round 3 Commitments (Three Major Improvements)

Beyond cosmetic UI fixes, these are the **three substantial product and engineering improvements** scoped for Round 3 delivery:

### Improvement 1 — Interactive Client-Reply Loop & Multi-Source Reconciliation (`I3` / `T7`)
- **What it is:** Currently, BriefReady audits a single pasted client request (`Source A`), and although the pipeline includes two-source unit-test support and the `SummaryModel.sinceReply` slot, there is no interactive reply workflow yet. Round 3 will add a dual-source (`Request | Reply`) workspace and full `Source A + Source B` reconciliation pipeline: users paste the client's follow-up answers into `Source B`, quotes verify strictly against their own source while locking `Source A` citations and manual user edits, resolved `Missing`/`Unclear` decisions upgrade to `Confirmed (from reply)` with `[B:start–end]` offsets, `Source A` vs. `Source B` contradictions surface as `conflict` alerts, answered questions clear automatically, the readiness verdict updates live, and `Summary` / `Brief` display a transparent `Since last time` changelog (including optional Supabase revision history).
- **What it changes for the user:** Turns BriefReady from a one-shot audit into a complete scope-closing workflow so teams go from messy initial message -> client answer -> settled, quote-cited final project brief with a clear record of what changed.

### Improvement 2 — Deterministic Cross-Sentence Conflict & Linguistic Ambiguity Engine (`I2` / `T3`)
- **What it is:** Upgrade deterministic checks beyond phrase-level lexicons using `Intl.Segmenter` sentence boundaries: `(number, noun)` lemma pair extraction to catch mismatched counts across sentences (`"single landing page"` vs. `"5 pages"`), boolean/polarity conflict rules (`"no login needed"` vs. `"admin dashboard with user roles"`), unquantified-scope detection (`"a few screens"`, `"several integrations"`), and negation guards (`"no rush"`, `"not modern"`) that model timeline flexibility accurately instead of misflagging negated phrasing — executing monotonically before/after LLM calls and inside offline fallback mode.
- **What it changes for the user:** Surfaces hidden numerical, scope, and feature contradictions across long or multi-speaker threads even when AI APIs are offline, while cutting false ambiguity warnings on negated client phrasing.

### Improvement 3 — 20-Case Golden Benchmark, Automated Red-Team Security Suite & Evidence-Backed Calibration (`I1` / `T8`)
- **What it is:** Build a reproducible evaluation and security harness directly inside the repo: (1) a 20-request multi-domain golden dataset (`tests/golden/*.json` covering clear specs, ultra-vague DMs, hedged text, hidden contradictions, relative dates, mobile/marketing requests, messy Slack threads, and typo/Hinglish stress cases) paired with a benchmark runner reporting exact before/after metrics in `docs/benchmark-results.md` (targeting `>= 95%` exact quote verification, `0` displayed fabrications, `>= 90%` smell recall, `>= 80%` conflict detection, offline parity, and Vercel p95 latency); (2) an automated 12-case adversarial red-team test suite (`tests/redteam.test.ts` testing prompt injections, `</client_request>` XML delimiter breakouts, Unicode smuggling tags, XSS rendering, malformed JSON, and cross-user Supabase RLS isolation); and (3) empirical validation via `5–8` timed builder feedback sessions (logged with concrete product fixes in `docs/user-feedback.md`) plus a full NVDA screen-reader WCAG 2.2 AA verification pass (`docs/a11y-audit.md`).
- **What it changes for the user:** Replaces qualitative confidence with measured real-world accuracy, security guarantees against hostile or malformed client pastes, predictable behavior under offline fallback or noisy phrasing, and verified keyboard/screen-reader accessibility before launch.

---

## Key Architectural Decisions

Summarized from [`docs/DECISIONS.md`](./docs/DECISIONS.md):

- **LLMs propose; code verifies (`D-001`, `D-002`, `D-003`):** AI never authors free-form brief or summary prose; unresolved items from the 23-decision catalog stay `Missing` / `To be confirmed`.
- **Monotonic safety (`D-004`):** Deterministic ambiguity rules and `deferred` detectors can only downgrade `Confirmed -> Unclear`, never upgrade ungrounded text.
- **Free-tier resilience (`D-005`, `D-009`, `D-010`, `D-011`):** Gemini -> Groq -> Offline fallback with `temperature: 0`, circuit breaker, Guest Mode first, metadata-only server logs, optional Upstash Redis rate limiting, and opt-in Supabase RLS ([`001_briefs_rls.sql`](./supabase/migrations/001_briefs_rls.sql)).
- **Simple-first UX (`D-012`–`D-018`, `D-020`):** Keep `Confirmed` / `Unclear` / `Missing` with one-line meanings, remove internal UI acronyms (`P1`, `P2`, `RLS`, `LLM`, `ISO`) in primary flows, show a readiness verdict instead of fake percentages, cap default `Ask first` questions at `5` (+ `1` bundled scope-risk question), and reserve monospace strictly for client quotes.

---

## Known Issues & Accepted Limitations

Tracked in [`docs/KNOWN_ISSUES.md`](./docs/KNOWN_ISSUES.md):

### Resolved in Current Codebase
- `KI-01`–`KI-10` (question templates for `"pages TBD"` / `"ASAP"`, `deferred` tag, Ask-first caps + collapsed Ask-later, split Content question, typographic quotes `“ ”`, plain-language map, 8-area Review accordion, Light/Dark/System theme, Summary first tab, compact cards, sans labels): implemented and covered in [`tests/verifier.test.ts`](./tests/verifier.test.ts) (Tests 19–20, 31–40).
- `KI-12`, `KI-16`, `KI-17` (hashed Upstash Redis limiter with in-memory fallback, raw UTF-16 offset preservation with emoji/zero-width chars, `>= 0.92` fuzzy token/number guard, deterministic catalog `Missing` logic): implemented and covered in Tests 8–18, 27–30.

### Open Work & Verification Pending
- **Deployment & Local Build (`KI-11`):** Live Vercel deployment URL is not yet linked. On this Windows host, `npm run build` (`Next.js 16.5.0` Turbopack) hits a local loopback socket restriction (`connect EACCES 127.0.0.1` in PostCSS worker startup on [`globals.css`](./src/app/globals.css)); `eslint`, `tsc --noEmit`, `npm run dev` (verified live in Chrome), and all 42 `node --test` unit tests pass.
- **Minor UI Polish Observed in Live Screenshots:** Missing items in `Review` still display catalog codes/text from `missing_decisions` (`"F3: ..."` / `"P2 decision ..."`), backup failover shows the raw provider JSON warning beneath the `Backup mode` banner, and the bundled `"Before we start"` item contains inner `1./2./3.` lines under outer question `3.`.
- **Validation & Evidence (`KI-13`, `KI-15`, `KI-20`, `KI-21`):** 20-request golden benchmark (`T8`), red-team harness, user feedback sessions (`0/8` logged), external citations for Round-1 background statistics, and a full screen-reader pass remain open. Light/Dark contrast ratios are computed in [`docs/a11y-audit.md`](./docs/a11y-audit.md) (Test 36).

### Accepted Product Limitations
- **English-first:** Non-English and code-switched (e.g., Hinglish) requests are untested and may yield incomplete extraction or false confidence (`KI-19`).
- **Input character cap:** Default `10,000` characters via `MAX_INPUT_CHARS` (`8,000` target noted in `D-023` — configurable via env). Long threads must be split manually; text is never silently truncated.
- **Free AI tier confidentiality:** Do not paste confidential or personally identifiable client data. A dismissible privacy warning sits above the source pane, and server logs record metadata only.
- **Offline mode behavior:** Deterministic fallback matches literal patterns and smells only, resulting in more `Missing` items than live AI runs.
- **Copy-paste workflow:** No direct email, Slack, Jira, or PDF/DOCX integrations by design.
- **Guest Mode persistence:** Guests have zero database writes; saving brief history requires signing in with Supabase.
- **Catalog scope & relative dates:** The 23-decision catalog targets web/app builds, and relative dates (`"ASAP"`, `"next week"`) are flagged `Unclear` with date questions rather than resolved into calendar dates.

---

## Tech Stack & Project Layout

- **Framework:** Next.js `16.5.0` (App Router, Cache Components), React `19.3.1`, TypeScript `^5`
- **Styling & Icons:** Tailwind CSS `4.3.3` + semantic CSS variables ([`globals.css`](./src/app/globals.css)), `lucide-react`
- **Validation & Schemas:** Zod `^4.6.7`
- **AI & Storage:** `@google/genai`, `groq-sdk`, `@supabase/ssr` / `@supabase/supabase-js` (optional), Upstash Redis REST API (optional)
- **Testing:** Node built-in test runner (`node --test tests/*.test.ts`)

```text
briefready/
├── src/
│   ├── app/
│   │   ├── api/analyze/route.ts      # POST pipeline endpoint + rate limit + metadata logging
│   │   ├── api/health/route.ts       # Unauthenticated provider & limiter health check
│   │   ├── api/briefs/               # Optional authenticated CRUD routes for saved briefs
│   │   ├── layout.tsx & globals.css  # Font setup, flash-free theme script, CSS variables
│   ├── components/workspace/
│   │   ├── BriefReadyWorkspace.tsx   # Main split-pane state container & tabs
│   │   ├── SourcePane.tsx            # Input textarea, samples, privacy notice, dual-coded highlights
│   │   ├── SummaryPanel.tsx          # First/default 5-second summary tab
│   │   ├── SummaryCard.tsx           # Slim one-line verdict bar above tabs
│   │   ├── AuditPanel.tsx            # Review tab (Simple 8-area accordion + Detailed toggle)
│   │   ├── BriefEditor.tsx           # Confirmed-only 8-area brief + Deliverables checklist
│   │   ├── QuestionsPanel.tsx        # Ask first / Ask later cards + Email/Chat/MD formatter
│   │   ├── TrustStrip.tsx            # Verified quote count + "How quotes are checked"
│   │   └── ThemeToggle.tsx           # Keyboard-accessible Light / Dark / System switch
│   └── lib/
│       ├── pipeline/                 # Pure verification engine (hygiene, smells, llm, verifier, questions, summary)
│       ├── supabase/                 # Opt-in auth/client/schema helpers (guest-safe when unconfigured)
│       ├── theme.ts                  # Theme storage + inline head init script
│       └── workspace-helpers.ts      # Highlight spans, audit sync, brief/question export formatters
├── supabase/migrations/              # Owner-only RLS schema for saved briefs
├── tests/verifier.test.ts            # 42 deterministic unit & contract tests
└── docs/                             # Architecture, decisions, known issues, UX specs, screenshots
```

---

## Run Locally

### Prerequisites
- Node.js 20+ and npm

### Setup & Commands

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). BriefReady works immediately in **Guest Mode**—even with no API keys set, deterministic offline analysis remains available.

### Verification Commands

```bash
npm run lint          # ESLint check
npx tsc --noEmit      # TypeScript strict check
npm test              # Node built-in test runner (node --test tests/*.test.ts — 42 tests)
npm run build         # Next.js production build
```

---

## Environment Variables

See [`.env.example`](./.env.example) for template values:

| Variable | Required | Default / Notes |
|---|---|---|
| `GEMINI_API_KEY` | Optional | Primary LLM ([Google AI Studio](https://aistudio.google.com/apikey)). Falls back to Groq/Offline if omitted or paused. |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` (leading/trailing quotes trimmed automatically). |
| `GROQ_API_KEY` | Optional | Secondary LLM ([Groq Console](https://console.groq.com/keys)). |
| `GROQ_MODEL` | Optional | Defaults to `openai/gpt-oss-120b`. |
| `ENABLE_QUESTION_POLISH` | Optional | Set `"true"` to enable opt-in question phrasing polish (off by default). |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Enables saved brief history when paired with key below. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Also reads `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` (note `.env.example` lists `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Apply [`001_briefs_rls.sql`](./supabase/migrations/001_briefs_rls.sql) on your Supabase project. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional | Enables distributed sliding-window rate limiting; falls back to in-memory limiter if omitted. |
| `RATE_LIMIT_HASH_SALT` | Optional | Salt for SHA-256 IP hashing. |
| `MAX_INPUT_CHARS` | Optional | Defaults to `10000`. |
| `RATE_LIMIT_MAX_REQUESTS` / `RATE_LIMIT_WINDOW_MS` | Optional | Defaults to `20` requests per `60000` ms. |

---

## Documentation Index

| Document | Purpose |
|---|---|
| [`docs/README.md`](./docs/README.md) | Documentation precedence, unchanging rules, build map, and plain-word glossary |
| [`docs/DECISIONS.md`](./docs/DECISIONS.md) | Decision log (`D-001`–`D-025`) with rejected alternatives and open decisions |
| [`docs/KNOWN_ISSUES.md`](./docs/KNOWN_ISSUES.md) | Issue registry, audit risks, fix order, and accepted limitations |
| [`docs/07_UX_SIMPLIFICATION_AND_THEMING.md`](./docs/07_UX_SIMPLIFICATION_AND_THEMING.md) | Plain-language label map, question rules, layout simplification, Light/Dark CSS tokens |
| [`docs/08_SUMMARY_SECTION.md`](./docs/08_SUMMARY_SECTION.md) | First-tab Summary spec (`SummaryModel`, text/Markdown templates, accessibility) |
| [`docs/a11y-audit.md`](./docs/a11y-audit.md) | Computed WCAG 2.2 AA contrast audit across Light & Dark themes |
| [`docs/PROGRESS.md`](./docs/PROGRESS.md) & [`docs/CHANGELOG.md`](./docs/CHANGELOG.md) | Phase tracker and chronological engineering changelog |

---

## Originality & Submission Declaration

- **Original Team Work:** BriefReady is the original work of **Team Loosers** (Solo Builder: **Jeetu Kumar**). All pipeline logic, mechanical quote verification, prompt contracts, workspace components, and test suites were written for this project, with standard frameworks and SDKs disclosed above (`Next.js`, `React`, `Tailwind CSS`, `Zod`, `@google/genai`, `groq-sdk`, `Supabase`, `lucide-react`, and optional `Upstash Redis`).
- **Synthetic Data Only:** All built-in quick samples, automated unit tests, and submission screenshots ([`docs/screenshots/`](./docs/screenshots)) use synthetic requests (`D-025`); no confidential or third-party client messages are stored in this repository.
- **Verified Claims Only:** Every feature, test result, and open issue reported in this README and the Round 2 submission pack reflects verified behavior observed directly in the repository without misrepresentation.
