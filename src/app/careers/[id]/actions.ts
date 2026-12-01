"use server";

import { headers } from "next/headers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaApplicationStageRepository,
  PrismaAuditLogRepository,
  PrismaJobPostingRepository,
} from "@/lib/prisma-repositories";
import { isApplyAllowed } from "@/lib/rate-limit";
import { applyForPosting } from "@/lib/recruitment";
import {
  validateApplyForm,
  type ApplyFormValues,
} from "@/lib/recruitment-validation";

function stores() {
  const client = createPrismaClient();
  return {
    postings: new PrismaJobPostingRepository(client),
    stages: new PrismaApplicationStageRepository(client),
    applicants: new PrismaApplicantRepository(client),
    audit: new PrismaAuditLogRepository(client),
  };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export type ApplyFormState = {
  ok: boolean;
  errors: Partial<Record<keyof ApplyFormValues | "form", string>>;
  values: ApplyFormValues;
};

export async function submitApplication(
  postingId: string,
  prevState: ApplyFormState,
  formData: FormData,
): Promise<ApplyFormState> {
  const values: ApplyFormValues = {
    fullName: text(formData, "fullName"),
    email: text(formData, "email"),
    message: text(formData, "message"),
  };
  const errors = validateApplyForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const forwardedFor = (await headers()).get("x-forwarded-for");
  const ip = forwardedFor?.split(",")[0]?.trim() || "unknown";
  if (!(await isApplyAllowed(ip))) {
    return { ok: false, errors: { form: "rateLimited" }, values };
  }
  const result = await applyForPosting(stores(), postingId, {
    fullName: values.fullName,
    email: values.email,
    message: values.message,
  });
  if (!result.ok) {
    const field =
      result.error === "notFound"
        ? { form: "notFound" }
        : result.error === "duplicate"
          ? { form: "duplicate" }
          : { form: "unknown" };
    return { ok: false, errors: field, values };
  }
  return {
    ok: true,
    errors: {},
    values: { fullName: "", email: "", message: "" },
  };
}
