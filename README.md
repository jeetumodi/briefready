# BriefReady — Project Brief Review

Turn one unstructured client message into an evidence-grounded, editable project brief and a ready-to-send client follow-up message — **without silent AI assumptions**.

- **Repository:** [github.com/jeetumodi/briefready](https://github.com/jeetumodi/briefready)
- **Team:** Loosers (Builder: Jeetu Kumar)
- **Mode:** Guest Mode works out of the box with zero login or database writes; optional Supabase Auth + Postgres history with Row-Level Security.
- **Live Demo:** Pending Vercel deployment *(see [Known Issues & Open Work](#known-issues--accepted-limitations))*

---

## Why BriefReady Exists

Freelancers and small product teams regularly receive requests like *"Build a modern website quickly"*. Page count, features, copy ownership, hosting, deadlines, budget, and acceptance criteria are left unstated. When tools silently guess missing specs, teams end up with scope creep and mismatched expectations.

BriefReady enforces a strict **Verify-Before-Write** boundary:

1. **AI proposes quotes; code verifies every word.** Every LLM-extracted claim is matched back to your pasted text (`exact -> normalized exact -> >= 0.92 token-window fuzzy with number/date/currency guard`).
2. **Unverified claims are discarded, never assumed.** Any quote that cannot be matched—or whose numbers, dates, or currencies differ—is rejected, counted transparently, and kept as **`To be confirmed`**.
3. **Deterministic assembly and plain-language review.** Brief sections, the 5-second Summary tab, and prioritized client questions are assembled by TypeScript templates from verified items alone, never free-form LLM prose.

---

## Architecture & Pipeline

Every `POST /api/analyze` call executes in deterministic sequence across [`src/app/api/analyze/route.ts`](./src/app/api/analyze/route.ts) and [`src/lib/pipeline/`](./src/lib/pipeline):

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
| **1. Input Hygiene** | [`hygiene.ts`](./src/lib/pipeline/hygiene.ts) | Normalizes line endings, enforces character cap (`DEFAULT_MAX_INPUT_CHARS = 10,000`), strips invisible Unicode tags (`U+E0000–U+E007F`), escapes & wraps text inside `<client_request>` boundaries. |
| **2. Rate Limiting** | [`rate-limit.ts`](./src/lib/pipeline/rate-limit.ts) | Hashes client IPs with SHA-256 (`RATE_LIMIT_HASH_SALT`) before storage. Uses Upstash Redis REST sliding window when configured; fails open with a one-time warning to `InMemoryRateLimiter`. |
| **3. Ambiguity Scan** | [`smell-scanner.ts`](./src/lib/pipeline/smell-scanner.ts) | Deterministic regex scan for vague adjectives/adverbs, comparatives, loopholes/hedges, totality terms, relative dates (`ASAP`, `next Friday`), and `deferred` delegations (`TBD`, `you decide`, `up to you`). Rules can only downgrade `Confirmed -> Unclear`. |
| **4. Structured Extraction & Failover** | [`llm-client.ts`](./src/lib/pipeline/llm-client.ts), [`circuit-breaker.ts`](./src/lib/pipeline/circuit-breaker.ts), [`catalog.ts`](./src/lib/pipeline/catalog.ts) | Prompts against the 23-decision catalog (`temperature: 0`, 1 JSON repair attempt, 1 transient retry, 60s circuit breaker after 3 failures): Gemini (`gemini-3.5-flash-lite`) -> Groq (`openai/gpt-oss-120b`) -> `deterministic-iso29148-v1` offline fallback. |
| **5. Span Verifier & Assembler** | [`span-verifier.ts`](./src/lib/pipeline/span-verifier.ts) | Maps normalized matches back to raw UTF-16 character offsets (safe with emojis/zero-width chars), enforces `>= 0.92` fuzzy similarity + critical number/date/currency match, logs discarded suggestions, detects conflicts, and computes `missing_decisions` deterministically from [`catalog.ts`](./src/lib/pipeline/catalog.ts). |
| **6. Questions & Summary** | [`questions.ts`](./src/lib/pipeline/questions.ts), [`summary.ts`](./src/lib/pipeline/summary.ts) | Deterministic question templates (`conflict > decision > smell > generic`), `Ask first <= 5 (+ 1 bundled scope-risk question)`, `Ask later <= 7`, `<= 25` words per regular question, `getReadinessVerdict`, plus pure `buildSummary`, `summaryToText`, and `summaryToMarkdown`. |

---

## Workspace Features

The workspace splits the **Original client message** (left pane) from 4 focused views (right pane), topped by a **Trust strip** and a slim one-line **Verdict bar** with one-click **`Copy questions`**:

- **Summary (Default First Tab — [`SummaryPanel.tsx`](./src/components/workspace/SummaryPanel.tsx)):**
  - **Verdict (`role="status"`):** `"Ready to start"`, `"Almost ready"`, `"Not ready yet"`, or short-text guidance (`"There isn't enough text to review yet..."`), plus inline conflict alerts and offline-mode notice.
  - **What the client asked for:** Confirmed primary deliverable (`D1`) and up to 3 supporting verified quotes (`D2`, `F1`, `L1`, or other confirmed spans).
  - **At a glance:** 3-column grid showing counts of the **8 canonical project areas** by worst status (`Confirmed`, `Unclear`, `Missing`), `"(changed by you)"` badges for user edits, `+N more` filter links, and keyboard-focused **`See all in Review →`**.
  - **Scope risks — not mentioned:** Surfaces unsettled `Hosting` (`T2`), `Revisions` (`R3`), `Support after launch` (`R4`), and `Text/copy` (`C1`).
  - **Ask these first:** Top 3 pre-checked urgent questions + **`Go to all questions`** focus link + copy actions (`Copy summary`, `Copy summary Markdown`, `Copy brief` with `aria-live="polite"` feedback).
- **Review ([`AuditPanel.tsx`](./src/components/workspace/AuditPanel.tsx)):**
  - Default **Simple** 8-area accordion sorted attention-first (`Unclear -> Missing -> Confirmed`) alongside a **Detailed** flat-list toggle, filter chips with one-line status explanations, clickable quotes highlighting exact spans in the source message, and **`Change status`** controls.
- **Brief ([`BriefEditor.tsx`](./src/components/workspace/BriefEditor.tsx)):**
  - Editable 8-domain brief where unresolved items stay locked to `To be confirmed`, **`Ask about this`** links on unresolved rows jump directly to the relevant follow-up question, explicit **`User-added`** promotion + **`Restore original`**, Deliverables checklist (`(TBC)` prefixes on unclear items), and Markdown / Plain-text export.
- **Questions ([`QuestionsPanel.tsx`](./src/components/workspace/QuestionsPanel.tsx)):**
  - Pre-checked **Ask first** items above a collapsed, unchecked **Ask later** drawer, compact editable cards with collapsed **`Why?`** rationale disclosures and **`…`** overflow menu (`Move to Ask later` / `Move to Ask first`, `Remove`), segmented **Email / Chat / MD** copy formats, collapsible **Preview of message**, and a friendly intro greeting.
- **Accessible Flat Design & Light/Dark Theme ([`a11y-audit.md`](./docs/a11y-audit.md), [`ThemeToggle.tsx`](./src/components/workspace/ThemeToggle.tsx)):**
  - Zero gradients, shadows, or backdrop blur; `Light | Dark | System` CSS-variable theming with flash-free `<head>` init (`THEME_INIT_SCRIPT`), dual-coded status badges (Lucide icon + text label) and underlines (`solid` vs `dashed`), and `>= 4.5:1` text / `>= 3.0:1` UI contrast verified in [`tests/verifier.test.ts`](./tests/verifier.test.ts).

---

## Status of Named Improvements

Tracked in [`docs/PROGRESS.md`](./docs/PROGRESS.md) and [`docs/00_PLAN_AND_GAPS.md`](./docs/00_PLAN_AND_GAPS.md):

| Improvement | Current Implementation Status |
|---|---|
| **I1 — Verify-Before-Write** | Core complete: exact/normalized/fuzzy (`>= 0.92` + critical token check) quote verifier, discarded-claim tracking, Trust strip, Mode banner, pure Summary & Brief templates. *Pending: 20-request golden benchmark measurement (`T8`).* |
| **I2 — Ambiguity & Conflict Engine** | Core rules active: vague terms, hedges, totality, relative dates (`ASAP`), `deferred` lexicon (`TBD`, `you decide`), and `conflict_quotes` verification (`T3` / deeper rule expansion planned). |
| **I3 — Client-Reply Loop** | `SummaryModel.sinceReply` and `Since last time` UI block implemented; multi-source A/B verification tested in `span-verifier.ts`. *Pending: Source-B reply paste flow and interactive change log (`T7`).* |

---

## Key Architectural Decisions

Summarized from [`docs/DECISIONS.md`](./docs/DECISIONS.md):

- **LLMs propose; code verifies (`D-001`, `D-002`, `D-003`):** AI never authors free-form brief or summary prose; unresolved items from the 23-decision catalog stay `Missing` / `To be confirmed`.
- **Monotonic safety (`D-004`):** Deterministic ambiguity rules and `deferred` detectors can only downgrade `Confirmed -> Unclear`, never upgrade ungrounded text.
- **Free-tier resilience (`D-005`, `D-009`, `D-010`, `D-011`):** Gemini -> Groq -> Offline fallback with `temperature: 0`, circuit breaker, Guest Mode first, metadata-only server logs, optional Upstash Redis rate limiting, and opt-in Supabase RLS (`supabase/migrations/001_briefs_rls.sql`).
- **Simple-first UX (`D-012`–`D-018`, `D-020`):** Keep `Confirmed` / `Unclear` / `Missing` with one-line meanings, remove internal UI acronyms (`P1`, `P2`, `RLS`, `LLM`, `ISO`), show a readiness verdict instead of fake percentages, cap default `Ask first` questions at `5` (+ `1` bundled scope-risk question), and reserve monospace strictly for client quotes.

---

## Known Issues & Accepted Limitations

Tracked in [`docs/KNOWN_ISSUES.md`](./docs/KNOWN_ISSUES.md):

### Resolved in Current Codebase
- `KI-01`–`KI-10` (question templates for `"pages TBD"` / `"ASAP"`, `deferred` tag, Ask-first caps + collapsed Ask-later, split Content question, typographic quotes `“ ”`, jargon removal, 8-area Review accordion, Light/Dark/System theme, Summary first tab, compact cards, sans labels): implemented and covered in [`tests/verifier.test.ts`](./tests/verifier.test.ts) (Tests 19–20, 31–40).
- `KI-12`, `KI-16`, `KI-17` (hashed Upstash Redis limiter with in-memory fallback, raw UTF-16 offset preservation with emoji/zero-width chars, `>= 0.92` fuzzy token/number guard, deterministic catalog `Missing` logic): implemented and covered in Tests 8–18, 27–30.

### Open Work & Verification Pending
- **Deployment & Build (`KI-11`):** Live Vercel deployment URL is not yet linked. On the current Windows host, `npm run build` (`Next.js 16.5.0` Turbopack) hits a local loopback socket restriction (`connect EACCES 127.0.0.1` in PostCSS worker startup on `globals.css`); `eslint`, `tsc --noEmit`, and all 42 `node --test` unit tests pass.
- **Validation & Evidence (`KI-13`, `KI-15`, `KI-20`, `KI-21`):** 20-request golden benchmark (`T8`), red-team harness, user feedback sessions (`0/8` logged), external citations for Round-1 industry figures, and live browser screen-reader verification remain open. Contrast pairs in both themes are verified mathematically in [`docs/a11y-audit.md`](./docs/a11y-audit.md) (Test 36).

### Accepted Product Limitations
- **English-first:** Non-English and code-switched (e.g., Hinglish) requests are untested and may yield incomplete extraction or false confidence (`KI-19`).
- **Input character cap:** Default `10,000` characters via `MAX_INPUT_CHARS` (`8,000` target noted in `D-023` — configurable via env). Long threads must be split manually; text is never silently truncated.
- **Free AI tier confidentiality:** Do not paste confidential or personally identifiable client data. A dismissible privacy warning is shown above the source pane, and server logs omit raw text and raw IPs.
- **Offline mode behavior:** Deterministic fallback matches literal patterns and smells only, resulting in more `Missing` items than Gemini/Groq runs.
- **Copy-paste workflow:** No direct email, Slack, Jira, or PDF/DOCX integrations by design.
- **Guest Mode persistence:** Guests have zero database writes; saving brief history requires signing in with Supabase.
- **Catalog scope & relative dates:** The 23-decision catalog targets web/app builds, and relative dates (`"ASAP"`, `"next week"`) are flagged `Unclear` with date questions rather than calculated into calendar dates.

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
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Also reads `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` (note `.env.example` uses `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Apply [`supabase/migrations/001_briefs_rls.sql`](./supabase/migrations/001_briefs_rls.sql) on your Supabase project. |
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
