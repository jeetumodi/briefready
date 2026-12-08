export const DEFAULT_CIRCUIT_FAILURE_THRESHOLD = 3;
export const DEFAULT_CIRCUIT_COOLDOWN_MS = 60_000;

export type CircuitProvider = "gemini" | "groq";
export type CircuitState = "closed" | "open" | "half_open";

export interface ProviderCircuitStatus {
  state: CircuitState;
  consecutiveFailures: number;
  openRemainingSeconds: number;
}

interface ProviderBreakerRecord {
  consecutiveFailures: number;
  openedUntilMs: number | null;
}

/**
 * Per-provider circuit breaker: after 3 consecutive failed request cycles,
 * skips that provider for 60s before allowing a half-open recovery probe.
 */
export class ProviderCircuitBreaker {
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;
  private readonly records: Record<CircuitProvider, ProviderBreakerRecord> = {
    gemini: { consecutiveFailures: 0, openedUntilMs: null },
    groq: { consecutiveFailures: 0, openedUntilMs: null },
  };

  constructor(options?: {
    failureThreshold?: number;
    cooldownMs?: number;
    now?: () => number;
  }) {
    this.failureThreshold =
      options?.failureThreshold ?? DEFAULT_CIRCUIT_FAILURE_THRESHOLD;
    this.cooldownMs = options?.cooldownMs ?? DEFAULT_CIRCUIT_COOLDOWN_MS;
    this.now = options?.now ?? (() => Date.now());
  }

  getStatus(provider: CircuitProvider): ProviderCircuitStatus {
    const record = this.records[provider];
    if (record.openedUntilMs === null) {
      return {
        state: "closed",
        consecutiveFailures: record.consecutiveFailures,
        openRemainingSeconds: 0,
      };
    }

    const remainingMs = record.openedUntilMs - this.now();
    if (remainingMs > 0) {
      return {
        state: "open",
        consecutiveFailures: record.consecutiveFailures,
        openRemainingSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
      };
    }

    return {
      state: "half_open",
      consecutiveFailures: record.consecutiveFailures,
      openRemainingSeconds: 0,
    };
  }

  canRequest(provider: CircuitProvider): {
    allowed: boolean;
    status: ProviderCircuitStatus;
  } {
    const status = this.getStatus(provider);
    return {
      allowed: status.state !== "open",
      status,
    };
  }

  recordSuccess(provider: CircuitProvider): void {
    this.records[provider] = {
      consecutiveFailures: 0,
      openedUntilMs: null,
    };
  }

  recordFailure(provider: CircuitProvider): ProviderCircuitStatus {
    const record = this.records[provider];
    const nextFailures = record.consecutiveFailures + 1;
    const wasOpenOrHalfOpen = record.openedUntilMs !== null;

    if (wasOpenOrHalfOpen || nextFailures >= this.failureThreshold) {
      this.records[provider] = {
        consecutiveFailures: nextFailures,
        openedUntilMs: this.now() + this.cooldownMs,
      };
    } else {
      this.records[provider] = {
        consecutiveFailures: nextFailures,
        openedUntilMs: null,
      };
    }

    return this.getStatus(provider);
  }

  reset(provider?: CircuitProvider): void {
    if (provider) {
      this.records[provider] = {
        consecutiveFailures: 0,
        openedUntilMs: null,
      };
      return;
    }
    this.records.gemini = { consecutiveFailures: 0, openedUntilMs: null };
    this.records.groq = { consecutiveFailures: 0, openedUntilMs: null };
  }
}

export const defaultCircuitBreaker = new ProviderCircuitBreaker();
