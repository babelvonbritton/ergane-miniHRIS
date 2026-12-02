"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireOwnerAnywhere } from "@/lib/auth-helpers";
import { createCompany } from "@/lib/company-creation";
import {
  normalizeCompanyCreateForm,
  validateCompanyCreateForm,
  type CompanyCreateFormValues,
} from "@/lib/company-validation";
import { createCreationIdempotency } from "@/lib/creation-idempotency";
import { logError } from "@/lib/error-log";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicationStageRepository,
  PrismaAuditLogRepository,
  PrismaCompanyMembershipRepository,
  PrismaCompanyRepository,
  PrismaErrorLogRepository,
  PrismaLeaveTypeRepository,
} from "@/lib/prisma-repositories";
import { COMPANY_COOKIE, enterTenantContext } from "@/lib/tenant-context";

export type CompanyCreateFormState = {
  ok: boolean;
  errors: Partial<
    Record<keyof CompanyCreateFormValues | "form", string>
  >;
  values: CompanyCreateFormValues;
};

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readValues(formData: FormData): CompanyCreateFormValues {
  return {
    name: text(formData, "name"),
    timezone: text(formData, "timezone"),
    employeeCodePrefix: text(formData, "employeeCodePrefix"),
  };
}

async function switchToCompany(companyId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COMPANY_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
}

// Creating a company: the creator becomes its Owner at once.
// The one-time token keeps a double submit from creating the
// company twice; Redis failing never blocks the create.
export async function createCompanyAction(
  prevState: CompanyCreateFormState,
  formData: FormData,
): Promise<CompanyCreateFormState> {
  const context = await requireOwnerAnywhere();
  enterTenantContext({ userId: context.userId, companyId: context.companyId });
  const values = readValues(formData);
  const errors = validateCompanyCreateForm(values);
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, values };
  }
  const token = text(formData, "token");
  const idempotency = token ? createCreationIdempotency() : null;
  if (idempotency) {
    try {
      const claim = await idempotency.claim(token);
      if (claim.status === "done") {
        await switchToCompany(claim.companyId);
        redirect("/app");
      }
      if (claim.status === "pending") {
        return {
          ok: false,
          errors: { form: "alreadySubmitted" },
          values,
        };
      }
    } catch {
      // Redis is a convenience, never a gate: fall through and
      // create without it.
    }
  }
  const client = createPrismaClient();
  let companyId: string;
  try {
    const company = await createCompany(
      async (fn) =>
        client.$transaction(async (tx) =>
          fn({
            companies: new PrismaCompanyRepository(tx),
            memberships: new PrismaCompanyMembershipRepository(tx),
            stages: new PrismaApplicationStageRepository(tx),
            leaveTypes: new PrismaLeaveTypeRepository(tx),
            audit: new PrismaAuditLogRepository(tx),
          }),
        ),
      context.userId,
      normalizeCompanyCreateForm(values),
    );
    companyId = company.id;
  } catch (error) {
    await logError(new PrismaErrorLogRepository(client), {
      context: "companies.create",
      error,
    });
    if (idempotency) {
      try {
        await idempotency.release(token);
      } catch {
        // The token expires on its own; a failed release only
        // delays the next retry by the token's lifetime.
      }
    }
    return { ok: false, errors: { form: "unknown" }, values };
  }
  if (idempotency) {
    try {
      await idempotency.complete(token, companyId);
    } catch {
      // The company already exists; a failed record only means
      // a retry would create it again instead of switching.
    }
  }
  await switchToCompany(companyId);
  redirect("/app");
}
