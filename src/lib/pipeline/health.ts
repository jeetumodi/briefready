import {
  ProviderCircuitBreaker,
  defaultCircuitBreaker,
  type CircuitState,
} from "./circuit-breaker.ts";
import {
  getUpstashConfigFromEnv,
  type EnvRecord,
  type RateLimitBackendKind,
} from "./rate-limit.ts";
import type { LlmProvider } from "./schema.ts";

export interface ProviderHealthDetail {
  configured: boolean;
  circuit: CircuitState;
  available: boolean;
  cooldown_remaining_seconds: number;
}

export interface HealthStatus {
  ok: true;
  providers: {
    gemini: ProviderHealthDetail;
    groq: ProviderHealthDetail;
  };
  mode: LlmProvider;
  rate_limit: {
    backend: RateLimitBackendKind;
  };
}

/**
 * Builds an unauthenticated health snapshot without leaking API keys or Redis tokens.
 */
export function buildHealthStatus(options?: {
  env?: EnvRecord;
  circuitBreaker?: ProviderCircuitBreaker;
}): HealthStatus {
  const env = options?.env ?? process.env;
  const breaker = options?.circuitBreaker ?? defaultCircuitBreaker;

  const geminiConfigured = Boolean(
    (env.GEMINI_API_KEY ?? "").trim().replace(/^["']+|["']+$/g, "").trim(),
  );
  const groqConfigured = Boolean(
    (env.GROQ_API_KEY ?? "").trim().replace(/^["']+|["']+$/g, "").trim(),
  );

  const geminiBreaker = breaker.getStatus("gemini");
  const groqBreaker = breaker.getStatus("groq");

  const geminiAvailable = geminiConfigured && geminiBreaker.state !== "open";
  const groqAvailable = groqConfigured && groqBreaker.state !== "open";

  const mode: LlmProvider = geminiAvailable
    ? "gemini"
    : groqAvailable
      ? "groq"
      : "offline-fallback";

  const rateLimitBackend: RateLimitBackendKind = getUpstashConfigFromEnv(env)
    ? "upstash-redis"
    : "in-memory";

  return {
    ok: true,
    providers: {
      gemini: {
        configured: geminiConfigured,
        circuit: geminiBreaker.state,
        available: geminiAvailable,
        cooldown_remaining_seconds: geminiBreaker.openRemainingSeconds,
      },
      groq: {
        configured: groqConfigured,
        circuit: groqBreaker.state,
        available: groqAvailable,
        cooldown_remaining_seconds: groqBreaker.openRemainingSeconds,
      },
    },
    mode,
    rate_limit: {
      backend: rateLimitBackend,
    },
  };
}
