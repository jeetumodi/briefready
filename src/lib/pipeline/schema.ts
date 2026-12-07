import { z } from "zod";
import type { SmellCategory, SmellMatch } from "./smell-scanner.ts";

export const BRIEF_DOMAIN_KEYS = [
  "objectives",
  "deliverables",
  "features",
  "content_ownership",
  "timeline",
  "budget_constraints",
  "approver_roles",
  "definition_of_done",
] as const;

export type BriefDomainKey = (typeof BRIEF_DOMAIN_KEYS)[number];

export interface BriefDomainMetadata {
  key: BriefDomainKey;
  label: string;
  description: string;
  defaultPriority: "P1" | "P2";
}

export const BRIEF_DOMAINS: readonly BriefDomainMetadata[] = [
  {
    key: "objectives",
    label: "Objectives",
    description: "Core business goal, target audience, or problem solved.",
    defaultPriority: "P1",
  },
  {
    key: "deliverables",
    label: "Deliverables",
    description: "Concrete artifacts, pages, screens, or systems to ship.",
    defaultPriority: "P1",
  },
  {
    key: "features",
    label: "Features & Scope",
    description: "Specific functional capabilities, integrations, and workflows.",
    defaultPriority: "P2",
  },
  {
    key: "content_ownership",
    label: "Content Ownership",
    description: "Who supplies copy, branding, photography, data, or legal text.",
    defaultPriority: "P2",
  },
  {
    key: "timeline",
    label: "Timeline & Milestones",
    description: "Explicit launch target date, review checkpoints, or sprint cadence.",
    defaultPriority: "P1",
  },
  {
    key: "budget_constraints",
    label: "Budget & Constraints",
    description: "Pricing ceiling, billing model, hosting, or compliance constraints.",
    defaultPriority: "P1",
  },
  {
    key: "approver_roles",
    label: "Approver Roles",
    description: "Decision makers responsible for sign-off and feedback turnaround.",
    defaultPriority: "P1",
  },
  {
    key: "definition_of_done",
    label: "Definition of Done",
    description: "Measurable acceptance criteria, browser/QA targets, and handoff rules.",
    defaultPriority: "P2",
  },
] as const;

export const BRIEF_DOMAIN_MAP: Record<BriefDomainKey, BriefDomainMetadata> =
  Object.fromEntries(
    BRIEF_DOMAINS.map((domain) => [domain.key, domain]),
  ) as Record<BriefDomainKey, BriefDomainMetadata>;

export const BriefDomainKeySchema = z.enum(BRIEF_DOMAIN_KEYS);
export const AuditStatusSchema = z.enum(["Confirmed", "Unclear", "Missing"]);
export type AuditStatus = z.infer<typeof AuditStatusSchema>;

export const VerificationMethodSchema = z.enum([
  "exact",
  "normalized_exact",
  "fuzzy",
]);
export type VerificationMethod = z.infer<typeof VerificationMethodSchema>;

export const QuestionPrioritySchema = z.enum(["P1", "P2"]);
export type QuestionPriority = z.infer<typeof QuestionPrioritySchema>;

/**
 * NOTE: `source_quote` is intentionally declared BEFORE `summary` / `ambiguity_reason`
 * so autoregressive structured-output generation grounds the quote before labeling it.
 */
export const ConfirmedCandidateSchema = z.object({
  source_quote: z.string().min(1),
  domain: BriefDomainKeySchema,
  summary: z.string().min(1),
  deliverable_candidate: z.string().nullable().optional(),
});
export type ConfirmedCandidate = z.infer<typeof ConfirmedCandidateSchema>;

export const UnclearCandidateSchema = z.object({
  source_quote: z.string().min(1),
  domain: BriefDomainKeySchema,
  summary: z.string().min(1),
  ambiguity_reason: z.string().min(1),
});
export type UnclearCandidate = z.infer<typeof UnclearCandidateSchema>;

export const MissingDecisionSchema = z.object({
  domain: BriefDomainKeySchema,
  topic: z.string().min(1),
  impact: z.string().min(1),
  downgraded_from_quote: z.string().optional(),
});
export type MissingDecision = z.infer<typeof MissingDecisionSchema>;

export const PrioritizedQuestionSchema = z.object({
  id: z.string().min(1),
  priority: QuestionPrioritySchema,
  domain: BriefDomainKeySchema,
  question: z.string().min(1),
  rationale: z.string().min(1),
});
export type PrioritizedQuestion = z.infer<typeof PrioritizedQuestionSchema>;

/**
 * Permissive pre-normalization LLM output schema (used to parse raw LLM JSON
 * before clamping/padding questions into the strict 4-7 range).
 */
export const RawLlmExtractionSchema = z.object({
  confirmed_items: z.array(ConfirmedCandidateSchema),
  unclear_items: z.array(UnclearCandidateSchema),
  missing_decisions: z.array(MissingDecisionSchema),
  prioritized_questions: z.array(PrioritizedQuestionSchema).min(1).max(12),
});
export type RawLlmExtraction = z.infer<typeof RawLlmExtractionSchema>;

/** Strict LLM extraction contract enforcing 4-7 prioritized questions. */
export const LlmExtractionSchema = z.object({
  confirmed_items: z.array(ConfirmedCandidateSchema),
  unclear_items: z.array(UnclearCandidateSchema),
  missing_decisions: z.array(MissingDecisionSchema),
  prioritized_questions: z.array(PrioritizedQuestionSchema).min(4).max(7),
});
export type LlmExtraction = z.infer<typeof LlmExtractionSchema>;

