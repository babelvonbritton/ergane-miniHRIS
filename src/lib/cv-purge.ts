// The daily purge of expired postings. A posting past its
// closing date is closed and its applicants' CVs are deleted from
// Blob, so no CV outlives the posting it was submitted to. The job
// is idempotent: a posting that is already closed, an applicant
// whose CV is already cleared, and an object that is already gone
// are all no-ops, so a re-run deletes nothing twice. A posting
// whose CVs cannot all be deleted is left open for the next run
// to retry — its keys stay recorded, so nothing is lost. Uploads
// that were never confirmed (no Applicant row references them)
// are swept after a 24-hour grace period, so an in-progress
// application is never deleted mid-upload.
//
// The purge runs once per company under that company's context
// (see the cron route): the per-company pass only ever sees its
// own postings. The orphan sweep is the exception — it must see
// every company's referenced keys, so it runs on the owner
// connection.
import type { CvStorage } from "./cv-storage";
import type {
  ApplicantStore,
  AuditLogWriter,
  JobPostingStore,
} from "./repositories";

export type PurgeDeps = {
  postings: Pick<JobPostingStore, "listExpired" | "close">;
  applicants: Pick<ApplicantStore, "clearCv">;
  audit: AuditLogWriter;
  storage: CvStorage | null;
};

export type OrphanSweepDeps = {
  applicants: Pick<ApplicantStore, "listCvKeys">;
  storage: CvStorage;
};

export type PurgeSummary = {
  closedPostings: number;
  applicantsCleared: number;
  objectsDeleted: number;
  orphansDeleted: number;
  failures: string[];
};

const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;
const CV_PREFIX = "cvs/";

export async function purgeExpiredPostingsForCompany(
  deps: PurgeDeps,
  companyId: string,
  now: Date,
): Promise<PurgeSummary> {
  const summary: PurgeSummary = {
    closedPostings: 0,
    applicantsCleared: 0,
    objectsDeleted: 0,
    orphansDeleted: 0,
    failures: [],
  };
  const expired = await deps.postings.listExpired(companyId, now);
  for (const posting of expired) {
    let failed = false;
    let deleted = 0;
    for (const applicant of posting.applicants) {
      if (!applicant.cvKey) continue;
      if (!deps.storage) {
        failed = true;
        summary.failures.push(
          `storage unavailable for ${applicant.cvKey}`,
        );
        continue;
      }
      try {
        await deps.storage.delete(applicant.cvKey);
        await deps.applicants.clearCv(applicant.id, posting.companyId);
        deleted += 1;
        summary.applicantsCleared += 1;
        summary.objectsDeleted += 1;
      } catch (error) {
        failed = true;
        summary.failures.push(
          `could not delete ${applicant.cvKey}: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }
    }
    if (failed) continue;
    await deps.postings.close(posting.id, posting.companyId);
    await deps.audit.write({
      actorId: "system",
      companyId: posting.companyId,
      action: "posting.expired",
      entity: "JobPosting",
      entityId: posting.id,
      after: { status: "CLOSED", cvsDeleted: deleted },
    });
    summary.closedPostings += 1;
  }
  return summary;
}

export async function sweepOrphanCvs(
  deps: OrphanSweepDeps,
  now: Date,
): Promise<{ orphansDeleted: number; failures: string[] }> {
  const summary = { orphansDeleted: 0, failures: [] as string[] };
  const referenced = new Set(await deps.applicants.listCvKeys());
  const objects = await deps.storage.list(CV_PREFIX);
  for (const object of objects) {
    if (referenced.has(object.key)) continue;
    if (object.lastModified.getTime() > now.getTime() - ORPHAN_GRACE_MS)
      continue;
    try {
      await deps.storage.delete(object.key);
      summary.orphansDeleted += 1;
    } catch (error) {
      summary.failures.push(
        `could not delete orphan ${object.key}: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
  }
  return summary;
}
