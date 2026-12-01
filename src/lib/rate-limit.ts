import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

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

  constructor(redis: Redis) {
    this.limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, "10 m"),
      prefix: "ergane:auth",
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
  return new UpstashRateLimiter(new Redis({ url, token }));
}

export async function authRateLimitResponse(
  limiter: RateLimiter,
  ip: string,
): Promise<Response | null> {
  let decision: RateLimitDecision;
  try {
    decision = await limiter.check(`auth:${ip}`);
  } catch {
    // Rate limiting is best-effort: a Redis outage must not lock
    // everyone out of login.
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
