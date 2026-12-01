import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth, type Role } from "@/auth";
import { canManageEmployees, canManagePayroll, canManageRecruitment } from "./access";

export async function requireSession(): Promise<Session> {
  const session = await auth();
  if (!session) redirect("/login");
  return session;
}

export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await requireSession();
  if (!roles.includes(session.user.role)) redirect("/not-registered");
  return session;
}

export type CompanyContext = {
  userId: string;
  role: Role;
  companyId: string;
};

export async function requireCompany(): Promise<CompanyContext> {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) redirect("/app");
  return { userId: session.user.id, role: session.user.role, companyId };
}

export async function requireManageEmployees(): Promise<CompanyContext> {
  const context = await requireCompany();
  if (!canManageEmployees(context.role)) redirect("/app");
  return context;
}

export async function requireManagePayroll(): Promise<CompanyContext> {
  const context = await requireCompany();
  if (!canManagePayroll(context.role)) redirect("/app");
  return context;
}

export async function requireManageRecruitment(): Promise<CompanyContext> {
  const context = await requireCompany();
  if (!canManageRecruitment(context.role)) redirect("/app");
  return context;
}
