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
import { createCvStorage } from "@/lib/cv-storage";
import { applyForPosting, prepareCvUpload } from "@/lib/recruitment";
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
    storage: createCvStorage(),
  };
}

export type UploadRequestResult =
  | { ok: true; clientToken: string; key: string }
  | { ok: false; error: string };

export type ConfirmResult =
  | { ok: true }
  | { ok: false; error: string };

async function clientIp(): Promise<string> {
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return forwardedFor?.split(",")[0]?.trim() || "unknown";
}

// Step one of applying: validate the fields, charge the rate
// limit, and hand the browser a client token for Blob, scoped to
// the one exact pathname the CV must land on. The file goes
// straight to Blob — never through this function — because a
// serverless request body is capped at 4.5 MB and a 5 MB CV
// would not fit through it.
export async function requestCvUpload(
  postingId: string,
  values: ApplyFormValues,
): Promise<UploadRequestResult> {
  const errors = validateApplyForm(values);
  if (Object.keys(errors).length > 0) {
    return { ok: false, error: Object.values(errors)[0] ?? "invalid" };
  }
  if (!(await isApplyAllowed(await clientIp()))) {
    return { ok: false, error: "rateLimited" };
  }
  const result = await prepareCvUpload(stores(), postingId, values.email);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, clientToken: result.clientToken, key: result.key };
}

// Step two: the browser has uploaded the CV to Blob. The server verifies
// the object (exists, ≤ 5 MB, a real PDF) and only then creates
// the Applicant — no Applicant row ever exists without a verified
// CV. A key that does not belong to this posting is refused.
export async function confirmApplication(
  postingId: string,
  values: ApplyFormValues,
  key: string,
): Promise<ConfirmResult> {
  const errors = validateApplyForm(values);
  if (Object.keys(errors).length > 0) {
    return { ok: false, error: Object.values(errors)[0] ?? "invalid" };
  }
  if (!key.startsWith(`cvs/${postingId}/`)) {
    return { ok: false, error: "invalidCv" };
  }
  const result = await applyForPosting(stores(), postingId, {
    fullName: values.fullName,
    email: values.email,
    message: values.message,
    cvKey: key,
  });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true };
}
