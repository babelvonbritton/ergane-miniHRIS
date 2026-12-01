// Pure validation for the employee, department and position forms.
// Errors are codes ("required", "invalid", "tooLong"); the form
// translates them, so this module stays free of any locale.

export type EmployeeFormValues = {
  fullName: string;
  email: string;
  employeeCode: string;
  departmentId: string;
  positionId: string;
  joinDate: string;
};

export type EmployeeFormErrors = Partial<
  Record<keyof EmployeeFormValues, string>
>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_PATTERN = /^[A-Za-z0-9-]{1,20}$/;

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
  const employeeCode = values.employeeCode.trim();
  if (!employeeCode) errors.employeeCode = "required";
  else if (!CODE_PATTERN.test(employeeCode)) errors.employeeCode = "invalid";
  if (!values.departmentId) errors.departmentId = "required";
  if (!values.positionId) errors.positionId = "required";
  if (!values.joinDate) errors.joinDate = "required";
  else if (Number.isNaN(Date.parse(values.joinDate)))
    errors.joinDate = "invalid";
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

// Next free code after the ones a company already uses. Codes that
// do not look like EMP-123 are ignored, so a company that codes
// differently still gets a sensible suggestion.
export function suggestEmployeeCode(existingCodes: string[]): string {
  let max = 0;
  for (const code of existingCodes) {
    const match = /^EMP-(\d+)$/.exec(code);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `EMP-${String(max + 1).padStart(3, "0")}`;
}
