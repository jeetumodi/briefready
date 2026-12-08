import { GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";
import { z } from "zod";
import { DECISION_MAP, type DecisionId } from "./catalog.ts";
import {
  BRIEF_DOMAINS,
  type BriefDomainKey,
  type Claim,
  type MissingDecision,
  type PrioritizedQuestion,
  type QuestionPriority,
} from "./schema.ts";

export const MAX_P1_QUESTIONS = 6;
export const MAX_TOTAL_QUESTIONS = 12;

/**
 * Decisions that always produce a P1 question when Missing or Unclear
 * per docs/01_PIPELINE_LOGIC.md §6.
 */
const P1_DECISION_IDS = new Set<DecisionId>([
  "D1",
  "D2",
  "F1",
  "L1",
  "B1",
  "R2",
  "C1",
]);

const DECISION_ORDER = new Map<DecisionId, number>(
  (["D1", "D2", "F1", "L1", "B1", "C1", "R2", "D3", "F2", "F3", "C2", "C3", "A1", "A2", "A3", "T1", "T2", "T3", "L2", "B2", "R1", "R3", "R4"] as const).map(
    (id, index) => [id, index],
  ),
);

function inferDeliverableUnit(d1Quote?: string): string {
  if (!d1Quote) return "pages/screens";
  const lower = d1Quote.toLowerCase();
  if (/\b(?:app|mobile|ios|android|portal|dashboard|screen)\b/.test(lower)) {
    return "screens";
  }
  if (/\b(?:website|site|landing|blog|store|ecommerce|e-commerce)\b/.test(lower)) {
    return "pages";
  }
  return "pages/screens";
}

function buildMissingDecisionQuestion(
  decisionId: DecisionId,
  d1Quote?: string,
): { question: string; rationale: string } {
  switch (decisionId) {
    case "D1":
      return {
        question:
          "What exactly are we building (e.g., marketing website, web app, mobile app, or campaign)?",
        rationale: "Core deliverable type must be confirmed before scoping.",
      };
    case "D2": {
      const unit = inferDeliverableUnit(d1Quote);
      const target = d1Quote ? `"${d1Quote}"` : "the project";
      return {
        question: `How many ${unit} should ${target} include? (e.g., 1, 3–5, 6+)`,
        rationale: "Concrete quantity/size drives effort and estimate accuracy.",
      };
    }
    case "D3":
      return {
        question:
          "What delivery format or handover do you expect (e.g., live deployed URL, source repo, Figma files)?",
        rationale: "Handover expectations prevent late-stage delivery mismatches.",
      };
    case "F1":
      return {
        question: "Which 3–5 features are must-haves for the first version?",
        rationale: "Separating v1 must-haves prevents silent scope creep.",
      };
    case "F2":
      return {
        question:
          "Which third-party integrations or payments are needed (e.g., Stripe, CRM, analytics)?",
        rationale: "External integrations add API, testing, and auth effort.",
      };
    case "F3":
      return {
        question:
          "Will users need accounts, login, roles, or an admin dashboard?",
        rationale: "Auth and role permissions significantly affect backend scope.",
      };
    case "C1":
      return {
        question:
          "Who will provide the text and images, you or me? By when?",
        rationale: "Content ownership and timing prevent build bottlenecks.",
      };
    case "C2":
      return {
        question:
          "Who will supply photography, logos, and brand assets?",
        rationale: "Asset sourcing affects timeline and licensing costs.",
      };
    case "C3":
      return {
        question: "Which language(s) should the project support?",
        rationale: "Multi-language or RTL support alters layout and copy scope.",
      };
    case "A1":
      return {
        question: "Who is the target audience or primary customer group?",
        rationale: "Target users guide UX, copy tone, and onboarding choices.",
      };
    case "A2":
      return {
        question:
          "Can you share 2–3 style references, sites you like, or brand guidelines?",
        rationale: "Concrete visual references align design expectations.",
      };
    case "A3":
      return {
        question:
          "Which devices or browsers must be supported (e.g., mobile + desktop, Safari/Chrome)?",
        rationale: "Device and browser targets set responsive QA scope.",
      };
    case "T1":
      return {
        question:
          "Are there required platform, CMS, or tech stack constraints?",
        rationale: "Stack constraints determine architecture and hosting fit.",
      };
    case "T2":
      return {
        question:
          "Where should this be hosted, and do you already have a domain and hosting account?",
        rationale: "Hosting and domain readiness are needed prior to launch.",
      };
    case "T3":
      return {
        question:
          "Is there an existing codebase, site, or system this needs to extend or replace?",
        rationale: "Legacy integration or migration changes estimation scope.",
      };
    case "L1":
      return {
        question:
          "What is the exact delivery date? Is it fixed (event, launch) or flexible?",
        rationale: "Schedule constraints determine phasing and feasibility.",
      };
    case "L2":
      return {
        question:
          "Are there intermediate milestones or review checkpoints before launch?",
        rationale: "Checkpoints align review cadence and payment schedules.",
      };
    case "B1":
      return {
        question: "What budget or rate range should I plan around?",
        rationale: "Budget alignment prevents proposing out-of-range options.",
      };
    case "B2":
      return {
        question:
          "What payment terms or billing schedule do you expect (e.g., 50% deposit, milestones)?",
        rationale: "Commercial terms should be agreed before kickoff.",
      };
    case "R1":
      return {
        question: "Who has final approval / sign-off authority for deliverables?",
        rationale: "Clear sign-off ownership prevents late-stage rework.",
      };
    case "R2":
      return {
        question:
          "What would make you say “this is finished”? (e.g., approved pages, live URL, handover files)",
        rationale: "Objective acceptance criteria establish a clear completion bar.",
      };
    case "R3":
      return {
        question: "How many rounds of revisions are included?",
        rationale: "Explicit revision limits protect scope and schedule.",
      };
    case "R4":
      return {
        question:
          "Do you need ongoing maintenance or post-launch support after handover?",
        rationale: "Post-launch support expectations should be scoped separately.",
      };
  }
}

function extractConflictPair(claim: Claim): [string, string] | null {
  const match = /"([^"]+)"\s+vs\s+"([^"]+)"/i.exec(claim.reason);
  if (match) {
    return [match[1], match[2]];
  }
  return null;
}

function buildUnclearClaimQuestion(claim: Claim): {
  question: string;
  rationale: string;
  isConflict: boolean;
} {
  const quote = claim.quote ?? "";
  const tags = new Set(claim.smellTags);

  if (tags.has("conflict")) {
    const pair = extractConflictPair(claim);
    if (pair) {
      return {
        question: `You mention “${pair[0]}” and “${pair[1]}”. Which one applies?`,
        rationale: "Conflicting statements in the request must be resolved before scoping.",
        isConflict: true,
      };
    }
    return {
      question: `You wrote “${quote}” alongside conflicting details. Which requirement applies?`,
      rationale: "Conflicting statements in the request must be resolved before scoping.",
      isConflict: true,
    };
  }

  if (tags.has("relative_date")) {
    return {
      question: `You wrote “${quote}”. Which calendar date does that mean?`,
      rationale: "Relative timeframes need an exact calendar date for planning.",
      isConflict: false,
    };
  }

  if (tags.has("hedge")) {
    return {
      question: `You said “${quote}”. Is this required or optional?`,
      rationale: "Hedged wording leaves scope inclusion undecided.",
      isConflict: false,
    };
  }

  if (tags.has("unquantified")) {
    return {
      question: `You wrote “${quote}”. Roughly how many?`,
      rationale: "Unquantified scope needs an approximate count to estimate effort.",
      isConflict: false,
    };
  }

  return {
    question: `You said “${quote}”. Can you share 2 examples you like, or describe what that means for you?`,
    rationale: "Subjective wording needs concrete examples or measurable criteria.",
    isConflict: false,
  };
}

const DOMAIN_MERGED_QUESTIONS: Record<
  BriefDomainKey,
  { question: string; rationale: string }
> = {
  deliverables: {
    question:
      "Deliverables: what exactly are we building, roughly how many pages/screens are included, and what handover format do you expect?",
    rationale: "Multiple deliverable decisions are unresolved in the request.",
  },
  features: {
    question:
      "Features: which 3–5 core features are must-haves for v1, and do you need integrations, payments, or user accounts?",
    rationale: "Multiple feature and integration decisions are unresolved.",
  },
  content: {
    question:
      "Content: who will provide the text/copy and images/brand assets (and by when), and which languages are needed?",
    rationale: "Text, visual asset ownership, and language scope are unstated.",
  },
  audience_style: {
    question:
      "Audience & Style: who is the target audience, what 2–3 style references do you like, and which devices/browsers must we support?",
    rationale: "Audience, design direction, and device targets are unresolved.",
  },
  technical: {
    question:
      "Technical: are there platform/stack constraints, hosting/domain details, or an existing system to extend?",
    rationale: "Technical stack, hosting, and existing-system details are unstated.",
  },
  timeline: {
    question:
      "Timeline: what is the exact target delivery date, and are there intermediate milestones or review dates?",
    rationale: "Deadline and milestone schedule are unresolved.",
  },
  budget: {
    question:
      "Budget: what budget or rate range should we plan around, and what payment terms apply?",
    rationale: "Budget range and payment terms are unresolved.",
  },
  responsibilities_acceptance: {
    question:
      "Acceptance & Ownership: who approves deliverables, what makes it “finished”, how many revision rounds apply, and is post-launch support needed?",
    rationale: "Approval, acceptance, revision, and support terms are unresolved.",
  },
};

interface QuestionCandidate {
  domain: BriefDomainKey;
  decisionId?: DecisionId;
  priority: QuestionPriority;
  question: string;
  rationale: string;
  isConflict: boolean;
  isQuotedUnclear: boolean;
}

function resolveQuestionPriority(params: {
  decisionId?: DecisionId;
  isConflict: boolean;
}): QuestionPriority {
  if (params.isConflict) return "P1";
  if (params.decisionId && P1_DECISION_IDS.has(params.decisionId)) return "P1";
  return "P2";
}

/**
 * Generates deterministic, template-based client clarification questions
 * per docs/01_PIPELINE_LOGIC.md §6 and docs/02_LLM_PROMPTS.md §3.
 *
 * Rules:
 * - One question per unresolved decision (Missing or Unclear)
 * - Merges non-conflict unresolved decisions when the same domain has >= 3
 * - P1: Missing/Unclear D1, D2, F1, L1, B1, R2, C1, and any conflict; P2: everything else
 * - Caps at P1 <= 6 and total <= 12
 */
export function generateDeterministicQuestions(params: {
  claims: Claim[];
  missingDecisions: MissingDecision[];
}): PrioritizedQuestion[] {
  const d1Quote = params.claims.find(
    (c) => c.decisionId === "D1" && c.quote,
  )?.quote;

  const candidates: QuestionCandidate[] = [];
  const seenDecisionIds = new Set<DecisionId>();

  // 1. Unclear claims (always quote the client's words; conflicts become P1).
  for (const claim of params.claims) {
    if (claim.status !== "unclear") continue;
    if (claim.decisionId) {
      seenDecisionIds.add(claim.decisionId);
    }
    const built = buildUnclearClaimQuestion(claim);
    candidates.push({
      domain: claim.domain,
      decisionId: claim.decisionId,
      priority: resolveQuestionPriority({
        decisionId: claim.decisionId,
        isConflict: built.isConflict,
      }),
      question: built.question,
      rationale: built.rationale,
      isConflict: built.isConflict,
      isQuotedUnclear: true,
    });
  }

  // 2. Missing catalog decisions.
  for (const missing of params.missingDecisions) {
    const decisionId = missing.decision_id;
    if (decisionId) {
      if (seenDecisionIds.has(decisionId)) continue;
      seenDecisionIds.add(decisionId);
      const tpl = buildMissingDecisionQuestion(decisionId, d1Quote);
      candidates.push({
        domain: DECISION_MAP[decisionId].domain,
        decisionId,
        priority: resolveQuestionPriority({ decisionId, isConflict: false }),
        question: tpl.question,
        rationale: tpl.rationale,
        isConflict: false,
        isQuotedUnclear: false,
      });
    } else {
      candidates.push({
        domain: missing.domain,
        priority: missing.priority ?? "P2",
        question: DOMAIN_MERGED_QUESTIONS[missing.domain].question,
        rationale: DOMAIN_MERGED_QUESTIONS[missing.domain].rationale,
        isConflict: false,
        isQuotedUnclear: false,
      });
    }
  }

  // 3. Merge if the same domain has >= 3 unresolved decisions (keep conflicts separate so quotes stay explicit).
  const byDomain = new Map<BriefDomainKey, QuestionCandidate[]>();
  const finalCandidates: QuestionCandidate[] = [];

  for (const item of candidates) {
    if (item.isConflict) {
      finalCandidates.push(item);
      continue;
    }
    const group = byDomain.get(item.domain) ?? [];
    group.push(item);
    byDomain.set(item.domain, group);
  }

  for (const domainMeta of BRIEF_DOMAINS) {
    const group = byDomain.get(domainMeta.key) ?? [];
    if (group.length >= 3) {
      const hasP1 = group.some((g) => g.priority === "P1");
      const unclearWithQuote = group.find((g) => g.isQuotedUnclear);
      const merged = DOMAIN_MERGED_QUESTIONS[domainMeta.key];
      const question = unclearWithQuote
        ? `${merged.question} (${unclearWithQuote.question})`
        : merged.question;
      finalCandidates.push({
        domain: domainMeta.key,
        priority: hasP1 ? "P1" : "P2",
        question,
        rationale: merged.rationale,
        isConflict: false,
        isQuotedUnclear: Boolean(unclearWithQuote),
      });
    } else {
      finalCandidates.push(...group);
    }
  }

  // 4. Deterministic ordering: P1 before P2, conflicts first, then quoted unclear / catalog order.
  finalCandidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority === "P1" ? -1 : 1;
    if (a.isConflict !== b.isConflict) return a.isConflict ? -1 : 1;
    if (a.isQuotedUnclear !== b.isQuotedUnclear) {
      return a.isQuotedUnclear ? -1 : 1;
    }
    const orderA = a.decisionId ? (DECISION_ORDER.get(a.decisionId) ?? 99) : 50;
    const orderB = b.decisionId ? (DECISION_ORDER.get(b.decisionId) ?? 99) : 50;
    return orderA - orderB;
  });

  // 5. Enforce caps: P1 <= 6, total <= 12.
  const p1 = finalCandidates
    .filter((q) => q.priority === "P1")
    .slice(0, MAX_P1_QUESTIONS);
  const p2 = finalCandidates.filter((q) => q.priority === "P2");
  const capped = [...p1, ...p2].slice(0, MAX_TOTAL_QUESTIONS);

  return capped.map((item, idx) => ({
    id: `q-${idx + 1}`,
    priority: item.priority,
    domain: item.domain,
    question: item.question,
    rationale: item.rationale,
  }));
}

