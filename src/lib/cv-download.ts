// Who may download an applicant's CV: anyone who holds the CV
// download permission in that company, and only when the
// applicant actually has a CV stored. The route handler streams
// the file back after these checks; no CV is ever served from a
// public Blob URL.
export type CvDownloadDecision =
  | { ok: true }
  | { ok: false; error: "forbidden" | "notFound" | "noCv" };

export function authorizeCvDownload(
  mayDownloadCv: boolean,
  applicant: { cvKey: string | null } | null,
): CvDownloadDecision {
  if (!mayDownloadCv) return { ok: false, error: "forbidden" };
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
