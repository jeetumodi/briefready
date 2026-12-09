# BriefReady — Decision Log

> **Doc set v2.0** · Updated 2026-12-09. Format: Context -> Decision -> Alternatives rejected -> Consequences. Status: **Accepted**, **Proposed** (needs confirmation), **Superseded**.
> Rule: never edit history. If a decision changes, add a new entry and mark the old one Superseded.

## Index

| ID | Decision | Status |
|---|---|---|
| D-001 | LLM proposes, code verifies (Verify-Before-Write) | Accepted |
| D-002 | Brief and summary assembled by code, not an LLM | Accepted |
| D-003 | "Missing" computed from a decision catalog | Accepted |
| D-004 | Deterministic detectors can only downgrade | Accepted |
| D-005 | Free-tier models with a fallback chain and offline mode | Accepted |
| D-006 | Offsets always point into the raw text | Accepted |
| D-007 | Fuzzy matching: 0.92 similarity plus a number guard | Accepted |
| D-008 | Eight domains | Proposed (names to confirm in audit) |
| D-009 | Guest-first, optional Supabase sign-in with RLS | Accepted |
| D-010 | No logging of raw text, privacy banner | Accepted |
| D-011 | Rate limit: Upstash if configured, in-memory fallback | Proposed |
| D-012 | Flat editorial design with dual-coded status | Accepted |
| D-013 | Keep Confirmed / Unclear / Missing, add plain subtitles | Accepted |
| D-014 | Questions from deterministic templates; LLM polish optional | Accepted |
| D-015 | Ask first <= 5 + one bundled scope-risk question | Accepted |
| D-016 | New `deferred` tag for "TBD" and "you decide" | Accepted |
| D-017 | Summary is the first tab, built from templates | Accepted |
| D-018 | Light / Dark / System theme with CSS variables | Accepted |
| D-019 | Client-Reply Loop as Improvement 3 (copy and paste only) | Accepted |
| D-020 | Readiness verdict instead of a percentage score | Accepted |
| D-021 | The three named improvements | Proposed (match Round 1 PPT) |
| D-022 | Stack: Next.js, Vercel Hobby, Supabase, Zod, Vitest | Accepted |
| D-023 | 8,000-character input cap, no silent truncation | Accepted |
| D-024 | Build process: audit first, one task per prompt, reviewed commits | Accepted |
| D-025 | Synthetic data only | Accepted |

---

## D-001 — LLM proposes, code verifies
- **Context:** The problem statement forbids silently invented assumptions. LLMs paraphrase and hallucinate.
- **Decision:** The model returns quotes. Code matches each quote against the pasted text (exact -> normalized -> fuzzy), replaces it with the real source substring, and discards anything it can't find.
- **Rejected:** Trusting model output with a prompt warning (not enforceable). Asking a second model to check the first (still probabilistic).
- **Consequences:** Zero displayed fabrication is measurable. Some valid items get discarded when the model paraphrases, so recall depends on prompt quality. Discards are counted and shown plainly.
- **Refs:** 01 §4, KI-16.

## D-002 — Brief and summary assembled by code
- **Context:** An LLM-written brief or summary could add details that sound right but weren't said.
- **Decision:** Brief, checklist, summary and question phrasing use fixed templates over verified items.
- **Rejected:** LLM-written summary paragraph (friendlier, but could invent). A "polish" pass over the brief.
- **Consequences:** Output is slightly less fluent but fully traceable. Optional LLM polish exists only for question tone and is off by default (D-014).
- **Refs:** 01 §7, 08.

## D-003 — "Missing" computed from a decision catalog
- **Context:** Asking a model "what's missing?" invites invention and varies between runs.
- **Decision:** A fixed catalog of 23 decisions across 8 domains. A decision with no verified quote is Missing. The domain badge shows its worst status.
- **Rejected:** Free-form model list of gaps. A shorter catalog (less useful to freelancers).
- **Consequences:** Stable, explainable, testable. The catalog is opinionated, but it is data and easy to extend.
- **Refs:** 01 §2.

## D-004 — Deterministic detectors can only downgrade
- **Context:** Vague words, hedges, relative dates and contradictions must not be argued away by a model.
- **Decision:** Code findings can move Confirmed -> Unclear. They never move anything up. The model cannot override them.
- **Rejected:** Letting the model decide final status.
- **Consequences:** Safety only moves in one direction. Some clear text may be over-flagged, and users can change a status (it is then labelled "changed by you").
- **Refs:** 01 §5.

