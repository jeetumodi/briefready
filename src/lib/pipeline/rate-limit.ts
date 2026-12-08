import { createHash, randomUUID } from "node:crypto";

export const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 15;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const UPSTASH_FETCH_TIMEOUT_MS = 3_000;

export type RateLimitBackendKind = "upstash-redis" | "in-memory";

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  backend?: RateLimitBackendKind;
}

export interface RateLimiterBackend {
  readonly backend: RateLimitBackendKind;
  check(ip: string): Promise<RateLimitDecision>;
}

export interface UpstashRateLimitConfig {
  restUrl: string;
  restToken: string;
}

export type RateLimitFetchLike = typeof fetch;
export type EnvRecord = Record<string, string | undefined>;

interface BucketEntry {
  timestamps: number[];
}

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now - window
redis.call('ZREMRANGEBYSCORE', key, 0, cutoff)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldestScore = tonumber(oldest[2]) or now
  local retryAfterMs = math.max(1, oldestScore + window - now)
  return {0, 0, math.ceil(retryAfterMs / 1000)}
end
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
return {1, math.max(0, limit - (count + 1)), 0}
`.trim();

let loggedMissingUpstashWarning = false;

export function resetStartupRateLimitWarningForTests(): void {
  loggedMissingUpstashWarning = false;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getRateLimitConfig(env: EnvRecord = process.env): {
  maxRequests: number;
  windowMs: number;
} {
  return {
    maxRequests: parsePositiveInt(
      env.RATE_LIMIT_MAX_REQUESTS,
      DEFAULT_RATE_LIMIT_MAX_REQUESTS,
    ),
    windowMs: parsePositiveInt(
      env.RATE_LIMIT_WINDOW_MS,
      DEFAULT_RATE_LIMIT_WINDOW_MS,
    ),
  };
}

/**
 * Hashes client IPs with SHA-256 before storing in memory or Upstash keys
 * so raw user IPs are never persisted or exposed in logs.
 */
export function hashClientIp(ip: string, salt?: string): string {
  const effectiveSalt = salt ?? process.env.RATE_LIMIT_HASH_SALT ?? "";
  const normalizedIp = ip.trim() || "anonymous";
  return createHash("sha256")
    .update(`${effectiveSalt}:${normalizedIp}`)
    .digest("hex");
}

function isPlaceholderValue(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    lower.startsWith("your_") ||
    lower.includes("placeholder") ||
    lower.includes("example.upstash.io")
  );
}

export function getUpstashConfigFromEnv(
  env: EnvRecord = process.env,
): UpstashRateLimitConfig | null {
  const restUrl = (env.UPSTASH_REDIS_REST_URL ?? "").trim();
  const restToken = (env.UPSTASH_REDIS_REST_TOKEN ?? "").trim();

  if (
    !restUrl ||
    !restToken ||
    isPlaceholderValue(restUrl) ||
    isPlaceholderValue(restToken)
  ) {
    return null;
  }

  try {
    const parsed = new URL(restUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return {
      restUrl: restUrl.replace(/\/+$/, ""),
      restToken,
    };
  } catch {
    return null;
  }
}

/**
 * Lightweight in-memory sliding-window per-IP-hash rate limiter.
 */
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private readonly hashSalt: string | undefined;

  constructor(options?: {
    maxRequests?: number;
    windowMs?: number;
    now?: () => number;
    hashSalt?: string;
    env?: EnvRecord;
  }) {
    const envConfig = getRateLimitConfig(options?.env);
    this.maxRequests = options?.maxRequests ?? envConfig.maxRequests;
    this.windowMs = options?.windowMs ?? envConfig.windowMs;
    this.now = options?.now ?? (() => Date.now());
    this.hashSalt = options?.hashSalt ?? options?.env?.RATE_LIMIT_HASH_SALT;
  }

  check(ip: string): RateLimitDecision {
    const hashedKey = hashClientIp(ip, this.hashSalt);
    const currentTime = this.now();
    const cutoff = currentTime - this.windowMs;

    const existing = this.buckets.get(hashedKey);
    const activeTimestamps = existing
      ? existing.timestamps.filter((ts) => ts > cutoff)
      : [];

    if (activeTimestamps.length >= this.maxRequests) {
      this.buckets.set(hashedKey, { timestamps: activeTimestamps });
      const oldestActive = activeTimestamps[0];
      const retryAfterMs = Math.max(
        1,
        oldestActive + this.windowMs - currentTime,
      );
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        backend: "in-memory",
      };
    }

    activeTimestamps.push(currentTime);
    this.buckets.set(hashedKey, { timestamps: activeTimestamps });

    // Opportunistically prune stale hashed buckets when map grows.
    if (this.buckets.size > 1_000) {
      for (const [key, bucket] of this.buckets.entries()) {
        if (bucket.timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(key);
        }
      }
    }

    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - activeTimestamps.length),
      retryAfterSeconds: 0,
      backend: "in-memory",
    };
  }

  getStoredBucketKeys(): string[] {
    return Array.from(this.buckets.keys());
  }
}

/**
 * Distributed Upstash Redis REST sliding-window rate limiter (per SHA-256 IP hash).
 * Automatically fails open to InMemoryRateLimiter on transient Redis outages.
 */
export class UpstashRedisRateLimiter implements RateLimiterBackend {
  readonly backend = "upstash-redis" as const;

  private readonly restUrl: string;
  private readonly restToken: string;
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly hashSalt: string | undefined;
  private readonly now: () => number;
  private readonly fetchImpl: RateLimitFetchLike;
  private readonly fallback: InMemoryRateLimiter;
  private readonly warn: (message: string) => void;

  constructor(options: {
    restUrl: string;
    restToken: string;
    maxRequests?: number;
    windowMs?: number;
    hashSalt?: string;
    now?: () => number;
    fetchImpl?: RateLimitFetchLike;
    fallback?: InMemoryRateLimiter;
    warn?: (message: string) => void;
    env?: EnvRecord;
  }) {
    const envConfig = getRateLimitConfig(options.env);
    this.restUrl = options.restUrl.replace(/\/+$/, "");
    this.restToken = options.restToken;
    this.maxRequests = options.maxRequests ?? envConfig.maxRequests;
    this.windowMs = options.windowMs ?? envConfig.windowMs;
    this.hashSalt = options.hashSalt ?? options.env?.RATE_LIMIT_HASH_SALT;
    this.now = options.now ?? (() => Date.now());
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.warn = options.warn ?? ((msg) => console.warn(msg));
    this.fallback =
      options.fallback ??
      new InMemoryRateLimiter({
        maxRequests: this.maxRequests,
        windowMs: this.windowMs,
        now: this.now,
        hashSalt: this.hashSalt,
        env: options.env,
      });
  }

  async check(ip: string): Promise<RateLimitDecision> {
    const hashedIp = hashClientIp(ip, this.hashSalt);
    const redisKey = `briefready:rl:${hashedIp}`;
    const currentTime = this.now();
    const member = `${currentTime}:${randomUUID()}`;

    try {
      const response = await this.fetchImpl(this.restUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          "EVAL",
          SLIDING_WINDOW_LUA,
          "1",
          redisKey,
          String(currentTime),
          String(this.windowMs),
          String(this.maxRequests),
          member,
        ]),
        signal: AbortSignal.timeout(UPSTASH_FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        result?: unknown;
        error?: unknown;
      };

      if (payload.error || !Array.isArray(payload.result)) {
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : "Malformed Upstash REST response",
        );
      }

      const [allowedRaw, remainingRaw, retryAfterRaw] = payload.result;
      const allowed = Number(allowedRaw) === 1;
      const remaining = Math.max(0, Number(remainingRaw) || 0);
      const retryAfterSeconds = Math.max(0, Number(retryAfterRaw) || 0);

      return {
        allowed,
        limit: this.maxRequests,
        remaining,
        retryAfterSeconds,
        backend: "upstash-redis",
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.warn(
        `[rate-limit] Upstash Redis request failed (${detail}); falling back to in-memory limiter.`,
      );
      return this.fallback.check(ip);
    }
  }
}

export function createRateLimiter(options?: {
  env?: EnvRecord;
  maxRequests?: number;
  windowMs?: number;
  hashSalt?: string;
  now?: () => number;
  fetchImpl?: RateLimitFetchLike;
  warn?: (message: string) => void;
}): RateLimiterBackend {
  const env = options?.env ?? process.env;
  const hashSalt = options?.hashSalt ?? env.RATE_LIMIT_HASH_SALT;
  const upstashConfig = getUpstashConfigFromEnv(env);
  const inMemoryFallback = new InMemoryRateLimiter({
    maxRequests: options?.maxRequests,
    windowMs: options?.windowMs,
    now: options?.now,
    hashSalt,
    env,
  });

  if (upstashConfig) {
    return new UpstashRedisRateLimiter({
      restUrl: upstashConfig.restUrl,
      restToken: upstashConfig.restToken,
      maxRequests: options?.maxRequests,
      windowMs: options?.windowMs,
      hashSalt,
      now: options?.now,
      fetchImpl: options?.fetchImpl,
      fallback: inMemoryFallback,
      warn: options?.warn,
      env,
    });
  }

  const warnFn = options?.warn ?? ((msg) => console.warn(msg));
  if (options?.warn || !loggedMissingUpstashWarning) {
    loggedMissingUpstashWarning = true;
    warnFn(
      "[rate-limit] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not configured; using in-memory rate limiter fallback.",
    );
  }

  return {
    backend: "in-memory",
    async check(ip: string): Promise<RateLimitDecision> {
      return inMemoryFallback.check(ip);
    },
  };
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
