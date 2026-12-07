# BriefReady — Project Progress Tracker

**Team:** Loosers | **Builder:** Jeetu Kumar | **Current Stage:** Round 2 — The Build

## Round 1: The Plan (Completed)
- [x] Problem definition, empirical evidence, and target user analysis
- [x] 3-layer Verify-Before-Write architecture & 8-domain schema
- [x] Responsible design (WCAG 2.2 AA, OWASP LLM 2025, RLS privacy)
- [x] Round 1 PPT submitted

## Round 2: The Build (Active MVP)
### Phase A: Core Verification Backend
- [x] `src/lib/pipeline/hygiene.ts` — Input cap, Unicode tag strip, XML delimiters
- [x] `src/lib/pipeline/smell-scanner.ts` — ISO 29148 vague-term regex lexicon
- [x] `src/lib/pipeline/schema.ts` — Zod contracts for 8 domains + brief output
- [x] `src/lib/pipeline/llm-client.ts` — Free Gemini 2.5 Flash + Groq fallback + offline deterministic fallback
- [x] `src/lib/pipeline/span-verifier.ts` — Mechanical exact-first / fuzzy-fallback verifier + deterministic brief assembler
- [x] `src/app/api/analyze/route.ts` — End-to-end API route + `src/lib/pipeline/rate-limit.ts` sliding-window limiter

### Phase B: Flat Split-Pane Workspace UI
- [x] `SourcePane` — Persistent original text + click-to-highlight spans + free-tier privacy banner
- [x] `AuditPanel` — Confirmed / Unclear / Missing filterable list with dual-coded badges & inline reclassification
- [x] `BriefEditor` — Confirmed-only inline-editable 8-domain brief & deliverables checklist + Markdown/Text Copy
- [x] `QuestionsPanel` — P1/P2 prioritized client questions + one-click Copy (Email/Chat/MD)
- [x] Built-in 3 synthetic sample requests (`src/lib/pipeline/samples.ts`) for instant judge testing

### Phase C: Optional Auth & Validation
- [x] Supabase Auth (Guest mode default + Sign-in to save history with RLS via `supabase/migrations/001_briefs_rls.sql`, `src/proxy.ts`, `/api/briefs`, and `AuthHistoryBar`)
- [x] Unit tests for `span-verifier.ts`, `smell-scanner.ts`, `hygiene.ts`, `llm-client.ts`, `rate-limit.ts`, `workspace-helpers.ts`, and Supabase schemas (`tests/verifier.test.ts` — 9/9 passing via `npm test`)
- [ ] Deploy to Vercel Hobby (Free) & run 5–8 user feedback sessions

## Round 3: The Finish (Upcoming)
- [ ] 20-request golden benchmark (Target: >=95% exact quote verification, 0% silent fabrication)
- [ ] Adversarial red-team tests (prompt injections, typos, empty/huge inputs)
- [x] Offline deterministic fallback mode if free API quotas are hit during live demo (implemented in `llm-client.ts` + tested)
- [ ] Full WCAG 2.2 AA keyboard + contrast audit