// Daily purge of expired postings, called by the Vercel Cron
// (once a day on the Hobby plan). Vercel sends the CRON_SECRET
// as a Bearer token; anything else is refused. The job is
// idempotent — a re-run finds nothing left to delete — and it
// logs a summary of what it did. The same run also enforces the
// audit-log and error-log retention caps, which do not depend on
// CV storage.
//
// The cron has no user session, so it loops over the companies
// itself: company enumeration and the orphan-CV sweep run on the
// owner connection (they must see across companies), while each
// company's purge and audit retention run on the app connection
// under that company's tenant context.
import { createOwnerPrismaClient, createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaAuditLogRepository,
  PrismaCompanyRepository,
  PrismaErrorLogRepository,
  PrismaJobPostingRepository,
} from "@/lib/prisma-repositories";
import { AUDIT_LOG_RETENTION, purgeAuditLogs } from "@/lib/audit-purge";
import { logError } from "@/lib/error-log";
import { ERROR_LOG_RETENTION, purgeErrorLogs } from "@/lib/error-purge";
import { createCvStorage } from "@/lib/cv-storage";
import {
  purgeExpiredPostingsForCompany,
  sweepOrphanCvs,
  type PurgeSummary,
} from "@/lib/cv-purge";
import { withTenantContext } from "@/lib/tenant-context";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || authorization !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const owner = createOwnerPrismaClient();
  const app = createPrismaClient();
  const companyIds = await new PrismaCompanyRepository(owner).listIds();
  const auditSummary = await purgeAuditLogs(
    {
      companies: new PrismaCompanyRepository(owner),
      audit: new PrismaAuditLogRepository(app),
    },
    AUDIT_LOG_RETENTION,
    (companyId, fn) =>
      withTenantContext({ userId: "system", companyId }, fn),
  );
  const errorSummary = await purgeErrorLogs(
    {
      companies: new PrismaCompanyRepository(owner),
      errors: new PrismaErrorLogRepository(app),
    },
    ERROR_LOG_RETENTION,
    (companyId, fn) =>
      withTenantContext({ userId: "system", companyId }, fn),
  );
  const storage = createCvStorage();
  if (!storage) {
    console.log(
      "[purge-expired-postings]",
      JSON.stringify({
        auditPurged: auditSummary.entriesDeleted,
        errorPurged: errorSummary.entriesDeleted,
      }),
    );
    return new Response("CV storage is not configured", { status: 503 });
  }
  const now = new Date();
  const summary: PurgeSummary = {
    closedPostings: 0,
    applicantsCleared: 0,
    objectsDeleted: 0,
    orphansDeleted: 0,
    failures: [],
  };
  for (const companyId of companyIds) {
    const perCompany = await withTenantContext(
      { userId: "system", companyId },
      () =>
        purgeExpiredPostingsForCompany(
          {
            postings: new PrismaJobPostingRepository(app),
            applicants: new PrismaApplicantRepository(app),
            audit: new PrismaAuditLogRepository(app),
            storage,
          },
          companyId,
          now,
        ),
    );
    summary.closedPostings += perCompany.closedPostings;
    summary.applicantsCleared += perCompany.applicantsCleared;
    summary.objectsDeleted += perCompany.objectsDeleted;
    summary.failures.push(...perCompany.failures);
    for (const failure of perCompany.failures) {
      await withTenantContext({ userId: "system", companyId }, () =>
        logError(new PrismaErrorLogRepository(app), {
          context: "cron.purge-expired-postings",
          error: new Error(failure),
        }),
      );
    }
  }
  const orphans = await sweepOrphanCvs(
    {
      applicants: new PrismaApplicantRepository(owner),
      storage,
    },
    now,
  );
  summary.orphansDeleted = orphans.orphansDeleted;
  summary.failures.push(...orphans.failures);
  for (const failure of orphans.failures) {
    // The orphan sweep runs across companies on the owner
    // connection, so there is no company to scope a row to:
    // the failure is logged to the console only.
    await logError(null, {
      context: "cron.orphan-sweep",
      error: new Error(failure),
    });
  }
  const combined = {
    ...summary,
    auditPurged: auditSummary.entriesDeleted,
    errorPurged: errorSummary.entriesDeleted,
  };
  console.log("[purge-expired-postings]", JSON.stringify(combined));
  return Response.json(combined);
}
