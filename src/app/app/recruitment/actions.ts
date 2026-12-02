"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostingStatus, Role } from "@/generated/client";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaApplicationStageRepository,
  PrismaAuditLogRepository,
  PrismaCompanyMembershipRepository,
  PrismaCompanyRepository,
  PrismaDepartmentRepository,
  PrismaEmployeeRepository,
  PrismaInvitationRepository,
  PrismaJobPostingRepository,
  PrismaPositionRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import {
  hireApplicant,
  type HireInput,
} from "@/lib/recruitment";
import {
  closesAtToDate,
  validateHireForm,
  validateNotesForm,
  validatePostingForm,
  type HireFormValues,
  type PostingFormValues,
} from "@/lib/recruitment-validation";
import type {
  ApplicantDetails,
  JobPostingDetails,
} from "@/lib/repositories";
import { enterTenantContext } from "@/lib/tenant-context";

function stores() {
  const client = createPrismaClient();
  return {
    users: new PrismaUserRepository(client),
    memberships: new PrismaCompanyMembershipRepository(client),
    employees: new PrismaEmployeeRepository(client),
    departments: new PrismaDepartmentRepository(client),
    positions: new PrismaPositionRepository(client),
    companies: new PrismaCompanyRepository(client),
    invitations: new PrismaInvitationRepository(client),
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

function auditPosting(record: JobPostingDetails) {
  return {
    title: record.title,
    description: record.description,
    responsibilities: record.responsibilities,
    requirements: record.requirements,
    salaryMin: record.salaryMin,
    salaryMax: record.salaryMax,
    closesAt: record.closesAt?.toISOString() ?? null,
    status: record.status,
  };
}

function toNullableInt(value: string): number | null {
  const trimmed = value.trim();
  return trimmed ? Number(trimmed) : null;
}

function readPostingValues(formData: FormData): PostingFormValues {
  return {
    title: text(formData, "title"),
    description: text(formData, "description"),
    responsibilities: text(formData, "responsibilities"),
    requirements: text(formData, "requirements"),
    salaryMin: text(formData, "salaryMin"),
    salaryMax: text(formData, "salaryMax"),
    closesAt: text(formData, "closesAt"),
    status: text(formData, "status"),
  };
}

function toPostingInput(values: PostingFormValues, timeZone: string) {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    responsibilities: values.responsibilities.trim() || null,
    requirements: values.requirements.trim() || null,
    salaryMin: toNullableInt(values.salaryMin),
    salaryMax: toNullableInt(values.salaryMax),
    closesAt: values.closesAt.trim()
      ? closesAtToDate(values.closesAt, timeZone)
      : null,
    status: values.status as PostingStatus,
  };
}

export type PostingFormState = {
  ok: boolean;
  errors: Partial<Record<keyof PostingFormValues | "form", string>>;
  values: PostingFormValues;
};

export async function createPosting(
  prevState: PostingFormState,
  formData: FormData,
): Promise<PostingFormState> {
  const { userId, companyId } = await requireModuleAccess("RECRUITMENT", "MANAGE");
  enterTenantContext({ userId, companyId });
  const values = readPostingValues(formData);
  const errors = validatePostingForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { postings, companies, audit } = stores();
  const timezone =
    (await companies.findTimezone(companyId)) ?? "UTC";
  const created = await postings.create(
    companyId,
    toPostingInput(values, timezone),
  );
  await audit.write({
    actorId: userId,
    companyId,
    action: "posting.create",
    entity: "JobPosting",
    entityId: created.id,
    after: auditPosting(created),
  });
  redirect(`/app/recruitment/${created.id}`);
}

export async function updatePosting(
  id: string,
  prevState: PostingFormState,
  formData: FormData,
): Promise<PostingFormState> {
  const { userId, companyId } = await requireModuleAccess("RECRUITMENT", "MANAGE");
  enterTenantContext({ userId, companyId });
  const values = readPostingValues(formData);
  const errors = validatePostingForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { postings, companies, audit } = stores();
  const before = await postings.findById(id, companyId);
  if (!before) {
    return { ok: false, errors: { form: "notFound" }, values };
  }
  const timezone =
    (await companies.findTimezone(companyId)) ?? "UTC";
  const updated = await postings.update(
    id,
    companyId,
    toPostingInput(values, timezone),
  );
  await audit.write({
    actorId: userId,
    companyId,
    action: "posting.update",
    entity: "JobPosting",
    entityId: updated.id,
    before: auditPosting(before),
    after: auditPosting(updated),
  });
  redirect(`/app/recruitment/${updated.id}`);
}

export type MoveResult = { ok: boolean; error?: string };

export async function moveApplicant(
  applicantId: string,
  stageId: string,
): Promise<MoveResult> {
  const { userId, companyId } = await requireModuleAccess("RECRUITMENT", "MANAGE");
  enterTenantContext({ userId, companyId });
  const { stages, applicants, audit } = stores();
  const stage = await stages.findById(stageId, companyId);
  if (!stage) return { ok: false, error: "notFound" };
  const before: ApplicantDetails | null = await applicants.findById(
    applicantId,
    companyId,
  );
  if (!before) return { ok: false, error: "notFound" };
  if (before.stageId === stageId) return { ok: true };
  const updated = await applicants.updateStage(applicantId, companyId, stageId);
  await audit.write({
    actorId: userId,
    companyId,
    action: "applicant.moveStage",
    entity: "Applicant",
    entityId: applicantId,
    before: { stage: before.stageName },
    after: { stage: updated.stageName },
  });
  revalidatePath(`/app/recruitment/${before.jobPostingId}`);
  revalidatePath(`/app/recruitment/applicants/${applicantId}`);
  return { ok: true };
}

export type NotesFormState = {
  ok: boolean;
  error?: string;
  notes: string;
};

export async function updateApplicantNotes(
  applicantId: string,
  prevState: NotesFormState,
  formData: FormData,
): Promise<NotesFormState> {
  const { userId, companyId } = await requireModuleAccess("RECRUITMENT", "MANAGE");
  enterTenantContext({ userId, companyId });
  const notes = text(formData, "notes");
  const errors = validateNotesForm({ notes });
  if (errors.notes) {
    return { ok: false, error: errors.notes, notes };
  }
  const { applicants, audit } = stores();
  const before = await applicants.findById(applicantId, companyId);
  if (!before) return { ok: false, error: "notFound", notes };
  const updated = await applicants.updateNotes(
    applicantId,
    companyId,
    notes.trim() || null,
  );
  await audit.write({
    actorId: userId,
    companyId,
    action: "applicant.notes",
    entity: "Applicant",
    entityId: applicantId,
    before: { notes: before.notes },
    after: { notes: updated.notes },
  });
  revalidatePath(`/app/recruitment/applicants/${applicantId}`);
  return { ok: true, notes: updated.notes ?? "" };
}

function readHireValues(formData: FormData): HireFormValues {
  return {
    departmentId: text(formData, "departmentId"),
    positionId: text(formData, "positionId"),
    joinDate: text(formData, "joinDate"),
    role: text(formData, "role"),
  };
}

export type HireFormState = {
  ok: boolean;
  errors: Partial<Record<keyof HireFormValues | "form", string>>;
  values: HireFormValues;
};

export async function hireApplicantAction(
  applicantId: string,
  prevState: HireFormState,
  formData: FormData,
): Promise<HireFormState> {
  const { userId, role, companyId } = await requireModuleAccess("RECRUITMENT", "MANAGE");
  enterTenantContext({ userId, companyId });
  const values = readHireValues(formData);
  const errors = validateHireForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const input: HireInput = {
    departmentId: values.departmentId,
    positionId: values.positionId,
    joinDate: new Date(values.joinDate),
    role: values.role ? (values.role as Role) : null,
  };
  const result = await hireApplicant(
    stores(),
    { companyId, actorId: userId, assignerRole: role },
    applicantId,
    input,
  );
  if (!result.ok) {
    const field =
      result.error === "notFound"
        ? { form: "notFound" }
        : result.error === "alreadyHired"
          ? { form: "alreadyHired" }
          : result.error === "departmentNotFound"
            ? { departmentId: "notFound" }
            : result.error === "positionNotFound"
              ? { positionId: "notFound" }
              : result.error === "duplicateEmail"
                ? { form: "duplicateEmail" }
                : result.error === "roleNotAllowed"
                  ? { role: "notAllowed" }
                  : { form: "unknown" };
    return { ok: false, errors: field, values };
  }
  redirect(`/app/employees/${result.employeeId}`);
}
