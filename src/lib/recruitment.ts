// Hiring an applicant: create their Employee record through the
// same server-side creation as the employee form, then move the
// applicant to the Hired stage. The pipeline stages are company
// data, so the Hired stage is looked up by name and created at the
// end of the pipeline when the company does not have one yet.
import type { Role } from "@/generated/client";
import {
  cvKeyFor,
  verifyCvUpload,
  type CvStorage,
} from "./cv-storage";
import {
  createEmployeeRecord,
  type CreateEmployeeDeps,
  type CreateEmployeeError,
} from "./employee-creation";
import { logError } from "./error-log";
import { isUniqueConstraintError } from "./prisma-errors";
import type {
  ApplicantDetails,
  ApplicantStore,
  ApplicationStageStore,
  AuditLogWriter,
  JobPostingStore,
} from "./repositories";
import { withTenantContext } from "./tenant-context";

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
  applicants: Pick<
    ApplicantStore,
    "findByPostingAndEmail" | "create"
  >;
  audit: AuditLogWriter;
  storage: CvStorage | null;
};

export type ApplyError =
  | "notFound"
  | "duplicate"
  | "invalidCv"
  | "storageUnavailable"
  | "unknown";

export type ApplyResult =
  | { ok: true; applicantId: string }
  | { ok: false; error: ApplyError };

export type PrepareUploadResult =
  | { ok: true; clientToken: string; key: string }
  | { ok: false; error: ApplyError };

// Step one of applying: the posting must be published and open,
// the email must not have applied already, and storage must be
// configured. No Applicant row is created here — the key is only
// reserved, and the browser uploads the CV straight to Blob with
// a client token generated for that exact key. An upload that is
// never confirmed is swept by the daily purge (see cv-purge.ts).
export async function prepareCvUpload(
  deps: Pick<ApplyDeps, "postings" | "applicants" | "storage">,
  postingId: string,
  email: string,
): Promise<PrepareUploadResult> {
  const posting = await deps.postings.findPublishedById(postingId);
  if (!posting) return { ok: false, error: "notFound" };
  const trimmed = email.trim();
  // The duplicate check reads the posting's company, so it runs
  // under that company's context: without it, row-level security
  // would return no rows and the check would never fire.
  const duplicate = await withTenantContext(
    { userId: "", companyId: posting.companyId },
    () =>
      deps.applicants.findByPostingAndEmail(
        postingId,
        trimmed,
        posting.companyId,
      ),
  );
  if (duplicate) return { ok: false, error: "duplicate" };
  if (!deps.storage) return { ok: false, error: "storageUnavailable" };
  const key = cvKeyFor(postingId);
  const { token } = await deps.storage.createUploadToken(key);
  return { ok: true, clientToken: token, key };
}

// A public application: anyone may submit it, so the checks are
// strict — the posting must be published and open, and one email
// may apply to a posting only once. The application lands in the
// first pipeline stage, with the visitor's message as its notes.
// The CV is verified before the Applicant row is created: a file
// that fails verification is deleted from Blob and no application
// is recorded. A company with no stages at all gets an Applied
// stage, so a published posting is never un-apply-able.
export async function applyForPosting(
  deps: ApplyDeps,
  postingId: string,
  input: {
    fullName: string;
    email: string;
    message: string;
    cvKey: string;
  },
): Promise<ApplyResult> {
  const storage = deps.storage;
  if (!storage) return { ok: false, error: "storageUnavailable" };
  const posting = await deps.postings.findPublishedById(postingId);
  if (!posting) {
    await storage.delete(input.cvKey).catch(() => {});
    return { ok: false, error: "notFound" };
  }
  // Everything from here runs under the posting's company: the
  // duplicate check, the stage lookup, the applicant create, and
  // the audit row all carry the company, and row-level security
  // only lets this company's rows through.
  return withTenantContext(
    { userId: "", companyId: posting.companyId },
    async () => {
      const email = input.email.trim();
      if (
        await deps.applicants.findByPostingAndEmail(
          postingId,
          email,
          posting.companyId,
        )
      ) {
        await storage.delete(input.cvKey).catch(() => {});
        return { ok: false, error: "duplicate" };
      }
      const verified = await verifyCvUpload(storage, input.cvKey);
      if (!verified.ok) {
        await storage.delete(input.cvKey).catch(() => {});
        return { ok: false, error: "invalidCv" };
      }
      const stages = await deps.stages.listByCompany(posting.companyId);
      const first =
        stages[0] ??
        (await deps.stages.create(posting.companyId, {
          name: "Applied",
          order: 1,
        }));
      let created;
      try {
        created = await deps.applicants.create(posting.companyId, postingId, {
          fullName: input.fullName.trim(),
          email,
          stageId: first.id,
          notes: input.message.trim() || null,
          cvKey: input.cvKey,
          cvSize: verified.size,
        });
      } catch (error) {
        // The unique index is the enforcement when two
        // applications for the same email race: the loser gets
        // the friendly duplicate error, and its CV is deleted.
        if (!isUniqueConstraintError(error)) {
          await logError(null, { context: "recruitment.apply", error });
          throw error;
        }
        await storage.delete(input.cvKey).catch(() => {});
        return { ok: false, error: "duplicate" };
      }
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
          cvSize: verified.size,
        },
      });
      return { ok: true, applicantId: created.id };
    },
  );
}
