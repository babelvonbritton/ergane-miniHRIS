import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { logError } from "./error-log";

export type RateLimitDecision = {
  allowed: boolean;
  limit: number;
  remaining: number;
  reset: number;
};

export interface RateLimiter {
  check(key: string): Promise<RateLimitDecision>;
}

export class UpstashRateLimiter implements RateLimiter {
  private readonly limiter: Ratelimit;

  constructor(redis: Redis, prefix: string, limit: number) {
    this.limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limit, "10 m"),
      prefix,
    });
  }

  async check(key: string): Promise<RateLimitDecision> {
    const result = await this.limiter.limit(key);
    return {
      allowed: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  }
}

export class AllowAllRateLimiter implements RateLimiter {
  async check(): Promise<RateLimitDecision> {
    return { allowed: true, limit: 0, remaining: 0, reset: 0 };
  }
}

export function createAuthRateLimiter(): RateLimiter {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return new AllowAllRateLimiter();
  return new UpstashRateLimiter(new Redis({ url, token }), "ergane:auth", 10);
}

// The public apply form is the only unauthenticated write in the
// app, so it gets its own, tighter bucket: 5 applications per
// 10 minutes per IP. Like login, it fails open when Redis is
// down or unconfigured — the validation and duplicate checks
// still stand.
export function createApplyRateLimiter(): RateLimiter {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return new AllowAllRateLimiter();
  return new UpstashRateLimiter(
    new Redis({ url, token }),
    "ergane:apply",
    5,
  );
}

export async function isApplyAllowed(ip: string): Promise<boolean> {
  try {
    const decision = await createApplyRateLimiter().check(`apply:${ip}`);
    return decision.allowed;
  } catch (error) {
    // Rate limiting is best-effort: a Redis outage must not lock
    // anyone out of applying. The outage is still logged.
    await logError(null, { context: "rate-limit.apply", error });
    return true;
  }
}

export async function authRateLimitResponse(
  limiter: RateLimiter,
  ip: string,
): Promise<Response | null> {
  let decision: RateLimitDecision;
  try {
    decision = await limiter.check(`auth:${ip}`);
  } catch (error) {
    // Rate limiting is best-effort: a Redis outage must not lock
    // everyone out of login. The outage is still logged.
    await logError(null, { context: "rate-limit.auth", error });
    return null;
  }
  if (decision.allowed) return null;
  const retryAfter = Math.max(
    1,
    Math.ceil((decision.reset - Date.now()) / 1000),
  );
  return new Response("Too many login attempts. Try again later.", {
    status: 429,
    headers: { "Retry-After": String(retryAfter) },
  });
}
