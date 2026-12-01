// Hiring an applicant: create their Employee record through the
// same server-side creation as the employee form, then move the
// applicant to the Hired stage. The pipeline stages are company
// data, so the Hired stage is looked up by name and created at the
// end of the pipeline when the company does not have one yet.
import type { Role } from "@/generated/client";
import {
  createEmployeeRecord,
  type CreateEmployeeDeps,
  type CreateEmployeeError,
} from "./employee-creation";
import type {
  ApplicantDetails,
  ApplicantStore,
  ApplicationStageStore,
  AuditLogWriter,
  JobPostingStore,
} from "./repositories";

export const HIRED_STAGE_NAME = "Hired";

export type HireDeps = CreateEmployeeDeps & {
  applicants: ApplicantStore;
  stages: ApplicationStageStore;
};

export type HireInput = {
  departmentId: string;
  positionId: string;
  joinDate: Date;
  role: Role | null;
};

export type HireError =
  | "notFound"
  | "alreadyHired"
  | CreateEmployeeError;

export type HireResult =
  | { ok: true; employeeId: string }
  | { ok: false; error: HireError };

export async function hireApplicant(
  deps: HireDeps,
  context: { companyId: string; actorId: string; assignerRole: Role },
  applicantId: string,
  input: HireInput,
): Promise<HireResult> {
  const { companyId, actorId } = context;
  const { applicants, stages, audit } = deps;
  const applicant: ApplicantDetails | null = await applicants.findById(
    applicantId,
    companyId,
  );
  if (!applicant) return { ok: false, error: "notFound" };
  const hiredStage = await stages.findByName(companyId, HIRED_STAGE_NAME);
  if (hiredStage && applicant.stageId === hiredStage.id) {
    return { ok: false, error: "alreadyHired" };
  }
  const created = await createEmployeeRecord(deps, context, {
    fullName: applicant.fullName,
    email: applicant.email,
    departmentId: input.departmentId,
    positionId: input.positionId,
    joinDate: input.joinDate,
    role: input.role,
  });
  if (!created.ok) return { ok: false, error: created.error };
  const stage =
    hiredStage ??
    (await stages.create(companyId, {
      name: HIRED_STAGE_NAME,
      order: (await stages.listByCompany(companyId)).reduce(
        (max, row) => Math.max(max, row.order),
        0,
      ) + 1,
    }));
  const updated = await applicants.updateStage(
    applicant.id,
    companyId,
    stage.id,
  );
  await audit.write({
    actorId,
    companyId,
    action: "applicant.hire",
    entity: "Applicant",
    entityId: applicant.id,
    before: { stage: applicant.stageName },
    after: {
      stage: updated.stageName,
      employeeId: created.employee.id,
      employeeCode: created.employee.employeeCode,
    },
  });
  return { ok: true, employeeId: created.employee.id };
}

export type ApplyDeps = {
  postings: Pick<JobPostingStore, "findPublishedById">;
  stages: ApplicationStageStore;
  applicants: Pick<ApplicantStore, "findByPostingAndEmail" | "create">;
  audit: AuditLogWriter;
};

export type ApplyError = "notFound" | "duplicate" | "unknown";

export type ApplyResult =
  | { ok: true; applicantId: string }
  | { ok: false; error: ApplyError };

// A public application: anyone may submit it, so the checks are
// strict — the posting must be published, and one email may apply
// to a posting only once. The application lands in the first
// pipeline stage, with the visitor's message as its notes. A
// company with no stages at all gets an Applied stage, so a
// published posting is never un-apply-able.
export async function applyForPosting(
  deps: ApplyDeps,
  postingId: string,
  input: { fullName: string; email: string; message: string },
): Promise<ApplyResult> {
  const posting = await deps.postings.findPublishedById(postingId);
  if (!posting) return { ok: false, error: "notFound" };
  const email = input.email.trim();
  if (await deps.applicants.findByPostingAndEmail(postingId, email)) {
    return { ok: false, error: "duplicate" };
  }
  const stages = await deps.stages.listByCompany(posting.companyId);
  const first =
    stages[0] ??
    (await deps.stages.create(posting.companyId, {
      name: "Applied",
      order: 1,
    }));
  const created = await deps.applicants.create(postingId, {
    fullName: input.fullName.trim(),
    email,
    stageId: first.id,
    notes: input.message.trim() || null,
  });
  // The applicant is the actor: there is no signed-in user on a
  // public application, and the audit row is the trail that an
  // application arrived from the outside.
  await deps.audit.write({
    actorId: created.id,
    companyId: posting.companyId,
    action: "applicant.apply",
    entity: "Applicant",
    entityId: created.id,
    after: {
      fullName: created.fullName,
      email: created.email,
      stage: first.name,
    },
  });
  return { ok: true, applicantId: created.id };
}
