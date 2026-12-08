import { z } from "zod";
import {
  CANONICAL_DOMAIN_KEYS,
  DECISION_IDS,
  type CanonicalDomainKey,
} from "./catalog.ts";
import type { SmellCategory, SmellMatch } from "./smell-scanner.ts";

export const BRIEF_DOMAIN_KEYS = CANONICAL_DOMAIN_KEYS;

export type BriefDomainKey = CanonicalDomainKey;

export interface BriefDomainMetadata {
  key: BriefDomainKey;
  label: string;
  description: string;
  defaultPriority: "P1" | "P2";
}

export const BRIEF_DOMAINS: readonly BriefDomainMetadata[] = [
  {
    key: "deliverables",
    label: "Deliverables",
    description: "What is being built, quantities (pages/screens), and delivery format.",
    defaultPriority: "P1",
  },
  {
    key: "features",
    label: "Features & Scope",
    description: "Core functional capabilities, third-party integrations, and user roles.",
    defaultPriority: "P1",
  },
  {
    key: "content",
    label: "Content",
    description: "Who supplies text/copy, images/brand assets, and required languages.",
    defaultPriority: "P1",
  },
  {
    key: "audience_style",
    label: "Audience & Style",
    description: "Target audience, visual/brand references, and target devices/browsers.",
    defaultPriority: "P2",
  },
  {
    key: "technical",
    label: "Technical Constraints",
    description: "Platform/stack constraints, hosting/domain setup, and existing systems.",
    defaultPriority: "P2",
  },
  {
    key: "timeline",
    label: "Timeline & Milestones",
    description: "Concrete deadline dates and intermediate milestone review points.",
    defaultPriority: "P1",
  },
  {
    key: "budget",
    label: "Budget & Payment",
    description: "Approved budget or rate ceiling and payment/billing terms.",
    defaultPriority: "P1",
  },
  {
    key: "responsibilities_acceptance",
    label: "Responsibilities & Acceptance",
    description: "Approver roles, definition of done, revision rounds, and post-launch support.",
    defaultPriority: "P1",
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

export const SourceIdSchema = z.enum(["A", "B"]);
export type SourceId = z.infer<typeof SourceIdSchema>;

export const SourceDocumentSchema = z.object({
  id: SourceIdSchema,
  label: z.string().min(1),
  text: z.string(),
});
export type SourceDocument = z.infer<typeof SourceDocumentSchema>;

export const DecisionIdSchema = z.enum(DECISION_IDS);

export const ExtraItemTypeSchema = z.enum([
  "deliverable",
  "feature",
  "constraint",
  "date",
  "responsibility",
]);
export type ExtraItemType = z.infer<typeof ExtraItemTypeSchema>;

export const RawLlmDecisionSchema = z.object({
  id: DecisionIdSchema,
  settled: z.boolean(),
  quote: z.string().nullable().default(null),
  source_id: SourceIdSchema.optional(),
  vague: z.boolean().default(false),
  hedged: z.boolean().default(false),
  conflict_quotes: z.array(z.string()).default([]),
});

export const LlmDecisionSchema = z.object({
  id: DecisionIdSchema,
  settled: z.boolean(),
  quote: z.string().nullable(),
  source_id: SourceIdSchema.optional(),
  vague: z.boolean(),
  hedged: z.boolean(),
  conflict_quotes: z.array(z.string()),
});
export type LlmDecisionResult = z.infer<typeof LlmDecisionSchema>;

export const LlmExtraItemSchema = z.object({
  quote: z.string().min(1),
  domain: BriefDomainKeySchema,
  type: ExtraItemTypeSchema,
  source_id: SourceIdSchema.optional(),
});
export type LlmExtraItem = z.infer<typeof LlmExtraItemSchema>;

/**
 * Permissive pre-normalization LLM output schema per docs/02_LLM_PROMPTS.md.
 */
export const RawLlmExtractionSchema = z.object({
  decisions: z.array(RawLlmDecisionSchema),
  extra_items: z.array(LlmExtraItemSchema).default([]),
});
export type RawLlmExtraction = z.infer<typeof RawLlmExtractionSchema>;

/** Strict LLM extraction contract matching docs/02_LLM_PROMPTS.md. */
export const LlmExtractionSchema = z.object({
  decisions: z.array(LlmDecisionSchema),
  extra_items: z.array(LlmExtraItemSchema),
});
export type LlmExtraction = z.infer<typeof LlmExtractionSchema>;

export const MissingDecisionSchema = z.object({
  domain: BriefDomainKeySchema,
  decision_id: DecisionIdSchema.optional(),
  priority: QuestionPrioritySchema.optional(),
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

export const VerifiedConfirmedItemSchema = z.object({
  id: z.string().min(1),
  decision_id: DecisionIdSchema.optional(),
  source_quote: z.string().min(1),
  source_id: SourceIdSchema.optional(),
  domain: BriefDomainKeySchema,
  summary: z.string().min(1),
  deliverable_candidate: z.string().nullable().optional(),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  verification_method: VerificationMethodSchema,
  similarity: z.number().min(0).max(1),
  needs_human_check: z.boolean(),
  duplicate_span: z.boolean().optional(),
});
export type VerifiedConfirmedItem = z.infer<typeof VerifiedConfirmedItemSchema>;

export const VerifiedUnclearItemSchema = z.object({
  id: z.string().min(1),
  decision_id: DecisionIdSchema.optional(),
  source_quote: z.string().min(1),
  source_id: SourceIdSchema.optional(),
  domain: BriefDomainKeySchema,
  summary: z.string().min(1),
  ambiguity_reason: z.string().min(1),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  verification_method: VerificationMethodSchema,
  similarity: z.number().min(0).max(1),
  needs_human_check: z.boolean(),
  duplicate_span: z.boolean().optional(),
});
export type VerifiedUnclearItem = z.infer<typeof VerifiedUnclearItemSchema>;

export const EvidenceQuoteRefSchema = z.object({
  quote: z.string().min(1),
  source_id: SourceIdSchema.optional(),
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
  original_value: z.string().optional(),
  user_added: z.boolean().optional(),
  evidence_quotes: z.array(EvidenceQuoteRefSchema),
});
export type EditableBriefDomainEntry = z.infer<
  typeof EditableBriefDomainEntrySchema
>;

export const EditableBriefSchema = z.object({
  deliverables: EditableBriefDomainEntrySchema,
  features: EditableBriefDomainEntrySchema,
  content: EditableBriefDomainEntrySchema,
  audience_style: EditableBriefDomainEntrySchema,
  technical: EditableBriefDomainEntrySchema,
  timeline: EditableBriefDomainEntrySchema,
  budget: EditableBriefDomainEntrySchema,
  responsibilities_acceptance: EditableBriefDomainEntrySchema,
});
export type EditableBrief = z.infer<typeof EditableBriefSchema>;

export const DeliverableChecklistItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  done: z.boolean(),
  status: z.enum(["confirmed", "unclear"]).optional(),
  source_quote: z.string().min(1),
  source_id: SourceIdSchema.optional(),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  needs_human_check: z.boolean(),
});
export type DeliverableChecklistItem = z.infer<
  typeof DeliverableChecklistItemSchema
>;

export const ClaimStatusSchema = z.enum(["confirmed", "unclear", "missing"]);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const ClaimMatchTypeSchema = z.enum(["exact", "normalized", "fuzzy"]);
export type ClaimMatchType = z.infer<typeof ClaimMatchTypeSchema>;

export const ClaimSchema = z.object({
  id: z.string().min(1),
  domain: BriefDomainKeySchema,
  decisionId: DecisionIdSchema.optional(),
  status: ClaimStatusSchema,
  quote: z.string().optional(),
  sourceId: SourceIdSchema.optional(),
  start: z.number().int().nonnegative().optional(),
  end: z.number().int().positive().optional(),
  matchType: ClaimMatchTypeSchema.optional(),
  duplicateSpan: z.boolean().optional(),
  smellTags: z.array(z.string()),
  reason: z.string(),
  userOverridden: z.boolean().optional(),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const DiscardedQuoteSchema = z.object({
  quote: z.string(),
  why: z.string().min(1),
  decisionId: DecisionIdSchema.optional(),
  domain: BriefDomainKeySchema.optional(),
  sourceId: SourceIdSchema.optional(),
});
export type DiscardedQuote = z.infer<typeof DiscardedQuoteSchema>;

export const VerificationStatsSchema = z.object({
  verified: z.number().int().nonnegative(),
  discarded: z.number().int().nonnegative(),
  exact: z.number().int().nonnegative(),
  normalized: z.number().int().nonnegative(),
  fuzzy: z.number().int().nonnegative(),
});
export type VerificationStats = z.infer<typeof VerificationStatsSchema>;

const SmellCategorySchema = z.enum([
  "vague_adjective_adverb",
  "comparative",
  "loophole",
  "totality",
  "relative_date",
  "deferred",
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
  claims: z.array(ClaimSchema),
  discarded: z.array(DiscardedQuoteSchema),
  stats: VerificationStatsSchema,
  confirmed_items: z.array(VerifiedConfirmedItemSchema),
  unclear_items: z.array(VerifiedUnclearItemSchema),
  missing_decisions: z.array(MissingDecisionSchema),
  prioritized_questions: z.array(PrioritizedQuestionSchema).max(13),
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
  "default",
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

  // Enforce quote generation before ambiguity flags in Gemini structured outputs.
  if (
    cleaned.properties &&
    typeof cleaned.properties === "object" &&
    !Array.isArray(cleaned.properties)
  ) {
    const propKeys = Object.keys(cleaned.properties as Record<string, unknown>);
    if (propKeys.includes("quote")) {
      const prefix = ["id", "settled"].filter((k) => propKeys.includes(k));
      cleaned.propertyOrdering = [
        ...prefix,
        "quote",
        ...propKeys.filter((k) => k !== "quote" && !prefix.includes(k)),
      ];
    } else {
      cleaned.propertyOrdering = propKeys;
    }
  }

  return cleaned;
}

/**
 * Generates a Gemini-compatible JSON Schema from LlmExtractionSchema with
 * `propertyOrdering` prioritizing `quote` before ambiguity flags.
 */
export function buildGeminiExtractionJsonSchema(): Record<string, unknown> {
  const raw = z.toJSONSchema(LlmExtractionSchema, {
    target: "draft-2020-12",
  });
  return stripUnsupportedGeminiSchemaKeys(raw) as Record<string, unknown>;
}
