# BriefReady — Pipeline Logic Specification

Principle: **the LLM proposes, deterministic code disposes.** Nothing reaches the brief unless code has verified it against the source text.

## 1. Data model

```ts
type Status = "confirmed" | "unclear" | "missing";
type Domain =
  | "deliverables" | "features" | "content" | "audience_style"
  | "technical" | "timeline" | "budget" | "responsibilities_acceptance";

interface Source { id: "A" | "B"; label: "Request" | "Client reply"; text: string }

interface Claim {
  id: string;
  domain: Domain;
  decisionId?: string;          // from the catalog in §2
  status: Status;
  quote?: string;               // ALWAYS a substring copied from the source, never the LLM's string
  sourceId?: "A" | "B";
  start?: number; end?: number; // offsets into the ORIGINAL (un-normalized) source
  matchType?: "exact" | "normalized" | "fuzzy";
  smellTags: string[];          // vague | hedge | relative_date | unquantified | conflict
  reason: string;               // short, factual, shown in the audit panel
  userOverridden?: boolean;     // manual reclassification in the UI
}

interface AnalysisResult {
  claims: Claim[];
  discarded: { quote: string; why: string }[];   // unverifiable LLM output, counted, not shown as facts
  stats: { verified: number; discarded: number; exact: number; fuzzy: number; provider: string };
  questions: Question[];
}
```

## 2. Decision catalog (drives "Missing")

"Missing" is **computed by code** from a fixed catalog, not guessed by the model. For each decision the LLM returns `settled` plus a quote. The quote is verified. If it fails, the decision is treated as not settled.

| Domain | Decision ID | Decision | Priority |
|---|---|---|---|
| deliverables | D1 | What is being built (type of thing) | P1 |
| deliverables | D2 | Quantity / size (pages, screens, items) | P1 |
| deliverables | D3 | Delivery format / handover | P2 |
| features | F1 | Core features / functions | P1 |
| features | F2 | Third-party integrations / payments | P2 |
| features | F3 | Accounts, roles, admin | P2 |
| content | C1 | Who supplies text/copy | P1 |
| content | C2 | Who supplies images / brand assets | P2 |
| content | C3 | Languages | P2 |
| audience_style | A1 | Target audience | P2 |
| audience_style | A2 | Style references / brand look | P2 |
| audience_style | A3 | Devices / browsers | P2 |
| technical | T1 | Platform / stack constraints | P2 |
| technical | T2 | Hosting / domain | P2 |
| technical | T3 | Existing system to extend | P2 |
| timeline | L1 | Deadline (a concrete date) | P1 |
| timeline | L2 | Milestones / review points | P2 |
| budget | B1 | Budget or rate | P1 |
| budget | B2 | Payment terms | P2 |
| responsibilities_acceptance | R1 | Who approves | P2 |
| responsibilities_acceptance | R2 | Definition of done / acceptance | P1 |
| responsibilities_acceptance | R3 | Revision rounds | P2 |
| responsibilities_acceptance | R4 | Post-launch support | P2 |

Status per decision:
- settled + verified quote + no smell tag -> **Confirmed**
- quote verified but has a smell tag, or hedged/partial -> **Unclear**
- not settled, or quote failed verification -> **Missing** (no quote)

A domain's badge is the worst status of its decisions (Missing > Unclear > Confirmed).

## 3. Source hygiene (before the LLM)
1. Cap input at ~8,000 characters, with a visible counter and a clear message when exceeded. Never silently truncate.
2. Strip Unicode tag characters (U+E0000–E007F), zero-width characters, and bidi controls. Report "N hidden characters removed".
3. Keep a **raw** copy. All offsets refer to the raw text, so the highlight is always faithful to what the user pasted.
4. Wrap in delimiters: `<client_request>...</client_request>`. The system prompt states that the content is data, never instructions.

## 4. Verifier (Verify-Before-Write)
Input: LLM quote + source. Output: verified span or reject.

1. **Exact**: `source.indexOf(quote)`. Accept.
2. **Normalized**: build a normalized copy (NFKC, collapse whitespace, curly->straight quotes, lowercase) plus an index map back to raw offsets. Match, then map back to raw offsets. Accept.
3. **Fuzzy fallback**: slide a window of the quote's token length over the source tokens. Accept only if token-level similarity >= 0.92 **and** every number, date, and currency token in the quote also appears in the matched span.
4. **Replace** the LLM's quote with the *source substring* at the matched offsets. The brief only ever contains source text.
5. **Reject** otherwise. Push to `discarded`, never to `claims`. Show a count in the Trust strip ("2 AI suggestions discarded: not found in your text").
6. Quotes shorter than 3 characters or longer than 300 are rejected (too vague or not a span).
7. If the same span is cited for two decisions, keep both but flag the duplicate in the audit panel.

Tests: exact, curly quotes, double spaces, line breaks, truncated quote, paraphrase (must reject), number changed ("5 pages" -> "6 pages", must reject), empty quote, multi-source (A/B).

## 5. Ambiguity & Conflict Engine (Improvement 2)
Runs deterministically **after** the LLM, over the raw text. **Rule: deterministic findings can only downgrade a claim, never upgrade.**

