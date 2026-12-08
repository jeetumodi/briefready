export const CANONICAL_DOMAIN_KEYS = [
  "deliverables",
  "features",
  "content",
  "audience_style",
  "technical",
  "timeline",
  "budget",
  "responsibilities_acceptance",
] as const;

export type CanonicalDomainKey = (typeof CANONICAL_DOMAIN_KEYS)[number];

export const DECISION_IDS = [
  "D1",
  "D2",
  "D3",
  "F1",
  "F2",
  "F3",
  "C1",
  "C2",
  "C3",
  "A1",
  "A2",
  "A3",
  "T1",
  "T2",
  "T3",
  "L1",
  "L2",
  "B1",
  "B2",
  "R1",
  "R2",
  "R3",
  "R4",
] as const;

export type DecisionId = (typeof DECISION_IDS)[number];

export type DecisionPriority = "P1" | "P2";

export interface DecisionCatalogEntry {
  id: DecisionId;
  domain: CanonicalDomainKey;
  label: string;
  description: string;
  priority: DecisionPriority;
}

/**
 * Fixed 23-decision catalog from docs/01_PIPELINE_LOGIC.md §2.
 * Missing decisions are computed deterministically from this catalog rather than guessed by the LLM.
 */
export const DECISION_CATALOG: readonly DecisionCatalogEntry[] = [
  {
    id: "D1",
    domain: "deliverables",
    label: "What is being built (type of thing)",
    description:
      "Concrete type of product, site, app, campaign, or deliverable being requested.",
    priority: "P1",
  },
  {
    id: "D2",
    domain: "deliverables",
    label: "Quantity / size (pages, screens, items)",
    description:
      "Explicit count or size such as number of pages, screens, templates, or deliverables.",
    priority: "P1",
  },
  {
    id: "D3",
    domain: "deliverables",
    label: "Delivery format / handover",
    description:
      "Expected output format or handover artifacts (live URL, repo, Figma files, docs).",
    priority: "P2",
  },
  {
    id: "F1",
    domain: "features",
    label: "Core features / functions",
    description:
      "Primary functional capabilities, workflows, or interactive behaviors needed in v1.",
    priority: "P1",
  },
  {
    id: "F2",
    domain: "features",
    label: "Third-party integrations / payments",
    description:
      "External APIs, payment processors (e.g., Stripe), CRM, EHR, or analytics integrations.",
    priority: "P2",
  },
  {
    id: "F3",
    domain: "features",
    label: "Accounts, roles, admin",
    description:
      "Authentication, login requirements, user roles, permissions, or admin dashboard needs.",
    priority: "P2",
  },
  {
    id: "C1",
    domain: "content",
    label: "Who supplies text/copy",
    description:
      "Explicit ownership of written copy, marketing text, or structured content.",
    priority: "P1",
  },
  {
    id: "C2",
    domain: "content",
    label: "Who supplies images / brand assets",
    description:
      "Ownership of photography, illustrations, logos, or brand asset files.",
    priority: "P2",
  },
  {
    id: "C3",
    domain: "content",
    label: "Languages",
    description:
      "Required language(s) or localization/translation scope for the deliverable.",
    priority: "P2",
  },
  {
    id: "A1",
    domain: "audience_style",
    label: "Target audience",
    description:
      "Intended end users, customer segment, or buyer group the product serves.",
    priority: "P2",
  },
  {
    id: "A2",
    domain: "audience_style",
    label: "Style references / brand look",
    description:
      "Visual direction, reference URLs, brand guidelines, or aesthetic look and feel.",
    priority: "P2",
  },
  {
    id: "A3",
    domain: "audience_style",
    label: "Devices / browsers",
    description:
      "Target platforms, screen sizes (mobile/desktop), or browser support requirements.",
    priority: "P2",
  },
  {
    id: "T1",
    domain: "technical",
    label: "Platform / stack constraints",
    description:
      "Required CMS, framework, language, app store, or technical stack constraints.",
    priority: "P2",
  },
  {
    id: "T2",
    domain: "technical",
    label: "Hosting / domain",
    description:
      "Where the product will be hosted, domain setup, or infrastructure ownership.",
    priority: "P2",
  },
  {
    id: "T3",
    domain: "technical",
    label: "Existing system to extend",
    description:
      "Pre-existing codebase, legacy portal, database, or website being replaced or extended.",
    priority: "P2",
  },
  {
    id: "L1",
    domain: "timeline",
    label: "Deadline (a concrete date)",
    description:
      "Explicit calendar launch date, event deadline, or concrete delivery timeframe.",
    priority: "P1",
  },
  {
    id: "L2",
    domain: "timeline",
    label: "Milestones / review points",
    description:
      "Intermediate checkpoints, sprint reviews, or phased delivery dates.",
    priority: "P2",
  },
  {
    id: "B1",
    domain: "budget",
    label: "Budget or rate",
    description:
      "Stated budget ceiling, fixed fee, hourly/day rate, or commercial cap.",
    priority: "P1",
  },
  {
    id: "B2",
    domain: "budget",
    label: "Payment terms",
    description:
      "Billing schedule, deposit percentage, invoicing cadence, or milestone payments.",
    priority: "P2",
  },
  {
    id: "R1",
    domain: "responsibilities_acceptance",
    label: "Who approves",
    description:
      "Named stakeholder or role with final sign-off authority for deliverables.",
    priority: "P2",
  },
  {
    id: "R2",
    domain: "responsibilities_acceptance",
    label: "Definition of done / acceptance",
    description:
      "Measurable criteria, QA checks, or conditions that mark the project complete.",
    priority: "P1",
  },
  {
    id: "R3",
    domain: "responsibilities_acceptance",
    label: "Revision rounds",
    description:
      "Included number of feedback or design/build revision cycles.",
    priority: "P2",
  },
  {
    id: "R4",
    domain: "responsibilities_acceptance",
    label: "Post-launch support",
    description:
      "Warranty window, ongoing maintenance, bug-fix coverage, or training after launch.",
    priority: "P2",
  },
] as const;

export const DECISION_MAP: Record<DecisionId, DecisionCatalogEntry> =
  Object.fromEntries(
    DECISION_CATALOG.map((entry) => [entry.id, entry]),
  ) as Record<DecisionId, DecisionCatalogEntry>;

export interface PromptCatalogEntry {
  id: DecisionId;
  domain: CanonicalDomainKey;
  label: string;
  description: string;
}

/** Minimal catalog projection injected into the LLM system prompt (`{{CATALOG_JSON}}`). */
export function getCatalogForPrompt(): PromptCatalogEntry[] {
  return DECISION_CATALOG.map(({ id, domain, label, description }) => ({
    id,
    domain,
    label,
    description,
  }));
}
