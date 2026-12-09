import { GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";
import { z } from "zod";
import { DECISION_MAP, type DecisionId } from "./catalog.ts";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  normalizeEnvValue,
  resolveModelName,
} from "./llm-client.ts";
import {
  BRIEF_DOMAINS,
  type BriefDomainKey,
  type Claim,
  type MissingDecision,
  type PrioritizedQuestion,
  type QuestionPriority,
} from "./schema.ts";
import { isDelegatedDeferredTerm } from "./smell-scanner.ts";

export const MAX_ASK_FIRST_QUESTIONS = 5;
export const MAX_ASK_LATER_QUESTIONS = 7;
export const MAX_P1_QUESTIONS = MAX_ASK_FIRST_QUESTIONS + 1;
export const MAX_TOTAL_QUESTIONS = MAX_P1_QUESTIONS + MAX_ASK_LATER_QUESTIONS;
export const MAX_QUESTION_WORDS = 25;

export const BUNDLED_SCOPE_RISK_QUESTION =
  "Before we start, a few quick things so there are no surprises:\n1. Who pays for hosting and the domain?\n2. How many rounds of changes are included?\n3. Who looks after updates after launch?";

const BUNDLED_SCOPE_RISK_IDS = new Set<DecisionId>(["T2", "R3", "R4"]);

export type ReadinessVerdictLabel =
  | "Ready to start"
  | "Almost ready"
  | "Not ready yet — ask these first";

/**
 * Deterministic readiness verdict per docs/07_UX_SIMPLIFICATION_AND_THEMING.md §3:
 * - 0 open P1 -> "Ready to start"
 * - 1–2 open P1 -> "Almost ready"
 * - 3+ open P1 -> "Not ready yet — ask these first"
 */
export function getReadinessVerdict(
  input: number | ReadonlyArray<Pick<PrioritizedQuestion, "priority">>,
): ReadinessVerdictLabel {
  const openP1 =
    typeof input === "number"
      ? Math.max(0, Math.floor(input))
      : input.filter((q) => q.priority === "P1").length;

  if (openP1 <= 0) return "Ready to start";
  if (openP1 <= 2) return "Almost ready";
  return "Not ready yet — ask these first";
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function normalizeTypographicQuotes(text: string): string {
  return text.replace(/"([^"]+)"/g, "“$1”").replace(/"/g, "’");
}

function fitQuotedQuestion(
  prefix: string,
  rawQuote: string,
  suffix: string,
  maxWords = MAX_QUESTION_WORDS,
): string {
  const cleanQuote = normalizeTypographicQuotes(rawQuote.trim());
  const full = `${prefix}“${cleanQuote}”${suffix}`;
  if (countWords(full) <= maxWords) {
    return full;
  }

  const words = cleanQuote.split(/\s+/).filter(Boolean);
  let keep = words.length - 1;
  while (keep >= 1) {
    const candidate = `${prefix}“${words.slice(0, keep).join(" ")}…”${suffix}`;
    if (countWords(candidate) <= maxWords) {
      return candidate;
    }
    keep -= 1;
  }

  const fallbackTokens = full.split(/\s+/).slice(0, maxWords);
  return fallbackTokens.join(" ");
}

function capWords(text: string, maxWords = MAX_QUESTION_WORDS): string {
  const normalized = normalizeTypographicQuotes(text);
  if (countWords(normalized) <= maxWords) {
    return normalized;
  }
  const words = normalized.trim().split(/\s+/);
  const sliced = words.slice(0, maxWords).join(" ");
  return sliced.endsWith("?") ? sliced : `${sliced.replace(/[.,;:]+$/, "")}?`;
}

