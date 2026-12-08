# BriefReady — UX Simplification, Dark/Light Theme & Goal Traceability

## 1. Findings from the current Questions screen

| # | What I saw | Problem | Fix |
|---|---|---|---|
| 1 | Q1: `You said “pages TBD”. Can you share 2 examples you like…` | **Logic bug.** "TBD" is a deferred decision about *page count*, but the generic "subjective wording" template was used | Decision-specific template wins over the smell template (§3) |
| 2 | Q2: `You said “ASAP”. Can you share 2 examples you like…` | Same bug. ASAP needs a **date**, not style examples | `relative_date` / deadline template (§3) |
| 3 | Content question bundles text, images, brand assets, timing and languages | Too long. Clients answer half of it | Split into short questions, languages move to "Ask later" |
| 4 | 12 questions, all pre-checked | Overwhelming. Real clients ignore long lists, and builders "stay silent" because asking feels awkward | Default to the 5 most important. Rest collapsed and unchecked |
| 5 | Jargon: "P1 Blocker", "P2 Scope Clarifications", "Three-State Audit", "Verify-Before-Write downgraded 1 unverified claim to Missing" | Users must decode the tool before using it | Plain-language map (§2) |
| 6 | Domain labels set in monospace | Mono is harder to read in labels. Reserve it for quotes | Sentence-case sans labels |
| 7 | Each card: checkbox + badge + domain + Switch to P2 + delete + textarea + "Why ask" | 6 controls per question | Compact card: checkbox, editable text, "Why?" disclosure, overflow menu |
| 8 | Tab "Confirmed-Only Brief" with a count of 3, "Three-State Audit" with 23 | Counts of different things look comparable but aren't | Tabs become Review / Brief / Questions. Counts show only on Questions |
| 9 | Opening quote in `”pages TBD”` looks like a closing quote | Typographic bug | Use “ ” (open/close) in question text |

## 2. Plain-language map

The three status words **Confirmed / Unclear / Missing stay exactly as the problem statement uses them**. Add a one-line meaning wherever they first appear.

| Current | New |
|---|---|
| Three-State Audit | **Review** |
| Confirmed-Only Brief | **Brief** |
| Client Questions | **Questions** |
| Confirmed | Confirmed — the client clearly said this |
| Unclear | Unclear — could be read more than one way |
| Missing | Missing — not mentioned |
| P1 Blocker | **Ask first** |
| P2 Scope Clarifications | **Ask later** |
| Why ask | Why? (collapsed) |
| Verify-Before-Write banner | "1 AI suggestion was removed because it wasn't found in the client's message." |
| Reclassify | Change status |
| Trust strip text | "All 14 quotes checked against the client's message" |

Rules: no acronyms in the UI (P1, RLS, LLM, ISO). Sentences start with a verb or a plain noun. Anything over ~20 words gets split.

## 3. Question logic fixes

**Template priority (highest first)**
1. Conflict -> "You mention “A” and “B”. Which one applies?"
2. Decision-specific template (D2, L1, B1, C1, R2, F1...)
3. Smell template (vague, hedge, unquantified)
4. Generic fallback

**New smell tag: `deferred`.** Client explicitly pushed the decision off or onto the builder. Lexicon: TBD, TBC, "to be decided", "not sure yet", "figure out later", "you decide", "up to you", "whatever works", "surprise me". Status = Unclear. Reason: "The client left this open." For "you decide" / "up to you": "The client left this to you. Get the choice confirmed in writing."

**Examples (target output)**

| Case | Question |
|---|---|
| D2 + "pages TBD" | You said “pages TBD”. How many pages should the site have? (1, 3–5, 6+) |
| L1 + "ASAP" | You said “ASAP”. What date do you need this by? Is it fixed (launch, event) or flexible? |
| B1 missing | What budget range should I plan around? |
| C1 missing | Who will write the text for the pages? |
| C2 missing | Who will send photos and the logo, and by when? |
| R2 missing | What would make you say “this is finished”? |
| "you decide" on style | You said “up to you” about the design. Can you share 1–2 sites you like so we're aligned? |

