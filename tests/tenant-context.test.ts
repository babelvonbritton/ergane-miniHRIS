// The tenant-context entry rule, as a test. AsyncLocalStorage
// only carries a store down: an enterWith after an await inside
// a helper sets the store for that helper's continuation alone,
// and the caller keeps its own store. The v0.10.0 company
// resolution entered the full context that way, so every query
// after the resolution ran with no company at all (reads empty,
// writes refused by row-level security). The entry must happen
// in the body that runs the queries, right after the company is
// known; withTenantContext covers the work inside its callback.
import { describe, expect, it } from "vitest";
import {
  enterTenantContext,
  getTenantContext,
  withTenantContext,
} from "../src/lib/tenant-context";

async function resolveLikeTheOldCode(): Promise<{ companyId: string }> {
  enterTenantContext({ userId: "u1", companyId: null });
  await new Promise((resolve) => setTimeout(resolve, 0));
  enterTenantContext({ userId: "u1", companyId: "c2" });
  return { companyId: "c2" };
}

describe("tenant context entry", () => {
  it("an entry after an await inside a helper does not reach the caller", async () => {
    const resolved = await resolveLikeTheOldCode();
    expect(resolved.companyId).toBe("c2");
    expect(getTenantContext()).toEqual({ userId: "u1", companyId: null });
  });

  it("an entry in the caller's own body covers the work after it", async () => {
    const resolved = await resolveLikeTheOldCode();
    enterTenantContext({ userId: "u1", companyId: resolved.companyId });
    expect(getTenantContext()).toEqual({ userId: "u1", companyId: "c2" });
    const seen = await Promise.resolve(getTenantContext());
    expect(seen).toEqual({ userId: "u1", companyId: "c2" });
  });

  it("withTenantContext covers the work inside its callback", async () => {
    const seen = await withTenantContext(
      { userId: "u1", companyId: "c2" },
      async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
        return getTenantContext();
      },
    );
    expect(seen).toEqual({ userId: "u1", companyId: "c2" });
  });
});
