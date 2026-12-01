import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth, type Role } from "@/auth";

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
