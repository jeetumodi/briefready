# BriefReady — Improvement Plan (Round 2 → Round 3)

## 1. Where points are won or lost

| Round 2 criterion | Pts | Status | Risk |
|---|---|---|---|
| Core workflow end to end | 30 | Built | Must work on the **deployed link**, not just localhost |
| Technical depth & reliability | 25 | Strong (verifier, fallbacks) | In-memory rate limiter resets on serverless; no measured accuracy yet |
| Progress against plan | 20 | Good | Tracker must match the Round 1 PPT item for item |
| **The three improvements you named** | 15 | **Not visible in tracker** | Judges look for exactly three named improvements |
| Usability so far | 10 | Good | No user-testing evidence yet |

Round 3 repeats "three improvements delivered" (20), plus reliability (20) and documentation (15). **Name the three improvements now and track them as first-class items.**

> ACTION: open your Round 1 PPT. If it already names three improvements, use those names and map the items below onto them. If not, adopt the three below.

## 2. The three named improvements

### Improvement 1 — Verify-Before-Write (zero silent fabrication)
Every Confirmed or Unclear item carries a quote that was mechanically matched to the pasted text. The model can never put words into the brief.
- Metric: `verified_quote_rate` (target >= 95% exact, 100% of displayed Confirmed items verified), `fabrication_rate` = 0.
- Visible in UI: a "Trust strip" ("14 of 14 quotes verified in your text, 0 discarded").
- Detail: `01_PIPELINE_LOGIC.md` §3–§4.

### Improvement 2 — Ambiguity & Conflict Engine
Goes past a vague-word lexicon. Detects:
- vague terms (modern, simple, ASAP)
- hedges ("maybe", "if budget allows", "we might")
- relative dates ("next Friday", "end of month")
- contradictions ("single page" vs "5 pages")
- unquantified scope ("a few pages", "some features")

Deterministic rules override the LLM, so the LLM can only downgrade, never upgrade.
- Metric: precision/recall on the golden set's labelled smells (target recall >= 90% on vague terms and hedges).
- Detail: `01_PIPELINE_LOGIC.md` §5.

### Improvement 3 — Client-Reply Loop (close the "To be confirmed" items)
After the user sends the questions, they paste the client's answer. BriefReady re-analyzes with both texts (Source A = request, Source B = reply). Matching items upgrade to Confirmed with a citation into Source B. The brief shows a change log.
- No integrations needed (copy and paste only).
- Metric: after one reply round on the 3 samples, the P1 open count drops as expected.
- Detail: `01_PIPELINE_LOGIC.md` §8.

## 3. Priority order (do in this order)
1. **Deploy** to Vercel, with env vars, Supabase redirect URLs, and `npm run build` passing locally. Verify the sample requests on the live URL.
2. **Replace in-memory rate limit** with Upstash Redis free tier, or document the limitation honestly and keep the offline fallback.
3. **Decision catalog + deterministic Missing logic** (§2 of pipeline doc). This is the biggest quality jump.
4. **Trust strip + readiness summary** in the UI (cheap, very visible to judges).
5. **Improvement 2** conflict and hedge rules plus tests.
6. **Run 5–8 feedback sessions** (script in `05_TESTING_AND_FEEDBACK.md`). Do this after step 4 so testers see the real product.
7. **Improvement 3** client-reply loop.
8. Golden benchmark script, red-team tests, WCAG audit (Round 3).

## 4. Tracker changes (paste over the old tracker)
Add a section:

```markdown
## The Three Named Improvements
- [x] I1 Verify-Before-Write (mechanical verifier, offline fallback)
- [ ] I1 Trust strip + verified_quote_rate shown in UI
- [ ] I2 Ambiguity & Conflict Engine (hedges, relative dates, contradictions, unquantified scope)
- [ ] I3 Client-Reply Loop (paste reply -> items upgrade with citations + change log)
```

Also split the deploy item: `Deploy to Vercel` and `Run 5-8 feedback sessions (n/8 done)`. Never leave the deploy item unchecked at submission.

## 5. Integrity checklist (General Rules 1, 6, 7, 17)
- Commit early and often with meaningful messages. Judges read commit history against the build window.
- Disclose: create-next-app / shadcn boilerplate, Gemini/Groq, AI coding assistants used.
- Keep a `CONTRIBUTIONS.md` with each member's real, specific contribution.
- Use only synthetic data in samples and tests. Never commit real client text.
