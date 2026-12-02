"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { COMPANY_COOKIE, enterTenantContext } from "./tenant-context";
import { requireSession } from "./auth-helpers";
import { createPrismaClient } from "./prisma";
import { PrismaCompanyMembershipRepository } from "./prisma-repositories";

export async function signInWithGoogle(): Promise<void> {
  await signIn("google", { redirectTo: "/app" });
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}

// Switching companies only changes the cookie: the next
// request re-validates it against the user's memberships and
// every query runs under the resolved company, so two switches
// racing each other cannot leak data — each request carries
// exactly one cookie, and the cookie is only ever a hint.
export async function switchCompanyAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const companyId = formData.get("companyId");
  if (typeof companyId !== "string" || !companyId) redirect("/app");
  // The membership check reads the user's own rows, which the
  // row-level-security policy only allows once the user id is
  // set on the connection.
  enterTenantContext({ userId: session.user.id, companyId: null });
  const store = createPrismaClient();
  const membership = await new PrismaCompanyMembershipRepository(
    store,
  ).findByUserAndCompany(session.user.id, companyId);
  if (!membership) redirect("/app");
  const cookieStore = await cookies();
  cookieStore.set(COMPANY_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
  redirect("/app");
}