/**
 * Decisions that always produce a P1 ("Ask first") question when Missing or Unclear.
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

const UNMERGED_DOMAINS = new Set<BriefDomainKey>(["content"]);

const DECISION_ORDER = new Map<DecisionId, number>(
  (["D1", "D2", "F1", "L1", "B1", "C1", "R2", "D3", "F2", "F3", "C2", "C3", "A1", "A2", "A3", "T1", "T2", "T3", "L2", "B2", "R1", "R3", "R4"] as const).map(
    (id, index) => [id, index],
  ),
);

function inferDeliverableUnit(d1Quote?: string, claimQuote?: string): {
  unit: string;
  targetName: string;
} {
  if (claimQuote && /\bpages?\b/i.test(claimQuote)) {
    return { unit: "pages", targetName: "the site" };
  }
  if (claimQuote && /\bscreens?\b/i.test(claimQuote)) {
    return { unit: "screens", targetName: "the app" };
  }
  if (
    d1Quote &&
    /\b(?:app|mobile|ios|android|portal|dashboard|screen)\b/i.test(d1Quote)
  ) {
    return { unit: "screens", targetName: "the app" };
  }
  if (
    d1Quote &&
    /\b(?:website|site|landing|blog|store|ecommerce|e-commerce)\b/i.test(
      d1Quote,
    )
  ) {
    return { unit: "pages", targetName: "the site" };
  }
  return { unit: "pages", targetName: "the site" };
}

function buildMissingDecisionQuestion(
  decisionId: DecisionId,
  d1Quote?: string,
): { question: string; rationale: string } {
  switch (decisionId) {
    case "D1":
      return {
        question:
          "What are we building (website, web app, mobile app, or redesign)?",
        rationale: "Core deliverable type must be confirmed before scoping.",
      };
    case "D2": {
      const { unit, targetName } = inferDeliverableUnit(d1Quote);
      const subject = d1Quote
        ? `“${normalizeTypographicQuotes(d1Quote.trim())}”`
        : targetName;
      return {
        question: capWords(`How many ${unit} should ${subject} have? (1, 3–5, 6+)`),
        rationale: "Concrete quantity drives effort and estimate accuracy.",
      };
    }
    case "D3":
      return {
        question:
          "What should I hand over at the end (live site, code, or Figma)?",
        rationale: "Handover expectations prevent late delivery mismatches.",
      };
    case "F1":
      return {
        question: "Which 3–5 features must work on day one?",
        rationale: "Separating v1 must-haves prevents silent scope creep.",
      };
    case "F2":
      return {
        question:
          "Do you need payments, a CRM, analytics, or other integrations?",
        rationale: "External integrations add API, testing, and auth effort.",
      };
    case "F3":
      return {
        question:
          "Do users need login accounts, user roles, or an admin dashboard?",
        rationale: "Auth and roles significantly affect backend scope.",
      };
    case "C1":
      return {
        question: "Who will write the text for the pages?",
        rationale: "Clear copy ownership prevents launch delays.",
      };
    case "C2":
      return {
        question: "Who will send photos and the logo, and by when?",
        rationale: "Asset sourcing affects timeline and licensing costs.",
      };
    case "C3":
      return {
        question: "Which languages should the site support?",
        rationale: "Multi-language support alters layout and copy scope.",
      };
    case "A1":
      return {
        question: "Who is the target audience or main customer group?",
        rationale: "Target users guide UX, copy tone, and onboarding.",
      };
    case "A2":
      return {
        question: "Can you share 1–2 style examples or sites you like?",
        rationale: "Concrete visual references align design expectations.",
      };
    case "A3":
      return {
        question:
          "Which devices or browsers matter most (mobile, desktop, Safari, Chrome)?",
        rationale: "Device and browser targets set responsive QA scope.",
      };
    case "T1":
      return {
        question: "Do you require a specific platform, CMS, or tech stack?",
        rationale: "Stack constraints determine architecture and hosting fit.",
      };
    case "T2":
      return {
        question: "Who pays for hosting and the domain?",
        rationale: "Hosting and domain readiness are needed prior to launch.",
      };
    case "T3":
      return {
        question:
          "Is there an existing site or codebase this must connect to or replace?",
        rationale: "Legacy integration or migration changes scope.",
      };
    case "L1":
      return {
        question:
          "What date do you need this by? Is it fixed (launch, event) or flexible?",
        rationale: "Schedule dates determine phasing and feasibility.",
      };
    case "L2":
      return {
        question:
          "Are there milestone or review dates before the final launch?",
        rationale: "Checkpoints align review cadence and billing.",
      };
    case "B1":
      return {
        question: "What budget range should I plan around?",
        rationale: "Budget alignment prevents proposing out-of-range options.",
      };
    case "B2":
      return {
        question:
          "What payment schedule do you expect (e.g., deposit and final handover)?",
        rationale: "Commercial terms should be agreed before kickoff.",
      };
    case "R1":
      return {
        question: "Who will give final approval on completed work?",
        rationale: "Clear sign-off ownership prevents late-stage rework.",
      };
    case "R2":
      return {
        question: "What would make you say “this is finished”?",
        rationale: "Objective acceptance criteria establish a clear completion bar.",
      };
    case "R3":
      return {
        question: "How many rounds of changes are included?",
        rationale: "Explicit revision limits protect scope and schedule.",
      };
    case "R4":
      return {
        question: "Who looks after updates after launch?",
        rationale: "Post-launch support expectations should be scoped upfront.",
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

function fitConflictQuestion(
  rawA: string,
  rawB: string,
  maxWords = MAX_QUESTION_WORDS,
): string {
  const cleanA = normalizeTypographicQuotes(rawA.trim());
  const cleanB = normalizeTypographicQuotes(rawB.trim());
  const full = `You mention “${cleanA}” and “${cleanB}”. Which one applies?`;
  if (countWords(full) <= maxWords) {
    return full;
  }

  let wordsA = cleanA.split(/\s+/).filter(Boolean);
  let wordsB = cleanB.split(/\s+/).filter(Boolean);
  while (wordsA.length > 1 || wordsB.length > 1) {
    if (wordsB.length >= wordsA.length && wordsB.length > 1) {
      wordsB = wordsB.slice(0, -1);
    } else if (wordsA.length > 1) {
      wordsA = wordsA.slice(0, -1);
    }
    const labelA =
      wordsA.length < cleanA.split(/\s+/).filter(Boolean).length
        ? `${wordsA.join(" ")}…`
        : wordsA.join(" ");
    const labelB =
      wordsB.length < cleanB.split(/\s+/).filter(Boolean).length
        ? `${wordsB.join(" ")}…`
        : wordsB.join(" ");
    const candidate = `You mention “${labelA}” and “${labelB}”. Which one applies?`;
    if (countWords(candidate) <= maxWords) {
      return candidate;
    }
  }
  return `You mention “${wordsA.join(" ")}…” and “${wordsB.join(" ")}…”. Which one applies?`;
}

function buildDecisionSpecificUnclearQuestion(
  claim: Claim,
  d1Quote?: string,
): { question: string; rationale: string } | null {
  const quote = claim.quote ?? "";
  const tags = new Set(claim.smellTags);

  switch (claim.decisionId) {
    case "D1":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". What exact type of site or app are we building?",
        ),
        rationale: "Core deliverable type must be confirmed before scoping.",
      };
    case "D2": {
      const { unit, targetName } = inferDeliverableUnit(d1Quote, quote);
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          `. How many ${unit} should ${targetName} have? (1, 3–5, 6+)`,
        ),
        rationale: "Concrete quantity drives effort and estimate accuracy.",
      };
    }
    case "L1":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". What date do you need this by? Is it fixed (launch, event) or flexible?",
        ),
        rationale: "Concrete calendar dates determine planning and feasibility.",
      };
    case "B1":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". What budget range should I plan around?",
        ),
        rationale: "Budget alignment prevents proposing out-of-range options.",
      };
    case "C1":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". Who will write the text for the pages?",
        ),
        rationale: "Clear copy ownership prevents launch delays.",
      };
    case "C2":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". Who will send photos and the logo, and by when?",
        ),
        rationale: "Asset sourcing affects timeline and licensing costs.",
      };
    case "C3":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". Which languages should the site support?",
        ),
        rationale: "Multi-language support alters layout and copy scope.",
      };
    case "R2":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". What would make you say “this is finished”?",
        ),
        rationale: "Objective acceptance criteria establish a clear completion bar.",
      };
    case "F1":
      return {
        question: fitQuotedQuestion(
          "You said ",
          quote,
          ". Which 3–5 features must work on day one?",
        ),
        rationale: "Separating v1 must-haves prevents silent scope creep.",
      };
    case "A2":
      if (tags.has("deferred")) {
        return {
          question: fitQuotedQuestion(
            "You said ",
            quote,
            " about the design. Can you share 1–2 sites you like so we're aligned?",
          ),
          rationale: "The client left design direction open; concrete links align style.",
        };
      }
      return null;
    default:
      return null;
  }
}

/**
 * Unclear question template priority per §3:
 * 1. Conflict
 * 2. Decision-specific template
 * 3. Smell template (deferred, relative_date, hedge, unquantified, vague)
 * 4. Generic fallback
 */