export const VerifiedConfirmedItemSchema = z.object({
  id: z.string().min(1),
  source_quote: z.string().min(1),
  domain: BriefDomainKeySchema,
  summary: z.string().min(1),
  deliverable_candidate: z.string().nullable().optional(),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  verification_method: VerificationMethodSchema,
  similarity: z.number().min(0).max(1),
  needs_human_check: z.boolean(),
});
export type VerifiedConfirmedItem = z.infer<typeof VerifiedConfirmedItemSchema>;

export const VerifiedUnclearItemSchema = z.object({
  id: z.string().min(1),
  source_quote: z.string().min(1),
  domain: BriefDomainKeySchema,
  summary: z.string().min(1),
  ambiguity_reason: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  verification_method: VerificationMethodSchema,
  similarity: z.number().min(0).max(1),
  needs_human_check: z.boolean(),
});
export type VerifiedUnclearItem = z.infer<typeof VerifiedUnclearItemSchema>;

export const EvidenceQuoteRefSchema = z.object({
  quote: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  needs_human_check: z.boolean(),
});
export type EvidenceQuoteRef = z.infer<typeof EvidenceQuoteRefSchema>;

export const EditableBriefDomainEntrySchema = z.object({
  domain: BriefDomainKeySchema,
  label: z.string().min(1),
  status: AuditStatusSchema,
  value: z.string().min(1),
  evidence_quotes: z.array(EvidenceQuoteRefSchema),
});
export type EditableBriefDomainEntry = z.infer<
  typeof EditableBriefDomainEntrySchema
>;

export const EditableBriefSchema = z.object({
  objectives: EditableBriefDomainEntrySchema,
  deliverables: EditableBriefDomainEntrySchema,
  features: EditableBriefDomainEntrySchema,
  content_ownership: EditableBriefDomainEntrySchema,
  timeline: EditableBriefDomainEntrySchema,
  budget_constraints: EditableBriefDomainEntrySchema,
  approver_roles: EditableBriefDomainEntrySchema,
  definition_of_done: EditableBriefDomainEntrySchema,
});
export type EditableBrief = z.infer<typeof EditableBriefSchema>;

export const DeliverableChecklistItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  done: z.boolean(),
  source_quote: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  needs_human_check: z.boolean(),
});
export type DeliverableChecklistItem = z.infer<
  typeof DeliverableChecklistItemSchema
>;

const SmellCategorySchema = z.enum([
  "vague_adjective_adverb",
  "comparative",
  "loophole",
  "totality",
] satisfies readonly SmellCategory[]);

export const SmellMatchSchema: z.ZodType<SmellMatch> = z.object({
  id: z.string().min(1),
  term: z.string().min(1),
  matchedText: z.string().min(1),
  category: SmellCategorySchema,
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  reason: z.string().min(1),
});

export const LlmProviderSchema = z.enum([
  "gemini",
  "groq",
  "offline-fallback",
]);
export type LlmProvider = z.infer<typeof LlmProviderSchema>;

export const AnalysisMetaSchema = z.object({
  provider: LlmProviderSchema,
  model: z.string().min(1),
  downgraded_count: z.number().int().nonnegative(),
  stripped_unicode_tags: z.number().int().nonnegative(),
  escaped_delimiters: z.number().int().nonnegative(),
  latency_ms: z.number().nonnegative(),
  warnings: z.array(z.string()),
});
export type AnalysisMeta = z.infer<typeof AnalysisMetaSchema>;

export const VerifiedAnalysisResultSchema = z.object({
  display_text: z.string().min(1),
  confirmed_items: z.array(VerifiedConfirmedItemSchema),
  unclear_items: z.array(VerifiedUnclearItemSchema),
  missing_decisions: z.array(MissingDecisionSchema),
  prioritized_questions: z.array(PrioritizedQuestionSchema).min(4).max(7),
  smell_matches: z.array(SmellMatchSchema),
  editable_brief: EditableBriefSchema,
  deliverables_checklist: z.array(DeliverableChecklistItemSchema),
  meta: AnalysisMetaSchema,
});
export type VerifiedAnalysisResult = z.infer<
  typeof VerifiedAnalysisResultSchema
>;

const GEMINI_UNSUPPORTED_KEYS = new Set([
  "$schema",
  "minLength",
  "maxLength",
  "pattern",
]);

function stripUnsupportedGeminiSchemaKeys(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(stripUnsupportedGeminiSchemaKeys);
  }
  if (!node || typeof node !== "object") {
    return node;
  }

  const record = node as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (GEMINI_UNSUPPORTED_KEYS.has(key)) continue;
    cleaned[key] = stripUnsupportedGeminiSchemaKeys(value);
  }

  // Enforce source_quote generation before labels in Gemini structured outputs.
  if (
    cleaned.properties &&
    typeof cleaned.properties === "object" &&
    !Array.isArray(cleaned.properties)
  ) {
    const propKeys = Object.keys(cleaned.properties as Record<string, unknown>);
    if (propKeys.includes("source_quote")) {
      cleaned.propertyOrdering = [
        "source_quote",
        ...propKeys.filter((k) => k !== "source_quote"),
      ];
    } else {
      cleaned.propertyOrdering = propKeys;
    }
  }

  return cleaned;
}

/**
 * Generates a Gemini-compatible JSON Schema from LlmExtractionSchema with
 * `propertyOrdering` prioritizing `source_quote` first.
 */
export function buildGeminiExtractionJsonSchema(): Record<string, unknown> {
  const raw = z.toJSONSchema(LlmExtractionSchema, {
    target: "draft-2020-12",
  });
  return stripUnsupportedGeminiSchemaKeys(raw) as Record<string, unknown>;
}
