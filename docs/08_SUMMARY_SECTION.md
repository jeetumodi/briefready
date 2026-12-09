# BriefReady — Summary Section (first tab)

## 1. Purpose
After Analyze, the user should understand the whole result in **5 seconds** without opening anything else: *Can I start? What did the client say? What's unclear or missing? What do I do next?*

The Summary is the default tab. Tabs become: **Summary | Review | Brief | Questions (n)**.
Replace the large summary card from `07` §4 with a slim one-line verdict bar above the tabs (verdict + "Copy questions"). The full detail lives in this tab.

**Hard rule:** the Summary is assembled by code from verified claims, using fixed sentence templates. No LLM-written prose, so nothing can be invented. Every quote shown is a verified source substring.

## 2. Layout (top to bottom)

```
[Verdict]  Not ready yet — 5 things need an answer before you start
           (conflict alert, only if any: "⚠ The client said two different things about page count.")

[What the client asked for]
  Client asked for: “a modern website for my bakery”
  Also stated: “5 pages” · “photos will be sent by client”

[At a glance]   three compact cards (counts are AREAS out of 8)
  ✓ Confirmed 3      ⚠ Unclear 4      ○ Missing 1
  Client was clear   Could mean         Not mentioned
  about:             different things:  at all:
  • Deliverables     • “modern”         • Budget
  • Content          • “ASAP”
  • Features         • “pages TBD”
  See all in Review →

[Scope risks — not mentioned]
  Hosting · Revisions · Support after launch
  These often cause extra work later. Ask about them before you start.

[Ask these first]  (top 3 of "Ask first")
  1. What date do you need this by? …
  2. How many pages …
  3. What budget range …
  [Go to all questions]   [Copy questions for client]

[Trust line]  All 14 quotes were checked against the client's message. 1 AI suggestion was removed because it wasn't found there.  ·  Mode: Gemini

[Actions]  Copy summary · Copy brief
```

## 3. Content rules

| Block | Source | Rule |
|---|---|---|
| Verdict | open P1 count | 0 -> "Ready to start". 1–2 -> "Almost ready". 3+ -> "Not ready yet". Reason sentence: "{n} things need an answer before you start." Singular for 1 |
| Conflict alert | claims tagged `conflict` | Shown only when present. One line per conflict, quoting both sides |
| What the client asked for | confirmed D1 (then D2, F1, L1) | `Client asked for: “{D1 quote}”`. Up to 3 more as "Also stated". If D1 isn't confirmed: "The request doesn't clearly say what is being built." |
| At a glance | per-area worst status | Count of the 8 areas per status. List up to 3 areas (Confirmed, Missing) or up to 3 quotes (Unclear). "+N more" links to Review filtered |
| Scope risks | unsettled T2, R3, R4, C1 | Plain names: Hosting, Revisions, Support after launch, Text/copy. Hide the card if none |
| Ask these first | question list | First 3 included "Ask first" questions. Count text "5 questions in total" |
| Trust line | verifier stats + mode | Plain words only. Hide the removed-suggestions sentence when 0 |
| Since last time (Reply Loop) | revisions[] | Only after a client reply is added: "Since the client replied: 3 items resolved, 1 new conflict." Link to the change log |

Edge cases:
- **Empty / very short request:** "There isn't enough text to review yet. Add more detail from the client." No verdict.
- **All clear:** verdict "Ready to start". Hide the scope and questions blocks. Show "No open questions."
- **Offline mode:** add one info line: "Offline mode: simpler results, still checked against the client's message."
- **Overridden items:** statuses the user changed show "(changed by you)" in the At a glance lists.

## 4. Data model (pure and testable)

```ts
interface SummaryModel {
  verdict: "ready" | "almost" | "not_ready" | "insufficient";
  openP1: number;
  conflicts: { quoteA: string; quoteB: string }[];
  asked: { primary?: Quote; also: Quote[] };            // Quote = { text: string; source: "A" | "B" }
  areas: {
    confirmed: AreaRef[];  unclear: UnclearRef[];  missing: AreaRef[];  // AreaRef = { domain; label }
    counts: { confirmed: number; unclear: number; missing: number };   // sums to 8
  };
  scopeRisks: { id: "T2" | "R3" | "R4" | "C1"; label: string }[];
  topQuestions: { id: string; text: string }[];          // up to 3
  totalQuestions: number;
  trust: { verified: number; removed: number; mode: "gemini" | "groq" | "offline" };
  sinceReply?: { resolved: number; newConflicts: number };
}
```

Create `src/lib/pipeline/summary.ts` with `buildSummary(result, options): SummaryModel`. No React, no network. The component only renders the model.

## 5. Copy summary (plain text)

```text
BriefReady summary — [date]
Status: Not ready yet — 5 things need an answer before you start.

Client asked for: “a modern website for my bakery”

Clear: Deliverables, Content, Features
Could mean different things: “modern”, “ASAP”, “pages TBD”
Not mentioned: Budget

Scope risks not mentioned: Hosting, Revisions, Support after launch

Ask first:
1. What date do you need this by?
2. How many pages should the site have?
3. What budget range should I plan around?
```

Built from `SummaryModel` by a template function (`summaryToText`), not by an LLM. A Markdown variant uses the same model (for Notion, Trello, Slack).

## 6. Design

- Use the existing tokens. Status cards use the dual-coded status styles (icon + label + count), never color alone.
- Quotes in mono (the one place mono is used). Everything else in sans.
- Cards in a 3-column grid >= 1024px, stacked on mobile. Order on mobile: Verdict, Asked for, Ask these first, At a glance, Scope risks, Trust.
- Every block has a heading (`h2`/`h3`), so screen reader users can jump through them.
- Verdict has `role="status"` so a re-analysis announces the new result. Don't make anything else live.
- Works in both themes (see `07` §5). The verdict uses the info/ok/warn/miss tokens plus an icon and the text label.
- Links ("See all in Review", "Go to all questions") change the tab and move focus to the target heading.

## 7. Tests

- `buildSummary` verdict rule (0 / 1 / 2 / 3+ P1, insufficient input)
- Counts always sum to 8 and use the worst status per area
- D1 confirmed vs not confirmed wording
- Conflict alert present only with conflicts
- Scope-risk list from unsettled T2/R3/R4/C1
- `summaryToText` and Markdown snapshot on the 3 samples
- Every quote in the summary is a substring of its source (reuse the verifier assertion)
- Component: tab is first and default, links change tab and move focus, offline line shows in offline mode

## 8. Acceptance checklist
- [ ] Summary is the default tab after Analyze
- [ ] A new user can state "what's missing" within 5 seconds (test with 5 people)
- [ ] No acronyms (P1, LLM, RLS) and no invented text
- [ ] Copy summary produces the text block above for each sample
- [ ] Works in light and dark, keyboard only, and at 320px
- [ ] Existing tests pass; new tests added
