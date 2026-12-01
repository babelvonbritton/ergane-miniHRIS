// Pure validation for the recruitment posting, hire and notes
// forms. Errors are codes ("required", "invalid", "tooLong"); the
// form translates them, so this module stays free of any locale.
import type { PostingStatus, Role } from "@/generated/client";
import { parseWallTimeInZone } from "./attendance";
import { ROLES } from "./employee-validation";
import { parseUtcDate } from "./leave";

// The CV size limit, shared by the form check and the server
// verification: 5 MB. It lives here so the client bundle never
// imports the storage module (and its AWS SDK) for one number.
export const CV_MAX_BYTES = 5 * 1024 * 1024;

export const POSTING_STATUSES: PostingStatus[] = [
  "DRAFT",
  "PUBLISHED",
  "CLOSED",
];

export type PostingFormValues = {
  title: string;
  description: string;
  responsibilities: string;
  requirements: string;
  salaryMin: string;
  salaryMax: string;
  closesAt: string;
  status: string;
};

export type PostingFormErrors = Partial<
  Record<keyof PostingFormValues | "form", string>
>;

export function validatePostingForm(
  values: PostingFormValues,
): PostingFormErrors {
  const errors: PostingFormErrors = {};
  const title = values.title.trim();
  if (!title) errors.title = "required";
  else if (title.length > 100) errors.title = "tooLong";
  const description = values.description.trim();
  if (!description) errors.description = "required";
  else if (description.length > 2000) errors.description = "tooLong";
  if (values.responsibilities.trim().length > 2000)
    errors.responsibilities = "tooLong";
  if (values.requirements.trim().length > 2000)
    errors.requirements = "tooLong";
  const min = parseSalary(values.salaryMin);
  const max = parseSalary(values.salaryMax);
  if (min === null) errors.salaryMin = "invalid";
  if (max === null) errors.salaryMax = "invalid";
  if (typeof min === "number" && typeof max === "number" && min > max)
    errors.salaryMax = "salaryRange";
  if (values.closesAt && !parseUtcDate(values.closesAt))
    errors.closesAt = "invalid";
  if (!POSTING_STATUSES.includes(values.status as PostingStatus))
    errors.status = "invalid";
  return errors;
}

// The closing date the form gives is a calendar day, the last day
// the posting is open; it is stored as the end of that day in the
// company timezone, so the posting closes at the end of its closing
// date in local time instead of staying open into the next morning.
export function closesAtToDate(
  value: string,
  timeZone = "UTC",
): Date | null {
  // parseUtcDate rejects impossible days (Feb 30 rolls over in the
  // Date constructor, so the wall-time parse alone cannot tell).
  if (!parseUtcDate(value)) return null;
  const end = parseWallTimeInZone(value, "23:59", timeZone);
  if (!end) return null;
  return new Date(end.getTime() + 59_999);
}

export function closesAtToValue(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

// A salary field is empty (no salary) or a whole number of rupiah.
// Returns undefined for empty, null for an invalid value.
function parseSalary(value: string): number | undefined | null {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

export type ApplyFormValues = {
  fullName: string;
  email: string;
  message: string;
};

export type ApplyFormErrors = Partial<
  Record<keyof ApplyFormValues | "form", string>
>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The public apply form: strict on purpose, because anyone on the
// internet can submit it. No account, no CAPTCHA — the checks are
// shape, length and one application per email per posting.
export function validateApplyForm(values: ApplyFormValues): ApplyFormErrors {
  const errors: ApplyFormErrors = {};
  const fullName = values.fullName.trim();
  if (!fullName) errors.fullName = "required";
  else if (fullName.length > 100) errors.fullName = "tooLong";
  const email = values.email.trim();
  if (!email) errors.email = "required";
  else if (email.length > 254) errors.email = "tooLong";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "invalid";
  if (values.message.trim().length > 1000) errors.message = "tooLong";
  return errors;
}

export type HireFormValues = {
  departmentId: string;
  positionId: string;
  joinDate: string;
  role: string;
};

export type HireFormErrors = Partial<
  Record<keyof HireFormValues | "form", string>
>;

// The hire form collects what employee creation needs and the
// applicant does not have yet. The role is checked against the
// assigner's hierarchy by the action, not here.
export function validateHireForm(values: HireFormValues): HireFormErrors {
  const errors: HireFormErrors = {};
  if (!values.departmentId) errors.departmentId = "required";
  if (!values.positionId) errors.positionId = "required";
  if (!values.joinDate) errors.joinDate = "required";
  else if (Number.isNaN(Date.parse(values.joinDate)))
    errors.joinDate = "invalid";
  if (values.role && !ROLES.includes(values.role as Role))
    errors.role = "invalid";
  return errors;
}

export function validateNotesForm(values: { notes: string }): {
  notes?: string;
} {
  if (values.notes.trim().length > 1000) return { notes: "tooLong" };
  return {};
}

// The CV a visitor uploads: it must be a PDF (by type, or by
// .pdf name when the browser reports no type) and no larger than
// 5 MB. The server verifies the same limits again on the stored
// object, so a forged client check cannot smuggle a file through.
export type CvFileError = "invalidCv" | "tooLarge" | "cvRequired";

export function validateCvFile(file: {
  type: string;
  size: number;
  name: string;
}): CvFileError | undefined {
  const isPdf =
    file.type === "application/pdf" ||
    (file.type === "" && file.name.toLowerCase().endsWith(".pdf"));
  if (!isPdf) return "invalidCv";
  if (file.size > CV_MAX_BYTES) return "tooLarge";
  return undefined;
}
