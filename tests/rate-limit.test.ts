import { test, expect } from "vitest";
import {
  AllowAllRateLimiter,
  UpstashRateLimiter,
  authRateLimitResponse,
  createAuthRateLimiter,
} from "../src/lib/rate-limit";
import type { RateLimitDecision, RateLimiter } from "../src/lib/rate-limit";

function stubLimiter(decision: RateLimitDecision): RateLimiter {
  return {
    check: async () => decision,
  };
}

function throwingLimiter(): RateLimiter {
  return {
    check: async () => {
      throw new Error("redis down");
    },
  };
}

test("allow-all limiter always allows", async () => {
  const limiter: RateLimiter = new AllowAllRateLimiter();
  const decision = await limiter.check("auth:1.2.3.4");
  expect(decision.allowed).toBe(true);
});

test("allowed attempt returns no response", async () => {
  const response = await authRateLimitResponse(
    stubLimiter({ allowed: true, limit: 10, remaining: 9, reset: 0 }),
    "1.2.3.4",
  );
  expect(response).toBeNull();
});

test("denied attempt returns 429 with Retry-After", async () => {
  const response = await authRateLimitResponse(
    stubLimiter({
      allowed: false,
      limit: 10,
      remaining: 0,
      reset: Date.now() + 60000,
    }),
    "1.2.3.4",
  );
  expect(response?.status).toBe(429);
  expect(response?.headers.get("Retry-After")).toBe("60");
  expect(await response?.text()).toContain("Too many login attempts");
});

test("limiter failure fails open", async () => {
  const response = await authRateLimitResponse(
    throwingLimiter(),
    "1.2.3.4",
  );
  expect(response).toBeNull();
});

test("factory returns allow-all when Upstash is not configured", () => {
  const savedUrl = process.env.UPSTASH_REDIS_REST_URL;
  const savedToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    expect(createAuthRateLimiter()).toBeInstanceOf(AllowAllRateLimiter);
  } finally {
    if (savedUrl !== undefined)
      process.env.UPSTASH_REDIS_REST_URL = savedUrl;
    if (savedToken !== undefined)
      process.env.UPSTASH_REDIS_REST_TOKEN = savedToken;
  }
});

test("factory returns Upstash limiter when configured", () => {
  const savedUrl = process.env.UPSTASH_REDIS_REST_URL;
  const savedToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  try {
    expect(createAuthRateLimiter()).toBeInstanceOf(UpstashRateLimiter);
  } finally {
    if (savedUrl !== undefined)
      process.env.UPSTASH_REDIS_REST_URL = savedUrl;
    else delete process.env.UPSTASH_REDIS_REST_URL;
    if (savedToken !== undefined)
      process.env.UPSTASH_REDIS_REST_TOKEN = savedToken;
    else delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});
