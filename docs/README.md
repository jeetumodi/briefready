# BriefReady — Documentation Index

> **Doc set v2.0** · Updated 2026-12-09 · Team Loosers · Builder: Jeetu Kumar

BriefReady turns one pasted client request into an editable brief that separates **Confirmed**, **Unclear** and **Missing** details, quotes the original wording, and lists questions to send back. It never presents an assumption as a fact.

## 1. The doc set

| File | What it answers | Use it when |
|---|---|---|
| `README.md` (this file) | What exists, which doc wins, vocabulary, history | Starting out, or settling a conflict |
| `DECISIONS.md` | Every important decision, with why, alternatives and consequences | Someone asks "why did we do it this way?" |
| `KNOWN_ISSUES.md` | Current problems, risks and accepted limitations | Planning work, preparing the demo, writing limitations |
| `00_PLAN_AND_GAPS.md` | Scoring map, the three named improvements, priority order | Planning, updating the progress tracker |
| `01_PIPELINE_LOGIC.md` | Data model, catalog, verifier, detectors, questions, assembler, reliability, security | Writing or reviewing backend code |
| `02_LLM_PROMPTS.md` | Model prompts, question templates, injection test cases | Editing prompts or templates |
| `03_DESIGN_SYSTEM.md` | Visual rules, tokens (light), components, accessibility | Building or reviewing UI |
| `04_AGENT_BUILD_PROMPT.md` | Master prompt and tasks T1–T9 (+T4b, T5b, T5c) | Driving the coding agent |
| `05_TESTING_AND_FEEDBACK.md` | Benchmark, red-team cases, feedback sessions, accessibility audit | Testing and collecting evidence |
| `06_SUBMISSION_DOCS.md` | Templates for README, architecture, AI disclosure, contributions, deck | Preparing a submission |
| `07_UX_SIMPLIFICATION_AND_THEMING.md` | Plain-language map, question fixes, simple-first layout, dark/light theme, goal traceability | UI wording, layout, theme |
| `08_SUMMARY_SECTION.md` | Summary tab: content, rules, data model, tests | Building the Summary |

## 2. Precedence (when two docs disagree)

1. **Problem statement** (organizer's brief) and **judging criteria** beat everything. The words Confirmed / Unclear / Missing and "To be confirmed" are fixed.
2. **`DECISIONS.md`** records the intent. If a spec contradicts a decision, fix the spec or log a new decision.
3. **Pipeline behavior** -> `01` (and `02` for prompts/templates). **Layout, labels, theme, summary** -> `07` and `08`, which override `03` where they differ. `03` remains the source for tokens' light values, type scale and component accessibility rules.
4. **Tests and acceptance checklists** (`05`, `07` §7, `08` §8) define "done".
5. **Code beats docs only temporarily.** If the code is right and the doc is wrong, update the doc in the same commit.

## 3. Product rules that never change
1. Any text shown as Confirmed is a **verbatim substring** of the pasted text, verified by code.
2. Unresolved items say **To be confirmed**. No guessing.
3. The model **proposes**; deterministic code **verifies and decides**. Rules can only downgrade a claim, never upgrade it.
4. The brief and summary are **assembled by code** from verified items, not written by a model.
5. Raw client text is **never logged**. Samples and tests use synthetic data only.
6. Every status is shown with an **icon, a text label and a distinct underline style**, never color alone.
7. Everything works in **light and dark**, by **keyboard**, and at **320px**.

## 4. Build map

| Task | What | Doc | Status |
|---|---|---|---|
| Audit | Read-only comparison of code vs spec | 04 | Not started |
| T1 | Decision catalog + deterministic Missing | 01 §2 | Not started |
| T2 | Verifier hardening | 01 §4 | Not started |
| T4 | Questions + brief assembler | 01 §6–7 | Not started |
| T4b | Question-logic fixes, `deferred`, verdict | 07 §3 | Not started |
| T5 | UI tokens, a11y, responsive | 03 | Not started |
| T5b | Light/Dark/System theme | 07 §5 | Not started |
| T5c | Summary tab + simple-first UI | 07 §4, 08 | Not started |
| T6 | Reliability: rate limit, breaker, health | 01 §9 | Not started |
| — | Deploy to Vercel + 5–8 feedback sessions | 05 §4 | Not started |
| T3 | Ambiguity & Conflict Engine (Improvement 2) | 01 §5 | Not started |
| T7 | Client-Reply Loop (Improvement 3) | 01 §8 | Not started |
| T8 | Benchmark + red-team scripts | 05 | Not started |
| T9 | README, architecture, disclosure, contributions | 06 | Not started |

Update this table in the same commit that finishes a task. (Items already built before v2 are listed in the progress tracker, `progress.md`.)

## 5. Glossary (plain words)

| Term | Meaning |
|---|---|
| **Confirmed** | The client clearly said it. Shown with the quote |
| **Unclear** | The client said something, but it could be read more than one way (vague, hedged, relative date, deferred, conflicting) |
| **Missing** | Not mentioned. No quote exists |
| **To be confirmed** | How the brief shows anything that is Unclear or Missing |
| **Verified quote** | A quote the code found in the pasted text and replaced with the exact source substring |
| **Discarded suggestion** | An AI suggestion whose quote could not be found in the text. Counted, never shown as fact |
| **Decision catalog** | The fixed list of 23 things a project needs settled (what, how many, who supplies content, deadline, budget, done...) |
| **Area / domain** | One of the 8 groups the decisions belong to |
| **Ask first / Ask later** | The two question groups (internal P1 / P2) |
| **Deferred** | The client pushed the decision off or onto the builder ("TBD", "you decide") |
| **Scope risk** | Something often left out that causes extra work later: hosting, revisions, copy, support |
| **Verdict** | Ready to start / Almost ready / Not ready yet, from the number of open Ask-first items |
| **Offline mode** | Rule-based analysis used when AI providers are unavailable. Simpler, still verified |
| **Client-Reply Loop** | Pasting the client's answer so open items can resolve, with a change log |

## 6. Keeping docs honest
- One task = one commit that includes its doc updates (status tables, decisions, issues).
- When a decision changes, add a new entry in `DECISIONS.md` (supersede, don't delete).
- When an issue is fixed, mark it Fixed with the commit link. Don't delete it.
- Numbers (benchmark, feedback, statistics) go into docs only after they are measured or sourced.
- Disclose templates and AI tools in `AI_DISCLOSURE.md` (see `06`).

## 7. Version history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-09 | First doc set: plan, pipeline, prompts, design system, agent prompt, testing, submission templates |
| 1.1 | 2026-12-09 | Added UX simplification + theming (`07`) after the first UI review |
| 1.2 | 2026-12-09 | Added Summary section (`08`) |
| **2.0** | 2026-12-09 | Reconciled all docs (question rules, layout, dark mode, task order), added this index, `DECISIONS.md` and `KNOWN_ISSUES.md`, version stamps |