**Bundled scope-risk question** (replaces 3 separate P2 items; the usual causes of overruns):

```text
Before we start, a few quick things so there are no surprises:
1. Who pays for hosting and the domain?
2. How many rounds of changes are included?
3. Who looks after updates after launch?
```
Appears once, in "Ask first", only if at least one of T2 / R3 / R4 is not settled.

**Limits:** "Ask first" max 5 plus the bundled item. "Ask later" max 7, collapsed, unchecked. Each question <= 25 words.

**Readiness verdict (deterministic, no fake percentage)**
- 0 open P1 -> "Ready to start"
- 1–2 open P1 -> "Almost ready"
- 3+ open P1 -> "Not ready yet — ask these first"

## 4. Simple-first layout

```
Header: logo | Samples | Theme (Light/Dark/System) | Mode badge | Sign in

Summary card (after Analyze)
  Verdict:  Not ready yet — 5 things to ask first
  [ ✓ 3 Confirmed ]  [ ⚠ 4 Unclear ]  [ ○ 8 Missing ]      <- counts of AREAS, not raw claims
  Scope risks not mentioned: Hosting · Revisions · Text/copy
  [ Copy questions for client ]   [ Copy brief ]

Tabs: Review | Brief | Questions (5)
```

**Review (Simple by default, Detailed toggle)**
- 8 areas as an accordion: area name, status chip (worst status in that area), one line:
  `Client said: “5 pages”` or `Not mentioned`.
- Sorted: needs attention first, then confirmed.
- Expand an area for quotes, reason, "Change status". Clicking a quote highlights it in the source pane.
- Detailed view = the current flat list (keep it, off by default).
- Filter chips stay (All / Confirmed / Unclear / Missing) with a one-line help text under them.

**Brief**
- Header: "Draft brief. Only what the client said. Anything else says To be confirmed."
- Each "To be confirmed" line gets a small "Ask about this" link that jumps to its question.

**Questions**
- "Ask first (5)" pre-checked. "Ask later (7)" collapsed, unchecked.
- Compact card: checkbox, question text (click to edit), "Why?" disclosure, "…" menu (Move to Ask later, Remove).
- Segmented Email / Chat / Markdown, a primary **Copy message** button (sticky on mobile), and a collapsible **Preview of message**.
- Message tone, friendly by default, so asking doesn't feel awkward:
  `Hi [Name], thanks for the details! So I can give you an accurate quote and timeline, could you help with these?`

**First-time help:** one dismissible line above Review: "Green = client was clear. Yellow = could mean different things. Red = not mentioned. Start with the questions."

## 5. Dark / light theme

**Behaviour**
- Three options: Light, Dark, System (default System). Persist in `localStorage` key `briefready-theme`, wrapped in try/catch.
- No flash on load: an inline script in `<head>` sets the class before first paint. Add `suppressHydrationWarning` on `<html>`.
- Follow OS changes live when set to System (`matchMedia("(prefers-color-scheme: dark)")`).
- Toggle is a real button group or menu with `aria-label="Theme"` and a visible text label, keyboard operable. Don't rely on icon-only.
- `color-scheme: light dark` on `:root` so native controls and scrollbars match.
- Use semantic CSS variables, not `dark:` on every class.

**Tokens (add to globals.css)**

