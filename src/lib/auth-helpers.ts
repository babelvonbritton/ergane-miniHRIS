import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth, type Role } from "@/auth";
import {
  isOwnerAnywhere,
  resolveCompanyContext,
  type CompanyContext,
} from "./company-context";
import { loadEffectiveAccess } from "./effective-access";
import { enterTenantContext } from "./tenant-context";
import type { Permission } from "./permissions";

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
  permissions: ReadonlySet<Permission>;
  // The permissions this user's position granted with a row, so
  // a gate can tell a granted permission from a template one.
  explicit: ReadonlySet<Permission>;
};

// The caller's company context with their effective permissions:
// the role template with their position's rows winning per
// permission. Pages that show or hide things by permission use
// this; pages that only need the gate use requirePermission.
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
  const { permissions, explicit } = await loadEffectiveAccess(
    context.userId,
    context.role,
    context.companyId,
  );
  return { ...context, permissions, explicit };
}

// The permission gate: the caller must hold at least one of the
// given permissions, or they go back to the dashboard. Most call
// sites pass exactly one; the payroll list passes two, because
// it shows runs to run viewers and own payslips to payslip
// viewers.
export async function requirePermission(
  ...permissions: Permission[]
): Promise<AccessContext> {
  const context = await requireAccess();
  if (!permissions.some((permission) => context.permissions.has(permission)))
    redirect("/app");
  return context;
}
