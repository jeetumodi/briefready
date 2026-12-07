export const DEFAULT_MAX_INPUT_CHARS = 10_000;
export const UNRESOLVED_FALLBACK = "To be confirmed";

/**
 * Matches Unicode Tag characters U+E0000 through U+E007F used in invisible
 * prompt-injection smuggling attacks.
 */
const UNICODE_TAG_REGEX = /[\u{E0000}-\u{E007F}]/gu;

/**
 * Matches literal <client_request> or </client_request> tags in untrusted text
 * so adversarial input cannot break out of the XML boundary.
 */
const DELIMITER_BREAKOUT_REGEX = /<\s*(\/?)\s*client_request\b([^>]*)>/gi;

export type HygieneErrorCode = "INVALID_TYPE" | "EMPTY_INPUT" | "INPUT_TOO_LONG";

export class HygieneError extends Error {
  readonly code: HygieneErrorCode;
  readonly maxChars?: number;
  readonly actualChars?: number;

  constructor(
    code: HygieneErrorCode,
    message: string,
    details?: { maxChars?: number; actualChars?: number },
  ) {
    super(message);
    this.name = "HygieneError";
    this.code = code;
    this.maxChars = details?.maxChars;
    this.actualChars = details?.actualChars;
  }
}

export interface HygieneResult {
  /** Original client text preserved for UI display and verbatim quote offsets. */
  displayText: string;
  /** Sanitized copy with hidden Unicode tag characters stripped for LLM analysis. */
  analysisText: string;
  /** Escaped payload wrapped inside <client_request>...</client_request> delimiters. */
  wrappedPrompt: string;
  /** Number of U+E0000-U+E007F characters removed from the analysis copy. */
  strippedTagCount: number;
  /** Number of embedded <client_request> tags neutralized to prevent delimiter escape. */
  escapedDelimiterCount: number;
  /** Enforced character limit for this run. */
  maxInputChars: number;
}

/** Resolve MAX_INPUT_CHARS from environment, falling back to 10,000. */
export function getMaxInputChars(): number {
  const raw = process.env.MAX_INPUT_CHARS;
  if (!raw) return DEFAULT_MAX_INPUT_CHARS;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_MAX_INPUT_CHARS;
}

/**
 * Layer 1 Input Hygiene (OWASP LLM01):
 * 1. Normalizes line endings once for consistent offset calculation.
 * 2. Enforces non-empty input and MAX_INPUT_CHARS cap.
 * 3. Strips hidden Unicode tags (U+E0000-U+E007F) on an isolated analysis copy
 *    without mutating displayText.
 * 4. Escapes embedded delimiter tags and wraps the payload in <client_request>.
 */
export function sanitizeClientRequest(
  rawInput: unknown,
  maxInputChars: number = getMaxInputChars(),
): HygieneResult {
  if (typeof rawInput !== "string") {
    throw new HygieneError(
      "INVALID_TYPE",
      "Client request text must be a string.",
    );
  }

  const displayText = rawInput.replace(/\r\n?/g, "\n");
  if (displayText.trim().length === 0) {
    throw new HygieneError(
      "EMPTY_INPUT",
      "Please paste a client message or project request before analyzing.",
    );
  }

  if (displayText.length > maxInputChars) {
    throw new HygieneError(
      "INPUT_TOO_LONG",
      `Request exceeds the ${maxInputChars.toLocaleString("en-US")}-character limit (${displayText.length.toLocaleString("en-US")} characters provided).`,
      { maxChars: maxInputChars, actualChars: displayText.length },
    );
  }

  let strippedTagCount = 0;
  const analysisText = displayText.replace(UNICODE_TAG_REGEX, () => {
    strippedTagCount += 1;
    return "";
  });

  if (analysisText.trim().length === 0) {
    throw new HygieneError(
      "EMPTY_INPUT",
      "Request contains no readable text after removing hidden control characters.",
    );
  }

  let escapedDelimiterCount = 0;
  const escapedForXml = analysisText.replace(
    DELIMITER_BREAKOUT_REGEX,
    (_full, slash: string, attrs: string) => {
      escapedDelimiterCount += 1;
      return `&lt;${slash}client_request${attrs}&gt;`;
    },
  );

  const wrappedPrompt = `<client_request>\n${escapedForXml}\n</client_request>`;

  return {
    displayText,
    analysisText,
    wrappedPrompt,
    strippedTagCount,
    escapedDelimiterCount,
    maxInputChars,
  };
}