```css
:root {
  --canvas:#F8F9FA; --surface:#FFFFFF; --subtle:#F1F3F5;
  --line:#D0D7DE; --line-strong:#6B7280;
  --ink:#111827; --ink-2:#4B5563;
  --primary:#1D4ED8; --primary-hover:#1E40AF; --on-primary:#FFFFFF;
  --focus:#111827;
  --ok-bg:#DCFCE7; --ok-border:#86EFAC; --ok-text:#14532D; --ok-line:#15803D;
  --warn-bg:#FEF3C7; --warn-border:#FCD34D; --warn-text:#78350F; --warn-line:#B45309;
  --miss-bg:#FEE2E2; --miss-border:#FCA5A5; --miss-text:#7F1D1D;
  --info-bg:#EFF6FF; --info-border:#93C5FD; --info-text:#1E3A8A;
  color-scheme: light;
}
.dark {
  --canvas:#0D1117; --surface:#161B22; --subtle:#21262D;
  --line:#30363D; --line-strong:#6E7681;
  --ink:#E6EDF3; --ink-2:#9DA7B3;
  --primary:#2563EB; --primary-hover:#3B82F6; --on-primary:#FFFFFF;
  --focus:#E6EDF3;
  --ok-bg:#0F2E1A; --ok-border:#166534; --ok-text:#86EFAC; --ok-line:#4ADE80;
  --warn-bg:#3A2A06; --warn-border:#854D0E; --warn-text:#FCD34D; --warn-line:#F59E0B;
  --miss-bg:#3B1212; --miss-border:#7F1D1D; --miss-text:#FCA5A5;
  --info-bg:#0C2A4D; --info-border:#1E40AF; --info-text:#93C5FD;
  color-scheme: dark;
}
```

Map Tailwind colors to these variables (`canvas: "var(--canvas)"`, etc.). Hard-coded hex in components must be replaced.

**Dark mode must keep:** flat style (no shadows or glow), dual-coded status (icon + label + solid vs dashed underline), 2px focus ring in `--focus`, and mono only for quotes.

**Verify:** every text/background pair >= 4.5:1, icons/borders/underlines >= 3:1, in both themes. Record the ratios in `docs/a11y-audit.md`. The dark values above are a starting point, not a guarantee.

**Test both themes:** source highlights, badges, textarea focus, toasts, disabled buttons, the mode banner, the privacy banner, print/export (use light).

## 6. Goal traceability (target users -> what the product does -> proof)

Figures below are the Round 1 evidence as you gave it. Keep each source citation in the README. Don't present a number you can't source.

| Target / evidence | Product answer | How to prove it |
|---|---|---|
| **Solo freelancers (primary).** Most briefs rated inadequate, yet builders stay silent | "Ask first" list plus a friendly, send-ready message. One click to copy | Feedback: time from paste to copied message < 2 min |
| **Fixed-fee chat projects run 15–40% over** | Scope-risk line on the summary (hosting, revisions, copy, support) plus the bundled "Before we start" question | Benchmark: these items flagged Missing when absent (recall >= 85%) |
| **93% of 2–15 person teams miss out-of-scope work** | Brief marks everything not stated as "To be confirmed". Checklist shows (TBC) items | Testers: "found at least one thing I'd have missed" |
| **Founders omit hosting, copy, revisions** | Catalog items T2, C1, R3, R4 always checked, asked in plain words | Golden set includes requests that omit these |
| **Micro-studios (primary)** | Saved history (Supabase), Markdown copy for Notion/Trello, consistent brief format | Feedback from at least 2 studio-type testers. Roadmap: shared workspace |
| **Non-tech clients (secondary)** | Questions in plain words, with example options, <= 5 first, no jargon | A non-technical tester answers the questions without help |
| **No PMO safety net** | The tool acts as the checklist a PM would use | Qualitative: testers say they'd use it before quoting |

**New success metrics to log in the feedback table**
- Time to first copied message (target < 2 min)
- 5-second test: after 5 seconds on the summary, the tester can say what's missing (target 4 of 5 testers)
- Non-technical tester understands every question without explanation (yes/no)
- Questions sent per session (target <= 6)

## 7. Acceptance checklist
- [ ] Sample "Vague website": no question uses the wrong template (no "examples you like" for dates or page counts)
- [ ] "TBD", "you decide", "up to you" produce `deferred` and the right question
- [ ] Default Questions view shows <= 6 items, rest collapsed and unchecked
- [ ] No acronyms or jargon strings from §2 remain in the UI
- [ ] Theme toggle works, persists, follows System, no flash on reload
- [ ] Both themes pass contrast checks. Highlights still distinguishable without color
- [ ] Keyboard: toggle theme, expand an area, include/exclude a question, Copy message
- [ ] Summary verdict matches the open-P1 rule
- [ ] Existing tests still pass. New tests for templates, `deferred`, verdict, and the bundled question
