export const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 15;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getRateLimitConfig(): {
  maxRequests: number;
  windowMs: number;
} {
  return {
    maxRequests: parsePositiveInt(
      process.env.RATE_LIMIT_MAX_REQUESTS,
      DEFAULT_RATE_LIMIT_MAX_REQUESTS,
    ),
    windowMs: parsePositiveInt(
      process.env.RATE_LIMIT_WINDOW_MS,
      DEFAULT_RATE_LIMIT_WINDOW_MS,
    ),
  };
}

/**
 * Lightweight in-memory sliding-window per-IP rate limiter for stateless /api/analyze calls.
 */
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(options?: {
    maxRequests?: number;
    windowMs?: number;
    now?: () => number;
  }) {
    const envConfig = getRateLimitConfig();
    this.maxRequests = options?.maxRequests ?? envConfig.maxRequests;
    this.windowMs = options?.windowMs ?? envConfig.windowMs;
    this.now = options?.now ?? (() => Date.now());
  }

  check(key: string): RateLimitDecision {
    const currentTime = this.now();
    const cutoff = currentTime - this.windowMs;

    const existing = this.buckets.get(key);
    const activeTimestamps = existing
      ? existing.timestamps.filter((ts) => ts > cutoff)
      : [];

    if (activeTimestamps.length >= this.maxRequests) {
      this.buckets.set(key, { timestamps: activeTimestamps });
      const oldestActive = activeTimestamps[0];
      const retryAfterMs = Math.max(1, oldestActive + this.windowMs - currentTime);
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    activeTimestamps.push(currentTime);
    this.buckets.set(key, { timestamps: activeTimestamps });

    // Opportunistically prune stale IP buckets when map grows.
    if (this.buckets.size > 1_000) {
      for (const [ip, bucket] of this.buckets.entries()) {
        if (bucket.timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(ip);
        }
      }
    }

    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - activeTimestamps.length),
      retryAfterSeconds: 0,
    };
  }
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "anonymous";
}
