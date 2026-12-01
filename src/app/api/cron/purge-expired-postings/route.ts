// Daily purge of expired postings, called by the Vercel Cron
// (once a day on the Hobby plan). Vercel sends the CRON_SECRET
// as a Bearer token; anything else is refused. The job is
// idempotent — a re-run finds nothing left to delete — and it
// logs a summary of what it did. The same run also enforces the
// audit-log retention cap, which does not depend on CV storage.
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaAuditLogRepository,
  PrismaCompanyRepository,
  PrismaJobPostingRepository,
} from "@/lib/prisma-repositories";
import { AUDIT_LOG_RETENTION, purgeAuditLogs } from "@/lib/audit-purge";
import { createCvStorage } from "@/lib/cv-storage";
import { purgeExpiredPostings } from "@/lib/cv-purge";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || authorization !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const client = createPrismaClient();
  const audit = new PrismaAuditLogRepository(client);
  const auditSummary = await purgeAuditLogs(
    {
      companies: new PrismaCompanyRepository(client),
      audit,
    },
    AUDIT_LOG_RETENTION,
  );
  const storage = createCvStorage();
  if (!storage) {
    console.log(
      "[purge-expired-postings]",
      JSON.stringify({ auditPurged: auditSummary.entriesDeleted }),
    );
    return new Response("CV storage is not configured", { status: 503 });
  }
  const summary = await purgeExpiredPostings(
    {
      postings: new PrismaJobPostingRepository(client),
      applicants: new PrismaApplicantRepository(client),
      audit,
      storage,
    },
    new Date(),
  );
  const combined = {
    ...summary,
    auditPurged: auditSummary.entriesDeleted,
  };
  console.log("[purge-expired-postings]", JSON.stringify(combined));
  return Response.json(combined);
}