const QUESTION_POLISH_SYSTEM_PROMPT = `Rewrite each question to be polite, brief, and easy for a non-technical client to answer. Keep the meaning identical. Do not add new requirements, facts, or options not present. Keep any text inside “ ” unchanged. Return JSON: {"questions":[{"id":"...","text":"..."}]}.`;

const PolishedQuestionsResponseSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string().min(1),
      text: z.string().min(1),
    }),
  ),
});

export function isQuestionPolishEnabled(): boolean {
  return process.env.ENABLE_QUESTION_POLISH?.trim().toLowerCase() === "true";
}

function extractQuotedPhrases(text: string): string[] {
  const matches: string[] = [];
  const regex = /[“"]([^”"]+)[”"]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    matches.push(m[1]);
  }
  return matches;
}

/**
 * Optional tone-only LLM polish behind ENABLE_QUESTION_POLISH=true (off by default).
 * Preserves any quoted client phrases verbatim and falls back safely on any mismatch/error.
 */
export async function polishQuestionsTone(
  questions: PrioritizedQuestion[],
  options: {
    enabled?: boolean;
    timeoutMs?: number;
    polishCall?: (prompt: string) => Promise<string>;
  } = {},
): Promise<PrioritizedQuestion[]> {
  const enabled = options.enabled ?? isQuestionPolishEnabled();
  if (!enabled || questions.length === 0) {
    return questions;
  }

  const userPayload = JSON.stringify({
    questions: questions.map((q) => ({ id: q.id, text: q.question })),
  });
  const timeoutMs = options.timeoutMs ?? 10_000;

  let rawJson: string | null = null;
  try {
    if (options.polishCall) {
      rawJson = await options.polishCall(userPayload);
    } else {
      const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
      const groqKey = (process.env.GROQ_API_KEY ?? "").trim();
      if (geminiKey) {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const resp = await ai.models.generateContent({
          model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
          contents: userPayload,
          config: {
            systemInstruction: QUESTION_POLISH_SYSTEM_PROMPT,
            temperature: 0,
            responseMimeType: "application/json",
            abortSignal: AbortSignal.timeout(timeoutMs),
          },
        });
        rawJson = resp.text ?? null;
      } else if (groqKey) {
        const groq = new Groq({ apiKey: groqKey });
        const completion = await groq.chat.completions.create(
          {
            model: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
            temperature: 0,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: QUESTION_POLISH_SYSTEM_PROMPT },
              { role: "user", content: userPayload },
            ],
          },
          { signal: AbortSignal.timeout(timeoutMs) },
        );
        rawJson = completion.choices[0]?.message?.content ?? null;
      }
    }

    if (!rawJson) return questions;

    const cleaned = rawJson
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    const parsed = PolishedQuestionsResponseSchema.parse(JSON.parse(cleaned));
    const byId = new Map(parsed.questions.map((item) => [item.id, item.text]));

    return questions.map((orig) => {
      const polished = byId.get(orig.id)?.trim();
      if (!polished) return orig;
      const requiredQuotes = extractQuotedPhrases(orig.question);
      const keepsAllQuotes = requiredQuotes.every((phrase) =>
        polished.includes(phrase),
      );
      if (!keepsAllQuotes) return orig;
      return {
        ...orig,
        question: polished,
      };
    });
  } catch {
    return questions;
  }
}