## D-005 — Free-tier models, fallback chain, offline mode
- **Context:** Zero budget. Live demos fail when quotas run out.
- **Decision:** Gemini 2.5 Flash -> Groq -> offline rule-based mode, with `temperature: 0`, timeouts, one repair attempt and a circuit breaker. The UI shows which mode ran.
- **Rejected:** A single paid provider. Hiding the mode from the user.
- **Consequences:** The demo always returns something verified. Offline results are simpler. Free-tier terms limit what users should paste (see D-010).
- **Refs:** 01 §9, KI-18.

## D-006 — Offsets point into the raw text
- **Context:** Highlights must match exactly what the user pasted, including odd whitespace, emoji and zero-width characters.
- **Decision:** Matching may use a normalized copy, but results are mapped back through an index map to raw offsets.
- **Rejected:** Highlighting on the normalized copy (visibly wrong spans).
- **Consequences:** More verifier code and tests (emoji, zero-width cases).
- **Refs:** 01 §4, KI-16.

## D-007 — Fuzzy match threshold and number guard
- **Context:** Models sometimes drop a word or change spacing. They also change numbers.
- **Decision:** Accept a fuzzy match only at >= 0.92 token similarity **and** if every number, date and currency token in the quote also appears in the matched span.
- **Rejected:** Lower thresholds (risk of false matches). Exact-only (too many discards).
- **Consequences:** "5 pages" can never become "6 pages". The threshold is tunable on the benchmark.
- **Refs:** 01 §4, 05 §1.

## D-008 — Eight domains
- **Decision:** deliverables, features, content, audience & style, technical, timeline, budget, responsibilities & acceptance.
- **Status:** **Proposed.** The repo already has 8 domains from Round 1. The audit must map names so the docs and code agree.
- **Consequences:** Rename or map, don't rebuild.

## D-009 — Guest-first with optional sign-in
- **Decision:** No login needed to use the product. Sign-in (Supabase) only saves history, with row-level security (`user_id = auth.uid()`).
- **Rejected:** Mandatory accounts (friction for judges and first-time users).
- **Consequences:** Guests have no history. Saved data needs a clear privacy statement.

## D-010 — No logging of raw text, privacy banner
- **Decision:** Servers log metadata only (length, provider, latency, counts). A banner warns that free AI tiers shouldn't receive confidential client data.
- **Consequences:** Harder debugging. Use synthetic repro cases instead.
- **Refs:** KI-18.

## D-011 — Rate limiting
- **Context:** In-memory counters reset on serverless cold starts.
- **Decision:** Use Upstash Redis (free tier) when its env vars exist. Otherwise fall back to in-memory with a startup warning. Hash IPs.
- **Status:** Proposed (depends on adopting Upstash).
- **Refs:** KI-12.

## D-012 — Flat editorial design, dual-coded status
- **Decision:** No gradients, shadows or blur. 1px borders. Every status has an icon, a text label and a distinct underline style (solid vs dashed).
- **Rejected:** Color-only status. Decorative styling.
- **Consequences:** Meets WCAG 2.2 AA intent. Calm, document-like look.
- **Refs:** 03.

## D-013 — Keep the three status words, add plain subtitles
- **Context:** The organizer's brief names Confirmed / Unclear / Missing. Users found the surrounding jargon hard.
- **Decision:** Keep the three words everywhere. Add one-line meanings ("Confirmed — the client clearly said this"). Remove other jargon (P1/P2, "Three-State Audit", "Verify-Before-Write" in the UI).
- **Refs:** 07 §2, KI-04.

## D-014 — Deterministic question templates
- **Decision:** Questions come from templates keyed by decision ID or smell, filled with the quote. Template priority: conflict > decision-specific > smell > generic. An optional LLM pass may adjust tone only, and is off by default.
- **Rejected:** Free-form LLM questions (can add requirements). The old generic-first order (caused KI-01).
- **Refs:** 01 §6, 02 §3.

