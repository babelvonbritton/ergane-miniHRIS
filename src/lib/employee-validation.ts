// Pure validation for the employee, department and position forms.
// Errors are codes ("required", "invalid", "tooLong"); the form
// translates them, so this module stays free of any locale.
import type { Role } from "@/generated/client";

export const ROLES: Role[] = [
  "OWNER",
  "C_LEVEL",
  "DIRECTOR",
  "HR",
  "MANAGER",
  "EMPLOYEE",
];

export type EmployeeFormValues = {
  fullName: string;
  email: string;
  departmentId: string;
  positionId: string;
  joinDate: string;
  // The role granted on creation ("": no access). The action checks
  // whether the creator may assign it; the form only checks the
  // value is a known role.
  role: string;
};

export type EmployeeFormErrors = Partial<
  Record<keyof EmployeeFormValues, string>
>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmployeeForm(
  values: EmployeeFormValues,
): EmployeeFormErrors {
  const errors: EmployeeFormErrors = {};
  const fullName = values.fullName.trim();
  if (!fullName) errors.fullName = "required";
  else if (fullName.length > 100) errors.fullName = "tooLong";
  const email = values.email.trim();
  if (!email) errors.email = "required";
  else if (email.length > 254) errors.email = "tooLong";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "invalid";
  if (!values.departmentId) errors.departmentId = "required";
  if (!values.positionId) errors.positionId = "required";
  if (!values.joinDate) errors.joinDate = "required";
  else if (Number.isNaN(Date.parse(values.joinDate)))
    errors.joinDate = "invalid";
  if (values.role && !ROLES.includes(values.role as Role))
    errors.role = "invalid";
  return errors;
}

export function validateDepartmentForm(values: { name: string }): {
  name?: string;
} {
  const name = values.name.trim();
  if (!name) return { name: "required" };
  if (name.length > 100) return { name: "tooLong" };
  return {};
}

export function validatePositionForm(values: {
  name: string;
  departmentId: string;
}): { name?: string; departmentId?: string } {
  const errors: { name?: string; departmentId?: string } = {};
  const name = values.name.trim();
  if (!name) errors.name = "required";
  else if (name.length > 100) errors.name = "tooLong";
  return errors;
}

// Next free code after the ones a company already uses, under the
// company's prefix (a company setting, never a form field). Codes
// that do not look like PREFIX-123 are ignored, so a company that
// coded differently still gets a sensible suggestion.
export function suggestEmployeeCode(
  prefix: string,
  existingCodes: string[],
): string {
  let max = 0;
  const pattern = new RegExp(
    `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)$`,
  );
  for (const code of existingCodes) {
    const match = pattern.exec(code);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}
