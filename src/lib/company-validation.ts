// Pure validation for the company creation form. Errors are
// codes ("required", "invalidTimezone", ...); the form
// translates them, so this module stays free of any locale.
import {
  isValidEmployeeCodePrefix,
  isValidTimezone,
  normalizeEmployeeCodePrefix,
} from "./settings";

export type CompanyCreateFormValues = {
  name: string;
  timezone: string;
  employeeCodePrefix: string;
};

export type CompanyCreateFormErrors = Partial<
  Record<keyof CompanyCreateFormValues | "form", string>
>;

export function validateCompanyCreateForm(
  values: CompanyCreateFormValues,
): CompanyCreateFormErrors {
  const errors: CompanyCreateFormErrors = {};
  if (!values.name.trim()) errors.name = "required";
  if (values.timezone.trim() && !isValidTimezone(values.timezone)) {
    errors.timezone = "invalidTimezone";
  }
  if (!isValidEmployeeCodePrefix(values.employeeCodePrefix)) {
    errors.employeeCodePrefix = "invalidPrefix";
  }
  return errors;
}

export function normalizeCompanyCreateForm(
  values: CompanyCreateFormValues,
): { name: string; timezone: string | null; employeeCodePrefix: string } {
  return {
    name: values.name.trim(),
    timezone: values.timezone.trim() || null,
    employeeCodePrefix: normalizeEmployeeCodePrefix(
      values.employeeCodePrefix,
    ),
  };
}
