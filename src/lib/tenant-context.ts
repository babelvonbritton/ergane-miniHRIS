// The tenant context: which company the current request acts
// in, carried in AsyncLocalStorage so every database checkout
// in the request sees the same company without threading it
// through every call. The pool reads this store when it hands
// a connection out (see prisma.ts) and sets the Postgres
// session settings the row-level-security policies read.
import { AsyncLocalStorage } from "node:async_hooks";
import type { Role } from "@/generated/client";

export const COMPANY_COOKIE = "ergane-company";

export type TenantContext = {
  userId: string;
  companyId: string | null;
};

const storage = new AsyncLocalStorage<TenantContext>();

export function getTenantContext(): TenantContext | undefined {
  return storage.getStore();
}

// Sets the context for the rest of the current request. Used by
// the company resolution, which runs once per request; everything
// after it in the same request inherits the store.
export function enterTenantContext(context: TenantContext): void {
  storage.enterWith(context);
}

// Runs the work under an explicit context, for flows that know
// their company without a signed-in user: the public apply runs
// under the posting's company, the cron runs once per company.
export function withTenantContext<T>(
  context: TenantContext,
  fn: () => Promise<T>,
): Promise<T> {
  return storage.run(context, fn);
}

export type MembershipChoice = {
  companyId: string;
  companyName: string;
  role: Role;
  createdAt: Date;
};

// Picks the membership the request acts in: the cookie's company
// when it is one of the user's memberships, else the earliest
// membership (created first, id as the tie-break). A user with
// no memberships gets null, and the caller redirects them.
export function selectCurrentMembership(
  memberships: MembershipChoice[],
  cookieCompanyId: string | undefined,
): MembershipChoice | null {
  if (memberships.length === 0) return null;
  const sorted = [...memberships].sort(
    (a, b) =>
      a.createdAt.getTime() - b.createdAt.getTime() ||
      (a.companyId < b.companyId ? -1 : a.companyId > b.companyId ? 1 : 0),
  );
  return (
    sorted.find((m) => m.companyId === cookieCompanyId) ?? sorted[0]
  );
}

// True when the user holds OWNER in at least one company: the
// only users who may create a company or see the switcher.
export function isOwnerAnywhere(memberships: MembershipChoice[]): boolean {
  return memberships.some((m) => m.role === "OWNER");
}
