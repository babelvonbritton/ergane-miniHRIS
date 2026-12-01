// Who may download an applicant's CV: anyone who may view
// recruitment in that company, and only when the applicant
// actually has a CV stored. The route handler streams the file
// back after these checks; no CV is ever served from a public
// Blob URL.
import type { FeatureLevel } from "@/generated/client";
import { meetsLevel } from "./feature-access";

export type CvDownloadDecision =
  | { ok: true }
  | { ok: false; error: "forbidden" | "notFound" | "noCv" };

export function authorizeCvDownload(
  recruitmentLevel: FeatureLevel,
  applicant: { cvKey: string | null } | null,
): CvDownloadDecision {
  if (!meetsLevel(recruitmentLevel, "VIEW"))
    return { ok: false, error: "forbidden" };
  if (!applicant) return { ok: false, error: "notFound" };
  if (!applicant.cvKey) return { ok: false, error: "noCv" };
  return { ok: true };
}

// A download filename built from the applicant's name, stripped
// to characters that are safe in a Content-Disposition header.
export function cvDownloadFilename(fullName: string): string {
  const safe = fullName.replace(/[^A-Za-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "");
  return `CV-${safe || "applicant"}.pdf`;
}
