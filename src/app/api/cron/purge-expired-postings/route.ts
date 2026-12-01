// Daily purge of expired postings, called by the Vercel Cron
// (once a day on the Hobby plan). Vercel sends the CRON_SECRET
// as a Bearer token; anything else is refused. The job is
// idempotent — a re-run finds nothing left to delete — and it
// logs a summary of what it did.
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaAuditLogRepository,
  PrismaJobPostingRepository,
} from "@/lib/prisma-repositories";
import { createCvStorage } from "@/lib/cv-storage";
import { purgeExpiredPostings } from "@/lib/cv-purge";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || authorization !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const storage = createCvStorage();
  if (!storage) {
    return new Response("CV storage is not configured", { status: 503 });
  }
  const client = createPrismaClient();
  const summary = await purgeExpiredPostings(
    {
      postings: new PrismaJobPostingRepository(client),
      applicants: new PrismaApplicantRepository(client),
      audit: new PrismaAuditLogRepository(client),
      storage,
    },
    new Date(),
  );
  console.log(
    "[purge-expired-postings]",
    JSON.stringify(summary),
  );
  return Response.json(summary);
}
