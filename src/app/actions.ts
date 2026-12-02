"use server";

import { auth } from "@/auth";
import { resolveCompanyContextOrNull } from "@/lib/company-context";
import { logError } from "@/lib/error-log";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaErrorLogRepository } from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";

// Reports an error an error boundary caught: the boundary runs
// in the browser, so it hands the digest and message back here
// to be stored. Returns the reference code of the stored row, or
// null when there is nothing to store it under (no signed-in
// company); the boundary then falls back to showing the digest.
// A repeat report of the same digest inside the dedupe window
// returns the code already stored.
export async function reportErrorFromBoundary(input: {
  digest?: string;
  message?: string;
}): Promise<{ code: string | null }> {
  try {
    const session = await auth();
    if (!session) return { code: null };
    const context = await resolveCompanyContextOrNull(session.user.id);
    if (!context) return { code: null };
    enterTenantContext({ userId: context.userId, companyId: context.companyId });
    const client = createPrismaClient();
    const code = await logError(new PrismaErrorLogRepository(client), {
      context: "error-boundary",
      error: new Error(input.message || "Unknown error"),
      digest: input.digest ?? null,
    });
    return { code };
  } catch {
    return { code: null };
  }
}
