import { NextResponse } from "next/server";
import { HygieneError, sanitizeClientRequest } from "@/lib/pipeline/hygiene";
import { extractBriefSignals } from "@/lib/pipeline/llm-client";
import { polishQuestionsTone } from "@/lib/pipeline/questions";
import {
  InMemoryRateLimiter,
  extractClientIp,
} from "@/lib/pipeline/rate-limit";
import { scanRequirementsSmells } from "@/lib/pipeline/smell-scanner";
import { verifyAndAssemble } from "@/lib/pipeline/span-verifier";

let rateLimiter: InMemoryRateLimiter | null = null;

function getRateLimiter(): InMemoryRateLimiter {
  if (!rateLimiter) {
    rateLimiter = new InMemoryRateLimiter();
  }
  return rateLimiter;
}

export async function POST(request: Request) {
  const startedAt = performance.now();

  const clientIp = extractClientIp(request);
  const limitDecision = getRateLimiter().check(clientIp);
  if (!limitDecision.allowed) {
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait before submitting another analysis.",
        code: "RATE_LIMIT_EXCEEDED",
        retryAfterSeconds: limitDecision.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limitDecision.retryAfterSeconds),
          "X-RateLimit-Limit": String(limitDecision.limit),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "Invalid JSON request body.",
        code: "INVALID_JSON",
      },
      { status: 400 },
    );
  }

  const rawText =
    body && typeof body === "object" && "text" in body
      ? (body as { text: unknown }).text
      : undefined;

  // Strict 3-layer execution sequence:
  // 1. hygiene -> 2. smell-scanner -> 3. llm-client -> 4. span-verifier
  try {
    const hygiene = sanitizeClientRequest(rawText);
    const smells = scanRequirementsSmells(hygiene.displayText);
    const llmOutcome = await extractBriefSignals({
      wrappedPrompt: hygiene.wrappedPrompt,
      displayText: hygiene.displayText,
      smells,
    });

    const assembled = verifyAndAssemble({
      displayText: hygiene.displayText,
      extraction: llmOutcome.extraction,
      smells,
      provider: llmOutcome.provider,
      model: llmOutcome.model,
      strippedUnicodeTags: hygiene.strippedTagCount,
      escapedDelimiters: hygiene.escapedDelimiterCount,
      latencyMs: performance.now() - startedAt,
      warnings: llmOutcome.warnings,
    });

    const polishedQuestions = await polishQuestionsTone(
      assembled.prioritized_questions,
    );
    const result =
      polishedQuestions === assembled.prioritized_questions
        ? assembled
        : { ...assembled, prioritized_questions: polishedQuestions };

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "X-RateLimit-Limit": String(limitDecision.limit),
        "X-RateLimit-Remaining": String(limitDecision.remaining),
      },
    });
  } catch (error) {
    if (error instanceof HygieneError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          maxChars: error.maxChars,
          actualChars: error.actualChars,
        },
        { status: 400 },
      );
    }

    const message =
      error instanceof Error ? error.message : "Unexpected analysis error.";
    return NextResponse.json(
      {
        error: "Failed to analyze project request.",
        code: "PIPELINE_ERROR",
        detail: message,
      },
      { status: 500 },
    );
  }
}
