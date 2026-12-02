// One-time tokens for company creation: the form carries a
// token, and the first submit claims it. A double submit (or a
// retry after a successful create) returns the company that was
// already created instead of making a second one. Redis is a
// convenience, never a gate: when it is down or unconfigured,
// creation proceeds without it, and the database transaction
// alone keeps the company from being created twice in one
// request.
import { Redis } from "@upstash/redis";

export type CreationTokenClaim =
  | { status: "new" }
  | { status: "pending" }
  | { status: "done"; companyId: string };

export interface CreationIdempotency {
  claim(token: string): Promise<CreationTokenClaim>;
  complete(token: string, companyId: string): Promise<void>;
  release(token: string): Promise<void>;
}

const TOKEN_TTL_SECONDS = 60;

export class RedisCreationIdempotency implements CreationIdempotency {
  constructor(
    private readonly redis: Redis,
    private readonly prefix = "ergane:create-company",
  ) {}

  async claim(token: string): Promise<CreationTokenClaim> {
    const key = `${this.prefix}:${token}`;
    const claimed = await this.redis.set(key, "pending", {
      nx: true,
      ex: TOKEN_TTL_SECONDS,
    });
    if (claimed) return { status: "new" };
    const value = await this.redis.get<string>(key);
    if (typeof value === "string" && value !== "pending") {
      return { status: "done", companyId: value };
    }
    return { status: "pending" };
  }

  async complete(token: string, companyId: string): Promise<void> {
    await this.redis.set(
      `${this.prefix}:${token}`,
      companyId,
      { ex: TOKEN_TTL_SECONDS },
    );
  }

  async release(token: string): Promise<void> {
    await this.redis.del(`${this.prefix}:${token}`);
  }
}

// Null when Redis is not configured: the caller treats every
// claim as new and creation proceeds.
export function createCreationIdempotency(): CreationIdempotency | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new RedisCreationIdempotency(new Redis({ url, token }));
}
