// Download an applicant's CV. The route checks the signed-in
// user and the company scoping, then streams the file back from
// the private Blob store itself — there is no public blob URL
// and no presigned link to hand out.
import { auth } from "@/auth";
import { resolveCompanyContextOrNull } from "@/lib/company-context";
import { createCvStorage } from "@/lib/cv-storage";
import {
  authorizeCvDownload,
  cvDownloadFilename,
} from "@/lib/cv-download";
import { loadEffectiveAccess } from "@/lib/effective-access";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaApplicantRepository } from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await auth();
  if (!session) return new Response("Unauthorized", { status: 401 });
  const context = await resolveCompanyContextOrNull(session.user.id);
  if (!context) return new Response("Unauthorized", { status: 401 });
  enterTenantContext({ userId: context.userId, companyId: context.companyId });
  const companyId = context.companyId;
  const { id } = await params;
  const applicant = await new PrismaApplicantRepository(
    createPrismaClient(),
  ).findById(id, companyId);
  const { permissions } = await loadEffectiveAccess(
    context.userId,
    context.role,
    companyId,
  );
  const decision = authorizeCvDownload(
    permissions.has("recruitment.applicants.downloadCv"),
    applicant,
  );
  if (!decision.ok) {
    const status =
      decision.error === "forbidden"
        ? 403
        : 404;
    return new Response(
      decision.error === "forbidden" ? "Forbidden" : "Not found",
      { status },
    );
  }
  const storage = createCvStorage();
  if (!storage) {
    return new Response("CV storage is not configured", { status: 503 });
  }
  const downloaded = await storage.download(
    // The decision above guarantees the applicant and its CV key.
    applicant!.cvKey as string,
  );
  if (!downloaded) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(downloaded.stream, {
    headers: {
      "Content-Type": downloaded.contentType,
      "Content-Disposition": `attachment; filename="${cvDownloadFilename(applicant!.fullName)}"`,
      "Cache-Control": "private, no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