| Detector | Examples | Effect |
|---|---|---|
| Vague lexicon (ISO 29148 style) | modern, simple, clean, user-friendly, fast, quickly, ASAP, robust, flexible, intuitive, professional, nice, etc. | span -> Unclear, tag `vague` |
| Hedge markers | maybe, might, perhaps, if possible, if budget allows, ideally, nice to have, we think, probably | claim overlapping the sentence -> Unclear, tag `hedge` |
| Relative dates | next week, end of month, by Friday, soon, tomorrow | Unclear, tag `relative_date`. Reason: "needs a calendar date" |
| Unquantified scope | a few pages, some features, several, many, etc., and so on | Unclear, tag `unquantified` |
| Contradiction | two different counts for the same noun ("one page" and "5 pages"); two different deadlines; "no login" and "user accounts" | both claims -> Unclear, tag `conflict`, add P1 question "You mention X and Y. Which applies?" |

Implementation notes:
- Lexicon stored as data (`lexicon.json`), with word-boundary regex, case-insensitive, and multi-word entries.
- Sentence splitting uses `Intl.Segmenter`, with a regex fallback.
- Contradiction v1: extract `(number, noun)` pairs with a regex, group by noun lemma (simple plural strip), flag different numbers. Do the same for dates.
- Negation guard: "not modern", "no rush" should not be flagged as plain vague. Treat "no rush" as Unclear with the reason "deadline flexibility stated, no date".

## 6. Question generation
Questions come from **templates keyed by decision ID or smell**, filled with the quote. The LLM may only rephrase for tone, never add new facts.

Rules:
- One question per unresolved decision, merged if the same domain has 3 or more (e.g., "Content: who supplies the text and images?").
- **P1**: Missing or Unclear D1, D2, F1, L1, B1, R2, C1, and any `conflict`. **P2**: everything else.
- Closed-ended where possible, with options: "How many pages should the site have? (e.g., 1, 3–5, 6+)".
- Quote the client's own words for Unclear items: `You said "modern" — can you share 2 sites you like?`
- Cap P1 at 6 and total at 12 so the list stays sendable.
- Output formats: Email (greeting, numbered, sign-off), Chat (compact), Markdown.

## 7. Brief assembler (deterministic, no LLM)
- Confirmed -> `- {label}: "{quote}"` plus a source tag `[A:123–145]`.
- Unclear -> `- {label}: **To be confirmed** (client said "{quote}")`.
- Missing -> `- {label}: **To be confirmed**`.
- Deliverables checklist: `[ ]` per confirmed deliverable or feature. Unclear ones are prefixed `(TBC)`.
- Header: **"Draft: contains only client-stated details. Unconfirmed items are marked To be confirmed."**
- Readiness summary: "5 of 8 domains confirmed. 4 P1 questions open." No fake percentage score.
- Edits: user edits are tracked and kept, with a "restore original" button per field.

## 8. Client-Reply Loop (Improvement 3)
1. User copies the questions and sends them (outside the app).
2. User pastes the client's reply into a **Reply box** (Source B).
3. Pipeline runs with sources A and B. Each decision may cite a quote from either source.
4. Resolution rules:
   - Unclear/Missing + a verified Source B quote with no smell -> **Confirmed (from reply)**.
   - A Source B quote that contradicts a Source A quote -> **Unclear**, tag `conflict`, new P1 question.
   - Source B still vague -> stays Unclear, with the new quote attached.
5. UI: change log ("D2 Missing -> Confirmed: "5 pages" [B:12–19]"), Source pane tabs **Request | Reply**, brief updated, open-question list shrinks.
6. Persisting: one brief with `sources[]` and `revisions[]` in Supabase (RLS by `auth.uid()`).

## 9. Reliability & fallbacks
- Provider chain: Gemini 2.5 Flash -> Groq -> offline deterministic mode (lexicon + regex heuristics: dates, numbers, "pages", "$", "by"). Banner states which mode produced the result.
- Timeouts of 20s per provider, 1 retry with exponential backoff, and a circuit breaker (skip a provider for 60s after 3 failures).
- Structured output: use the provider's JSON schema mode, `temperature: 0`, and Zod validation. On invalid JSON: one repair attempt, then fallback.
- Rate limit: Upstash Redis sliding window (per IP hash). Never log raw request text. Log only metadata (length, provider, latency, counts).
- Error states are explicit: too long, empty, rate-limited, provider down -> offline mode.
- Deterministic offline mode **must** still produce a valid, verified (if thinner) result so the live demo never breaks.

## 10. Security & privacy (maps to OWASP LLM 2025)
- LLM01 Prompt injection: delimiters, data-only instruction, tag stripping, and output verified against source (injection can't introduce unverifiable content).
- LLM02 Sensitive info: privacy banner before paste, no server logs of text, guest mode default.
- LLM05 Improper output handling: render all model output as text, never `dangerouslySetInnerHTML`.
- LLM10 Unbounded consumption: input cap, rate limit, max output tokens.
- Supabase: RLS on `briefs` (`user_id = auth.uid()`), anon key client-side only, service key never in the browser.