function buildUnclearClaimQuestion(
  claim: Claim,
  d1Quote?: string,
): {
  question: string;
  rationale: string;
  isConflict: boolean;
} {
  const quote = claim.quote ?? "";
  const tags = new Set(claim.smellTags);

  // 1. Conflict
  if (tags.has("conflict")) {
    const pair = extractConflictPair(claim);
    if (pair) {
      return {
        question: fitConflictQuestion(pair[0], pair[1]),
        rationale:
          "Conflicting statements in the request must be resolved before scoping.",
        isConflict: true,
      };
    }
    return {
      question: fitQuotedQuestion(
        "You wrote ",
        quote,
        " alongside conflicting details. Which one applies?",
      ),
      rationale:
        "Conflicting statements in the request must be resolved before scoping.",
      isConflict: true,
    };
  }

  // 2. Decision-specific template
  const decisionSpecific = buildDecisionSpecificUnclearQuestion(claim, d1Quote);
  if (decisionSpecific) {
    return {
      ...decisionSpecific,
      isConflict: false,
    };
  }

  // 3. Smell template
  if (tags.has("deferred")) {
    const delegated = isDelegatedDeferredTerm(quote);
    return {
      question: delegated
        ? fitQuotedQuestion(
            "You said ",
            quote,
            ". Which option should we confirm in writing?",
          )
        : fitQuotedQuestion(
            "You said ",
            quote,
            ". What choice should we lock in here?",
          ),
      rationale: delegated
        ? "The client left this to you. Get the choice confirmed in writing."
        : "The client left this open.",
      isConflict: false,
    };
  }

  if (tags.has("relative_date")) {
    return {
      question: fitQuotedQuestion(
        "You wrote ",
        quote,
        ". Which calendar date does that mean?",
      ),
      rationale: "Relative timeframes need a concrete calendar date.",
      isConflict: false,
    };
  }

  if (tags.has("hedge")) {
    return {
      question: fitQuotedQuestion(
        "You said ",
        quote,
        ". Is this required or optional?",
      ),
      rationale: "Hedged wording leaves scope inclusion undecided.",
      isConflict: false,
    };
  }

  if (tags.has("unquantified")) {
    return {
      question: fitQuotedQuestion("You wrote ", quote, ". Roughly how many?"),
      rationale: "Unquantified scope needs an approximate count to estimate.",
      isConflict: false,
    };
  }

  if (tags.has("vague")) {
    return {
      question: fitQuotedQuestion(
        "You said ",
        quote,
        ". Can you share 2 examples you like?",
      ),
      rationale: "Subjective wording needs concrete examples or measurable criteria.",
      isConflict: false,
    };
  }

  // 4. Generic fallback
  return {
    question: fitQuotedQuestion(
      "You wrote ",
      quote,
      ". Could you clarify what this means for scope?",
    ),
    rationale: "Clarifying this wording ensures accurate scope alignment.",
    isConflict: false,
  };
}

