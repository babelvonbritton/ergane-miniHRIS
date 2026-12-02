import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/client";
import { createPrismaClient } from "./prisma";
import { PrismaCompanyMembershipRepository } from "./prisma-repositories";
import {
  COMPANY_COOKIE,
  enterTenantContext,
  selectCurrentMembership,
} from "./tenant-context";
import type { MembershipWithCompany } from "./repositories";

export { isOwnerAnywhere } from "./tenant-context";

export type CompanyContext = {
  userId: string;
  role: Role;
  companyId: string;
  companyName: string;
  memberships: MembershipWithCompany[];
};

// The company the request acts in: the cookie's company when it
// is one of the user's memberships, else the earliest
// membership. Cached per request, so every guard in one render
// reads it once. This function only enters the userId-only
// context, which covers the memberships query below: the full
// context is NOT entered here, because an enterWith after an
// await inside this cached helper never reaches the caller,
// and every query after the resolution would run with no
// company. The caller enters the full context in its own body
// right after this returns (see requireAccess and the call
// sites). Null when the user belongs to no company: the caller
// decides the response (a redirect for pages, a 401 for API
// routes).
export const resolveCompanyContextOrNull = cache(
  async (userId: string): Promise<CompanyContext | null> => {
    enterTenantContext({ userId, companyId: null });
    const store = createPrismaClient();
    const memberships = new PrismaCompanyMembershipRepository(store);
    const all = await memberships.listByUser(userId);
    const cookieStore = await cookies();
    const membership = selectCurrentMembership(
      all,
      cookieStore.get(COMPANY_COOKIE)?.value,
    );
    if (!membership) return null;
    return {
      userId,
      role: membership.role,
      companyId: membership.companyId,
      companyName: membership.companyName,
      memberships: all,
    };
  },
);

// The page variant: a user with no memberships is not
// registered anywhere and goes to /not-registered.
export const resolveCompanyContext = cache(
  async (userId: string): Promise<CompanyContext> => {
    const context = await resolveCompanyContextOrNull(userId);
    if (!context) redirect("/not-registered");
    return context;
  },
);
