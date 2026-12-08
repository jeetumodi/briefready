# Master Build Prompt (paste into Cursor / Claude Code / Copilot agent)

```text
You are a senior full-stack engineer working inside the existing BriefReady repo (Next.js App Router, TypeScript, Tailwind, Zod, Supabase, Vitest). Read these files first and treat them as the spec:
- docs/00_PLAN_AND_GAPS.md
- docs/01_PIPELINE_LOGIC.md
- docs/02_LLM_PROMPTS.md
- docs/03_DESIGN_SYSTEM.md

PRODUCT RULE (never violate): BriefReady must never present an assumption as a fact. Any text in a Confirmed field must be a verbatim substring of the user's pasted text, verified in code. Unresolved items say "To be confirmed".

DO NOT: rewrite working modules from scratch, add dependencies without need, log raw user text, use dangerouslySetInnerHTML, or change passing test behavior without updating tests.

WORK IN SMALL COMMITS. After each task run `npm run lint && npm run build && npm test`. Commit with a meaningful message (e.g. "feat(pipeline): decision catalog + deterministic missing logic"). Stop and report if a task needs a decision I haven't given.

TASKS (in order)

T1. Decision catalog
- Add src/lib/pipeline/catalog.ts with the decision catalog from 01_PIPELINE_LOGIC.md §2 (id, domain, label, description, priority).
- Update schema.ts: LLM output = {decisions[], extra_items[]} per 02_LLM_PROMPTS.md. Keep the 8-domain Zod contract; rename domains only if needed to match the doc.
- Update llm-client.ts prompt to the system prompt in 02_LLM_PROMPTS.md. Keep Gemini -> Groq -> offline chain, temperature 0, JSON schema mode, 20s timeout, one repair attempt.
- Compute Missing deterministically: any catalog decision without a verified quote is Missing.
- Tests: catalog completeness, missing logic, injection case.

T2. Verifier hardening
- Implement exact -> normalized (with offset map to RAW text) -> fuzzy (>=0.92 token similarity AND all numbers/dates/currency tokens present) per §4.
- Replace the LLM quote with the source substring. Reject <3 or >300 chars. Return {verified, discarded, stats}.
- Tests: curly quotes, double spaces, line breaks, truncated quote, paraphrase rejected, changed number rejected, empty quote, duplicate span.

T3. Ambiguity & Conflict Engine (Improvement 2)
- Move the lexicon to src/lib/pipeline/lexicon.json (vague, hedge, relative_date, unquantified).
- Implement detectors and the contradiction rule in §5. Deterministic findings can only DOWNGRADE (confirmed -> unclear), never upgrade.
- Add negation guard ("no rush", "not modern").
- Tests: >= 25 labelled sentences covering each detector, plus false-positive cases.

T4. Questions & brief assembler
- Template-based questions per 02_LLM_PROMPTS.md §3 with P1/P2 rules and caps (P1<=6, total<=12). Optional LLM polish behind a flag, off by default.
- Brief assembler per §7: confirmed = quote + source tag, unclear/missing = "To be confirmed". Header disclaimer. Readiness summary ("5 of 8 domains confirmed. 4 P1 questions open").
- User edits stay; "User-added" tag if a user promotes an unclear/missing item to confirmed.

T5. UI updates per 03_DESIGN_SYSTEM.md
- Add TrustStrip, ModeBanner, token changes (darker underline colors, dashed underline for Unclear), highlights as focusable buttons with aria-labels, aria-live for status and copy toasts, responsive tabs below 1024px, empty state with counter and 3 samples.
- Do not change the flat visual language. No shadows or gradients.

T6. Reliability
- Replace in-memory rate-limit with Upstash Redis (@upstash/ratelimit) if UPSTASH_REDIS_REST_URL/TOKEN exist; otherwise keep in-memory and log a startup warning. Hash the IP. Never store request text.
- Circuit breaker per provider (skip for 60s after 3 failures). Surface mode in the UI.
- Add GET /api/health returning {ok, providers:{gemini,groq}, mode} with no secrets.

T7. Client-Reply Loop (Improvement 3)
- Extend the data model with sources[] (A request, B reply) and revisions[]. Add the ReplyBox and the Request|Reply tabs in SourcePane. Run pipeline with both sources; each quote must carry sourceId and be verified against its own source.
- Resolution rules per §8, change log UI, persist in Supabase (migration 002 with RLS user_id = auth.uid()).
- Tests: reply resolves D2; reply contradicts request -> conflict; vague reply stays Unclear.

T8. Benchmark & red team scripts
- scripts/bench.ts: run tests/golden/*.json (20 synthetic requests with labelled expected decisions), compute verified_quote_rate, fabrication_rate, smell recall, missing precision/recall, and write docs/benchmark-results.md.
- tests/redteam.test.ts: the 6 injection/robustness cases from 02_LLM_PROMPTS.md §4 plus empty, whitespace-only, 50k chars, emoji, RTL text.
- Add `npm run bench`.

T9. Docs
- Generate README.md (what/why, live link placeholder, setup, env vars, architecture diagram in Mermaid, tech decisions, models/APIs/libs table, limitations), ARCHITECTURE.md, AI_DISCLOSURE.md, CONTRIBUTIONS.md from docs/06_SUBMISSION_DOCS.md templates. Leave clearly marked placeholders for human-only facts (names, links, feedback numbers).

ACCEPTANCE CRITERIA
- `npm run build` and `npm test` pass; no new lint errors.
- On the 3 samples: every Confirmed quote is a substring of the input; deterministic Missing list is stable between runs.
- With the LLM mocked to return a fabricated quote, it is discarded and counted, never shown.
- With both API keys removed, the app still returns a verified (simpler) result in offline mode.
- Keyboard-only run: paste -> analyze -> select highlight -> copy questions works.

At the end of each task, print: files changed, tests added, anything you were unsure about.
```

## How to use it
- Run it one task at a time ("Do T1 only"), review the diff, then continue. Large single-shot prompts produce sloppy changes.
- Keep every commit meaningful. Commit history is part of the judging evidence.
