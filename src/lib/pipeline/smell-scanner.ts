export type SmellCategory =
  | "vague_adjective_adverb"
  | "comparative"
  | "loophole"
  | "totality";

export interface SmellMatch {
  id: string;
  term: string;
  matchedText: string;
  category: SmellCategory;
  start: number;
  end: number;
  reason: string;
}

interface SmellRule {
  category: SmellCategory;
  label: string;
  reason: string;
  terms: readonly string[];
}

const SMELL_RULES: readonly SmellRule[] = [
  {
    category: "loophole",
    label: "Loophole / Open-Ended Clause",
    reason:
      "ISO 29148 loophole term leaves scope or acceptance criteria unenforceable.",
    terms: [
      "whenever possible",
      "where appropriate",
      "when appropriate",
      "to be determined",
      "or something",
      "and so on",
      "if possible",
      "if necessary",
      "as applicable",
      "as required",
      "as needed",
      "when needed",
      "approximately",
      "kind of",
      "sort of",
      "roughly",
      "ideally",
      "around",
      "maybe",
      "etc.",
      "etc",
      "tbd",
    ],
  },
  {
    category: "vague_adjective_adverb",
    label: "Subjective Adjective / Adverb",
    reason:
      "ISO 29148 subjective qualifier lacks measurable acceptance criteria or concrete targets.",
    terms: [
      "state-of-the-art",
      "user-friendly",
      "high-quality",
      "high quality",
      "professional",
      "seamlessly",
      "intuitively",
      "efficiently",
      "optimally",
      "seamless",
      "intuitive",
      "efficient",
      "scalable",
      "flexible",
      "minimal",
      "optimal",
      "quickly",
      "modern",
      "simple",
      "robust",
      "easily",
      "clean",
      "sleek",
      "fast",
      "asap",
      "easy",
      "nice",
      "good",
      "great",
    ],
  },
  {
    category: "comparative",
    label: "Unanchored Comparative",
    reason:
      "ISO 29148 comparative lacks an explicit baseline or quantifiable delta.",
    terms: [
      "improved",
      "enhanced",
      "stronger",
      "simpler",
      "cheaper",
      "faster",
      "easier",
      "higher",
      "better",
      "lower",
      "more",
      "less",
    ],
  },
  {
    category: "totality",
    label: "Unbounded Totality",
    reason:
      "ISO 29148 absolute quantifier implies unbounded scope unless exceptions are stated.",
    terms: [
      "everything",
      "completely",
      "everyone",
      "entirely",
      "nothing",
      "always",
      "nobody",
      "every",
      "never",
      "fully",
      "none",
      "100%",
      "all",
    ],
  },
];

interface CompiledRule {
  category: SmellCategory;
  reason: string;
  regex: RegExp;
}

function escapeRegexLiteral(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
}

function buildCompiledRules(): CompiledRule[] {
  // Flatten rules with multi-word terms prioritized so longer phrases claim spans first.
  const entries = SMELL_RULES.flatMap((rule) =>
    rule.terms.map((term) => ({
      category: rule.category,
      reason: rule.reason,
      term,
    })),
  ).sort((a, b) => b.term.length - a.term.length);

  return entries.map((entry) => ({
    category: entry.category,
    reason: entry.reason,
    regex: new RegExp(
      `(?<![A-Za-z0-9_])${escapeRegexLiteral(entry.term)}(?![A-Za-z0-9_])`,
      "gi",
    ),
  }));
}

const COMPILED_RULES = buildCompiledRules();

function overlapsExisting(
  occupied: Array<{ start: number; end: number }>,
  start: number,
  end: number,
): boolean {
  return occupied.some((span) => start < span.end && end > span.start);
}

/**
 * Layer 2 Deterministic Smell Scanner (ISO/IEC/IEEE 29148):
 * Scans untrusted client text for ambiguous qualifiers, comparatives,
 * loopholes, and totality terms, returning non-overlapping [start, end] offsets.
 */
export function scanRequirementsSmells(text: string): SmellMatch[] {
  if (!text) return [];

  const matches: SmellMatch[] = [];
  const occupied: Array<{ start: number; end: number }> = [];

  for (const rule of COMPILED_RULES) {
    rule.regex.lastIndex = 0;
    let execResult: RegExpExecArray | null;
    while ((execResult = rule.regex.exec(text)) !== null) {
      const matchedText = execResult[0];
      const start = execResult.index;
      const end = start + matchedText.length;

      if (overlapsExisting(occupied, start, end)) {
        continue;
      }

      occupied.push({ start, end });
      matches.push({
        id: "",
        term: matchedText.toLowerCase(),
        matchedText,
        category: rule.category,
        start,
        end,
        reason: rule.reason,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start || a.end - b.end);
  return matches.map((match, index) => ({
    ...match,
    id: `smell-${index + 1}`,
  }));
}
