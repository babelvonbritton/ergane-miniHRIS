import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth, type Role } from "@/auth";
import type { FeatureLevel, FeatureModule } from "@/generated/client";
import {
  isOwnerAnywhere,
  resolveCompanyContext,
  type CompanyContext,
} from "./company-context";
import { loadEffectiveAccess } from "./effective-access";
import { enterTenantContext } from "./tenant-context";
import {
  canAdministerLeave,
  meetsLevel,
  type ModuleAccessMap,
} from "./feature-access";

export type { CompanyContext };

export async function requireSession(): Promise<Session> {
  const session = await auth();
  if (!session) redirect("/login");
  return session;
}

// The role comes from the membership in the current company,
// not from the session: one account can hold a different role
// in each company it belongs to.
export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await requireSession();
  const context = await resolveCompanyContext(session.user.id);
  if (!roles.includes(context.role)) redirect("/not-registered");
  return session;
}

export async function requireCompany(): Promise<CompanyContext> {
  const session = await requireSession();
  return resolveCompanyContext(session.user.id);
}

// Only a user who holds OWNER in at least one company may
// create a company or see the switcher; everyone else goes
// back to the dashboard.
export async function requireOwnerAnywhere(): Promise<CompanyContext> {
  const context = await requireCompany();
  if (!isOwnerAnywhere(context.memberships)) redirect("/app");
  return context;
}

export type AccessContext = CompanyContext & {
  access: ModuleAccessMap;
  // The modules this user's position set explicitly, so a gate
  // can tell a granted level from a template level.
  explicit: ReadonlySet<FeatureModule>;
};

// The caller's company context with their effective access: the
// role template with their position's rows winning per module.
// Pages that show or hide things by level use this; pages that
// only need the gate use requireModuleAccess.
export async function requireAccess(): Promise<AccessContext> {
  const context = await requireCompany();
  // The position lookup below runs under the full company:
  // without this entry it would run with no company set and
  // miss the user's position rows entirely. This entry covers
  // the lookup called from this body; the caller still enters
  // its own context for the queries it runs afterwards.
  enterTenantContext({
    userId: context.userId,
    companyId: context.companyId,
  });
  const { access, explicit } = await loadEffectiveAccess(
    context.userId,
    context.role,
    context.companyId,
  );
  return { ...context, access, explicit };
}

// The module gate: the caller's effective level for the module
// must reach the minimum, or they go back to the dashboard.
export async function requireModuleAccess(
  module: FeatureModule,
  minLevel: FeatureLevel,
): Promise<AccessContext> {
  const context = await requireAccess();
  if (!meetsLevel(context.access[module], minLevel)) redirect("/app");
  return context;
}

// The leave-administration gate: recording for others, cancelling
// for others, and managing leave types are an HR job, not a
// manager's. Managers keep deciding requests (LEAVE manage); only
// the HR+ tier, or a position row that explicitly set LEAVE to
// MANAGE, administers leave.
export async function requireLeaveAdmin(): Promise<AccessContext> {
  const context = await requireAccess();
  if (
    !canAdministerLeave(
      context.role,
      context.access.LEAVE,
      context.explicit.has("LEAVE"),
    )
  )
    redirect("/app");
  return context;
}