const DOMAIN_MERGED_QUESTIONS: Record<
  BriefDomainKey,
  { question: string; rationale: string }
> = {
  deliverables: {
    question:
      "What are we building, how many pages or screens, and what should I hand over?",
    rationale: "Multiple deliverable decisions are unresolved in the request.",
  },
  features: {
    question:
      "Which 3–5 features must launch first, and do you need login or integrations?",
    rationale: "Multiple feature and integration decisions are unresolved.",
  },
  content: {
    question: "Who will write the text for the pages?",
    rationale: "Copy ownership is unstated in the request.",
  },
  audience_style: {
    question:
      "Who is the target audience, what style examples do you like, and which devices matter?",
    rationale: "Audience, design direction, and device targets are unresolved.",
  },
  technical: {
    question:
      "Do you require a specific platform, stack, or connection to an existing system?",
    rationale: "Technical stack and existing-system details are unstated.",
  },
  timeline: {
    question:
      "What date do you need this by, and are there review dates before launch?",
    rationale: "Deadline and milestone schedule are unresolved.",
  },
  budget: {
    question:
      "What budget range should I plan around, and what payment schedule works?",
    rationale: "Budget range and payment terms are unresolved.",
  },
  responsibilities_acceptance: {
    question:
      "Who gives final approval, and what would make you say “this is finished”?",
    rationale: "Approval and acceptance terms are unresolved.",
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
  sortOrder?: number;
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
 * per docs/07_UX_SIMPLIFICATION_AND_THEMING.md §3.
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
  const unsettledScopeRiskIds = new Set<DecisionId>();
  const conflictedScopeRiskIds = new Set<DecisionId>();

  // 1. Unclear claims (respecting priority: conflict > decision-specific > smell > generic).
  for (const claim of params.claims) {
    if (claim.status !== "unclear") continue;
    if (claim.decisionId) {
      seenDecisionIds.add(claim.decisionId);
    }

    const built = buildUnclearClaimQuestion(claim, d1Quote);

    if (claim.decisionId && BUNDLED_SCOPE_RISK_IDS.has(claim.decisionId)) {
      if (built.isConflict) {
        conflictedScopeRiskIds.add(claim.decisionId);
      } else {
        // Non-conflict unclear T2/R3/R4 folds into the bundled "Before we start" item.
        unsettledScopeRiskIds.add(claim.decisionId);
        continue;
      }
    }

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
      sortOrder: claim.decisionId
        ? (DECISION_ORDER.get(claim.decisionId) ?? 99)
        : 50,
    });
  }

  // 2. Missing catalog decisions.
  for (const missing of params.missingDecisions) {
    const decisionId = missing.decision_id;
    if (decisionId) {
      if (seenDecisionIds.has(decisionId)) continue;
      seenDecisionIds.add(decisionId);

      if (BUNDLED_SCOPE_RISK_IDS.has(decisionId)) {
        if (!conflictedScopeRiskIds.has(decisionId)) {
          unsettledScopeRiskIds.add(decisionId);
        }
        continue;
      }

      const tpl = buildMissingDecisionQuestion(decisionId, d1Quote);
      candidates.push({
        domain: DECISION_MAP[decisionId].domain,
        decisionId,
        priority: resolveQuestionPriority({ decisionId, isConflict: false }),
        question: tpl.question,
        rationale: tpl.rationale,
        isConflict: false,
        isQuotedUnclear: false,
        sortOrder: DECISION_ORDER.get(decisionId) ?? 99,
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

  // 3. Merge if the same domain has >= 3 missing (unquoted) decisions, keeping conflicts, quoted client phrases, and content split.
  const byDomain = new Map<BriefDomainKey, QuestionCandidate[]>();
  const finalCandidates: QuestionCandidate[] = [];

  for (const item of candidates) {
    if (
      item.isConflict ||
      item.isQuotedUnclear ||
      UNMERGED_DOMAINS.has(item.domain)
    ) {
      finalCandidates.push(item);
      continue;
    }
    const group = byDomain.get(item.domain) ?? [];
    group.push(item);
    byDomain.set(item.domain, group);
  }

  for (const domainMeta of BRIEF_DOMAINS) {
    if (UNMERGED_DOMAINS.has(domainMeta.key)) continue;
    const group = byDomain.get(domainMeta.key) ?? [];
    if (group.length >= 3) {
      const hasP1 = group.some((g) => g.priority === "P1");
      const merged = DOMAIN_MERGED_QUESTIONS[domainMeta.key];
      const minOrder = Math.min(
        ...group.map((g) =>
          g.sortOrder ?? (g.decisionId ? (DECISION_ORDER.get(g.decisionId) ?? 99) : 50),
        ),
      );
      finalCandidates.push({
        domain: domainMeta.key,
        priority: hasP1 ? "P1" : "P2",
        question: capWords(merged.question),
        rationale: merged.rationale,
        isConflict: false,
        isQuotedUnclear: false,
        sortOrder: minOrder,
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
    const orderA =
      a.sortOrder ?? (a.decisionId ? (DECISION_ORDER.get(a.decisionId) ?? 99) : 50);
    const orderB =
      b.sortOrder ?? (b.decisionId ? (DECISION_ORDER.get(b.decisionId) ?? 99) : 50);
    return orderA - orderB;
  });

  // 5. Enforce §3 limits: Ask first <= 5 (+ 1 bundled T2/R3/R4 item if unsettled), Ask later <= 7.
  const regularP1 = finalCandidates
    .filter((q) => q.priority === "P1")
    .slice(0, MAX_ASK_FIRST_QUESTIONS);

  const bundledScopeRiskDomain: BriefDomainKey =
    unsettledScopeRiskIds.size === 1 && unsettledScopeRiskIds.has("T2")
      ? "technical"
      : "responsibilities_acceptance";

  const askFirst =
    unsettledScopeRiskIds.size > 0
      ? [
          ...regularP1,
          {
            domain: bundledScopeRiskDomain,
            priority: "P1" as const,
            question: BUNDLED_SCOPE_RISK_QUESTION,
            rationale:
              "Hosting, revision rounds, and post-launch maintenance prevent common project overruns.",
          },
        ]
      : regularP1;

  const askLater = finalCandidates
    .filter((q) => q.priority === "P2")
    .slice(0, MAX_ASK_LATER_QUESTIONS);

  return [...askFirst, ...askLater].map((item, idx) => ({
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
      const geminiKey = normalizeEnvValue(process.env.GEMINI_API_KEY);
      const groqKey = normalizeEnvValue(process.env.GROQ_API_KEY);
      if (geminiKey) {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const resp = await ai.models.generateContent({
          model: resolveModelName(
            process.env.GEMINI_MODEL,
            DEFAULT_GEMINI_MODEL,
          ),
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
        const groqModel = resolveModelName(
          process.env.GROQ_MODEL,
          DEFAULT_GROQ_MODEL,
        );
        const groq = new Groq({ apiKey: groqKey });
        const completion = await groq.chat.completions.create(
          {
            model: groqModel,
            temperature: 0,
            max_completion_tokens: 2_048,
            ...(groqModel.startsWith("openai/gpt-oss")
              ? { reasoning_effort: "low" as const }
              : {}),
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
