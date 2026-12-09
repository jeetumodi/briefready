# BriefReady — Known Issues, Risks & Limitations

> **Doc set v2.0** · Updated 2026-12-09.
> **Evidence labels:** **Seen** = observed in a screenshot or test. **Reported** = from your tracker, not re-checked. **Suspected** = a plausible risk; the audit must confirm or clear it. I have not read the repository, so anything not marked Seen is unverified.
> **Severity:** High = blocks the core promise, scoring, or a demo. Medium = hurts usability or reliability. Low = polish.
> **Rule:** don't delete fixed issues. Mark them Fixed with the commit link.

## 1. Summary

| Severity | Open | Notes |
|---|---|---|
| High | 6 | Wrong question templates, question overload, jargon, deploy, no feedback evidence, improvements not named |
| Medium | 8 | Dense Review list, no dark mode, no Summary, rate limiting, unverified verifier details, benchmark, privacy, languages |
| Low | 4 | Quote glyphs, mono labels, banner wording, a11y audit pending |

## 2. Current problems

### UI and output (from the Questions screenshot)

| ID | Sev | Evidence | Problem | Cause | Fix | Task | Status |
|---|---|---|---|---|---|---|---|
| KI-01 | High | Seen | “pages TBD” gets “share 2 examples you like”; “ASAP” gets the same. A page count needs a number and ASAP needs a date | Generic vague template takes priority over decision-specific templates. No `deferred` tag | Template priority, `deferred` lexicon, decision-specific templates (D-014, D-016) | T4b | Open |
| KI-02 | High | Seen | 12 questions, all included by default. Clients ignore long lists | No limit on the default selection | Ask first <= 5 pre-checked, Ask later collapsed (D-015) | T4b, T5c | Open |
| KI-03 | Medium | Seen | The Content question bundles text, images, brand assets, timing and languages in one sentence | Merge rule for 3+ items in one domain | Split into short questions. Languages -> Ask later | T4b | Open |
| KI-04 | High | Seen | Jargon: "P1 Blocker", "P2 Scope Clarifications", "Three-State Audit", "Verify-Before-Write downgraded 1 unverified claim to Missing" | Internal terms leaked to the UI | Plain-language map (D-013) | T5c | Open |
| KI-05 | Medium | Seen | 23 flat audit items make users search for what matters | No grouping or prioritization | 8-area accordion, Detailed toggle for the flat list | T5c | Open |
| KI-06 | Medium | Requested | No dark mode | Light-only tokens, some hard-coded hex | CSS variables + Light/Dark/System (D-018) | T5b | Open |
| KI-07 | Low | Seen (looks like) | Opening quote in `”pages TBD”` appears as a closing quote | Typographic quote handling in the template | Use “ ” correctly | T4b | Open |
| KI-08 | Medium | Requested | No at-a-glance summary of the result | Not built | Summary tab (D-017) | T5c | Open |
| KI-09 | Low | Seen | Domain labels set in monospace are harder to read | Mono used beyond quotes | Sans labels, mono for quotes only | T5c | Open |
| KI-10 | Low | Seen | Each question card has six controls | Over-built card | Compact card, overflow menu, collapsed "Why?" | T5c | Open |

### Delivery and scoring risks

| ID | Sev | Evidence | Problem | Why it matters | Fix | Status |
|---|---|---|---|---|---|---|
| KI-11 | High | Reported | Not deployed to Vercel | Round 2 needs a deployed link or clear demo, and the core workflow criterion (30 pts) is judged on it | Deploy first, test samples on the live URL and in offline mode | Open |
| KI-12 | Medium | Reported | In-memory rate limiter doesn't persist across serverless instances | Limits can be bypassed or reset | Upstash, or disclose (D-011) | Open |
| KI-13 | High | Reported | 0 of 5–8 user feedback sessions done | "Evidence of user testing" is a Round 2 item. Usability is 10 pts | Run sessions after T5c, log each, link one change per session | Open |
| KI-14 | High | Reported | The three named improvements aren't in the tracker | 15 pts in Round 2, 20 in Round 3 | Add them to the tracker, align with the Round 1 PPT (D-021) | Open |
| KI-15 | Medium | Reported | No benchmark numbers yet (Round 3 target >= 95% exact, 0 fabrication) | Claims need measurements | Build and run the 20-request benchmark | Open |
| KI-20 | Medium | Reported | Round 1 statistics (15–40% overrun, 93% of 2–15 person teams, 39% freelance, 75% briefs inadequate) have no source in the docs | Judges may ask where they come from. I can't verify them | Add a citation for each in the README | Open |

### Technical risks to confirm in the audit

| ID | Sev | Evidence | Risk | How to check | Status |
|---|---|---|---|---|---|
| KI-16 | Medium | Suspected | Verifier may match on normalized text and return normalized offsets, or accept a changed number via fuzzy match | Run the offset and number tests in 05 (emoji, zero-width, "5 pages" vs "6 pages") | Unverified |
| KI-17 | Medium | Suspected | "Missing" may be model-driven rather than computed from the catalog | Read the analyze route and verifier. Run the same input 3 times and compare | Unverified |
| KI-18 | Medium | Suspected | Free-tier AI terms may allow provider-side use of inputs, so users could paste sensitive client text | Read the current Gemini and Groq free-tier terms. Keep the banner. State it in limitations | Unverified |
| KI-19 | Medium | Suspected | Non-English or Hinglish requests may behave poorly and look confident | Add one Hinglish case to the benchmark. Show a "limited support" notice | Unverified |
| KI-21 | Low | Reported | Full WCAG 2.2 AA audit not done (Round 3). Underline and border colors may be near 3:1 | Contrast check in both themes, keyboard run, screen reader smoke test | Open |

## 3. Accepted limitations (state these honestly in the README)
- English-first. Other languages aren't supported (KI-19).
- 8,000-character input cap. Long chat exports must be split.
- Free AI tiers: quotas, variable quality, and a "don't paste confidential data" rule.
- Offline mode is simpler: fewer extracted items, more Missing.
- No integrations (email, Slack, PDF import) by design.
- Guests have no saved history.
- The decision catalog is opinionated and tuned to web and app projects.
- Date handling flags relative dates but doesn't resolve them to calendar dates.

## 4. Fix order
1. KI-11 deploy (and check KI-12).
2. KI-14 name the improvements in the tracker.
3. Audit: settle KI-16, KI-17, KI-18.
4. T4b: KI-01, KI-02, KI-03, KI-07.
5. T5b and T5c: KI-04, KI-05, KI-06, KI-08, KI-09, KI-10.
6. KI-13 feedback sessions with the improved UI.
7. T3, T7, T8: benchmark (KI-15) and the remaining improvements.
8. KI-20 citations and KI-21 audit before submission.

## 5. Issue template

```markdown
| KI-NN | High/Med/Low | Seen/Reported/Suspected | What goes wrong | Root cause | Fix | Task | Open |
```
Add the repro steps with a synthetic request, never a real client's text. When fixed: change the status to `Fixed in <commit>` and add a regression test.