## D-015 — Ask first <= 5, one bundled scope-risk question
- **Context:** 12 pre-checked questions overwhelm clients. Builders already hesitate to ask. Overruns often come from hosting, revisions and support.
- **Decision:** "Ask first" shows at most 5 questions, pre-checked, plus one "Before we start" question that bundles hosting/domain, revision rounds and support after launch. "Ask later" holds up to 7, collapsed and unchecked. Each question <= 25 words.
- **Rejected:** Sending all questions by default. Making hosting/revisions each a separate P1.
- **Consequences:** Short, sendable message. Some P2 items need a second round.
- **Refs:** 07 §3.

## D-016 — `deferred` tag
- **Context:** "Pages TBD" and "you decide" are decisions pushed away, and the second one silently shifts risk to the builder.
- **Decision:** Detect them by lexicon, mark Unclear, and ask a decision-specific question ("How many pages?").
- **Refs:** 01 §5, KI-01.

## D-017 — Summary is the first tab
- **Decision:** Tabs: Summary | Review | Brief | Questions. Summary shows verdict, what was asked for, counts of areas, scope risks, top questions and a trust line. Built from templates only.
- **Rejected:** A large card above the tabs (duplicated content). An LLM-written overview (D-002).
- **Refs:** 08.

## D-018 — Light / Dark / System theme
- **Decision:** CSS variables on `:root` and `.dark`. Toggle stored in `localStorage` with try/catch. An inline head script prevents a flash. No theme library unless needed.
- **Supersedes:** The earlier line in `03` that dark mode is out of scope.
- **Consequences:** Every component must use variables. Both themes need contrast checks.
- **Refs:** 07 §5, KI-06.

## D-019 — Client-Reply Loop (Improvement 3)
- **Decision:** The user pastes the client's reply as Source B. Items can resolve with verified quotes from B. Contradictions become conflicts. A change log shows what moved.
- **Rejected:** Email or Slack integrations (the brief says none are required, and they raise privacy and scope).
- **Refs:** 01 §8.

## D-020 — Verdict, not a score
- **Decision:** Ready / Almost ready / Not ready, from open Ask-first counts. No percentage.
- **Rejected:** "72% ready" (false precision, easy to game and misread).
- **Refs:** 08 §3.

## D-021 — The three named improvements
- **Decision:** (1) Verify-Before-Write with a visible trust line, (2) Ambiguity & Conflict Engine, (3) Client-Reply Loop.
- **Status:** **Proposed.** Round 2 awards points for "the three improvements you named". If Round 1 already named others, rename these to match, and record that here.
- **Refs:** 00 §2.

## D-022 — Stack
- **Decision:** Next.js (App Router) on Vercel Hobby, Supabase (auth and history), Zod (contracts), Vitest, Tailwind, lucide-react.
- **Consequences:** Free, quick to deploy. Serverless limits apply (D-011). Disclose scaffolds and templates.

## D-023 — Input cap
- **Decision:** 8,000 characters with a visible counter and a clear message. Never truncate silently.
- **Consequences:** Very long chat exports need splitting.

## D-024 — Build process
- **Decision:** Read-only audit first. One task per prompt. Review each diff. Run lint, build and tests before every commit. Meaningful commit messages, no force-pushing history.
- **Why:** Judges can inspect commit history against the build window. Large one-shot agent prompts produce unreviewable changes.
- **Refs:** 04.

## D-025 — Synthetic data only
- **Decision:** Samples, benchmark and test requests are written by the team. No real client text in the repo or in tests.
- **Why:** Privacy and licensing. Judges may read the repo.

---

## Open decisions (need an answer)

| # | Question | Needed by | Owner |
|---|---|---|---|
| O-1 | Final names of the 8 domains (map to existing schema) | After audit | Jeetu |
| O-2 | Do the Round 1 PPT's improvements match D-021? | Before the next tracker update | Team |
| O-3 | Adopt Upstash, or keep in-memory and disclose? | Before deploy | Jeetu |
| O-4 | Which Groq model, and is it still free? | Before deploy | Jeetu |
| O-5 | Language support: English only, or Hindi/Hinglish notice? | Before the benchmark | Team |
| O-6 | Are any Round 1 statistics missing a citable source? | Before README | Team |

## Considered and rejected (summary)
LLM-written brief or summary · percentage readiness score · Gmail/Slack integrations · mandatory accounts · logging raw requests for debugging · color-only status · pre-checking every generated question · letting the model set final status.
