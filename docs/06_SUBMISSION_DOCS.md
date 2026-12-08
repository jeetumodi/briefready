# Submission Documents (templates)

Fill the `[PLACEHOLDERS]` with real facts. Do not invent numbers: judges can ask any team member to explain them.

---

## A. README.md

```markdown
# BriefReady

Paste a messy project request. Get an editable draft brief that separates what the client **confirmed** from what is **unclear** or **missing**, with every point quoted from the original text and a prioritized list of questions to send back.

**Live demo:** [VERCEL_URL] · **Repo:** [REPO_URL] · **Team:** Loosers

## The problem
Freelancers and small teams receive requests like "Build a modern website quickly". Pages, features, content, deadline and "done" are unstated. Guessing creates mismatched expectations. BriefReady surfaces the gaps instead of inventing answers.

## How it works
1. Paste a request (or load a sample).
2. The AI proposes decisions with quotes. Code **verifies every quote** against your text. Unverifiable output is discarded.
3. A deterministic engine flags vague terms, hedges, relative dates, unquantified scope, and contradictions.
4. You get: Audit (Confirmed / Unclear / Missing), an editable brief (confirmed details only; others say *To be confirmed*), a deliverables checklist, and P1/P2 client questions.
5. Paste the client's reply to resolve open items (Client-Reply Loop).

## The three improvements
1. Verify-Before-Write: mechanical quote verification. Result: [X]% exact, 0 fabrications on the 20-request benchmark.
2. Ambiguity & Conflict Engine: hedges, relative dates, contradictions. Recall: [X]%.
3. Client-Reply Loop: close "To be confirmed" items from the client's answer.

## Run locally
npm install · copy `.env.example` to `.env.local` · `npm run dev` · `npm test` · `npm run bench`

## Environment variables
GEMINI_API_KEY, GROQ_API_KEY (optional), NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, UPSTASH_REDIS_REST_URL / TOKEN (optional)

## Limitations
English-first. 8,000-character input cap. Free AI tiers: don't paste confidential data. No dark mode. Offline mode is simpler. [add real ones from testing]

## Roadmap
[3–5 realistic items: more languages, PDF/DOCX import, team sharing, saved templates per client type]
```

---

## B. ARCHITECTURE.md

```markdown
# Architecture

## Flow
Browser (paste) -> POST /api/analyze
  1. hygiene: cap, strip hidden chars, delimiters
  2. rate-limit (hashed IP)
  3. LLM extraction (Gemini -> Groq -> offline)
  4. verifier: exact -> normalized -> fuzzy; discard unverifiable
  5. ambiguity & conflict engine (downgrade-only)
  6. missing logic from decision catalog
  7. question generator + brief assembler (deterministic)
-> JSON result -> split-pane UI -> optional save to Supabase (RLS)

## Mermaid diagram
(Paste a `flowchart LR` of the steps above.)

## Key decisions and why
| Decision | Why | Trade-off |
|---|---|---|
| LLM proposes, code verifies | Prevents fabricated requirements | Some valid items discarded when the quote is paraphrased |
| Missing computed from a catalog | Deterministic and explainable | Catalog is opinionated, extensible via data |
| Deterministic rules can only downgrade | Safety is monotonic | May over-flag some clear text |
| Brief built by code, not LLM | No hidden paraphrase | Less fluent prose |
| Free-tier models + offline fallback | Zero cost, resilient demo | Lower quality in offline mode |
| Guest mode default, optional Supabase | Privacy and low friction | History only for signed-in users |
| Next.js on Vercel Hobby | Free, simple deploy | Serverless cold starts, in-memory state doesn't persist |

## Data
briefs(id, user_id, sources jsonb, result jsonb, revisions jsonb, created_at). RLS: user_id = auth.uid().
No raw text in server logs.

## Services, models, libraries
| Item | Purpose | License / terms |
|---|---|---|
| Gemini 2.5 Flash (free tier) | extraction | Google API terms |
| Groq (model: [NAME]) | fallback | Groq terms |
| Supabase | auth + storage | Apache-2.0 / hosted terms |
| Next.js, React, Tailwind, Zod, Vitest, lucide-react, [others] | app | MIT |
| Upstash Redis (optional) | rate limit | hosted terms |
```

---

## C. AI_DISCLOSURE.md

```markdown
# AI & Tool Disclosure
## In the product
- Gemini 2.5 Flash / Groq [model]: propose decision quotes. Never write the brief text. Output is verified by code.
## During development
- [Tool, e.g. Claude / Copilot / Cursor]: used for [scaffolding, tests, docs]. All AI-generated code was reviewed and understood by [NAME].
- Prompts used are kept in docs/02_LLM_PROMPTS.md and docs/04_AGENT_BUILD_PROMPT.md.
## Boilerplate / templates
- create-next-app [version] scaffold; [shadcn/ui or other, if used]. Everything else written in the build window.
## Data
- All samples and benchmark requests are synthetic and written by the team.
```

---

## D. CONTRIBUTIONS.md

```markdown
# Contributions
| Member | Role | Specific work (files / features / commits) |
|---|---|---|
| Jeetu Kumar | [Role] | [e.g. pipeline/verifier, API route, UI panels, deployment, tests] |
| [Member 2] | [Role] | [e.g. user research sessions, design system, docs, benchmark] |
| [Member 3] | [Role] | [...] |
Every statement must be true and verifiable in the commit history. Each member should be able to demo and explain their part.
```

---

## E. Round 3 presentation outline (10 slides)
1. Problem and evidence (one real vague request, annotated)
2. Users and setting
3. Solution and workflow (screenshot of the split pane)
4. Architecture: verify-before-write
5. The three improvements, each with a before/after metric
6. Benchmark results (table, honest failures included)
7. User feedback (n sessions, top 3 changes you made)
8. Privacy, security, accessibility (OWASP mapping, WCAG audit result)
9. Limitations and roadmap
10. Live demo checklist: sample -> analyze -> highlight -> edit -> copy questions -> paste reply -> change log. Offline-mode backup ready.

## Demo-day safety
- Pre-load the deployed URL and sign in beforehand.
- Keep a screen recording as a backup.
- Test offline mode once before presenting. State openly which mode is active.
