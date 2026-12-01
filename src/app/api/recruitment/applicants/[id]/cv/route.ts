// Download an applicant's CV. The file itself is never served
// from here: the route checks the signed-in user and the company
// scoping, then redirects to a short-lived presigned R2 URL.
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { createCvStorage } from "@/lib/cv-storage";
import {
  authorizeCvDownload,
  cvDownloadFilename,
} from "@/lib/cv-download";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaApplicantRepository } from "@/lib/prisma-repositories";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await auth();
  if (!session) return new Response("Unauthorized", { status: 401 });
  const companyId = session.user.companyId;
  if (!companyId) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const applicant = await new PrismaApplicantRepository(
    createPrismaClient(),
  ).findById(id, companyId);
  const decision = authorizeCvDownload(session.user.role, applicant);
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
  const url = await storage.createDownloadUrl(
    // The decision above guarantees the applicant and its CV key.
    applicant!.cvKey as string,
    cvDownloadFilename(applicant!.fullName),
  );
  return NextResponse.redirect(url);
}
