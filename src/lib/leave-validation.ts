// Pure validation for the leave request and leave type forms.
// Errors are codes ("required", "invalid", "tooLong"); the form
// translates them, so this module stays free of any locale.
import { leaveDays, parseUtcDate } from "./leave";

export type LeaveFormValues = {
  employeeId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  reason: string;
};

export type LeaveFormErrors = Partial<
  Record<keyof LeaveFormValues | "form", string>
>;

export function validateLeaveForm(
  values: LeaveFormValues,
  // A leave type's defaultDays is the most days one request may
  // span. When the caller knows the type, the range is checked
  // against it; without it, only the shape of the dates is checked.
  maxDays?: number,
): LeaveFormErrors {
  const errors: LeaveFormErrors = {};
  if (!values.leaveTypeId) errors.leaveTypeId = "required";
  const start = values.startDate ? parseUtcDate(values.startDate) : null;
  if (!values.startDate) errors.startDate = "required";
  else if (!start) errors.startDate = "invalid";
  const end = values.endDate ? parseUtcDate(values.endDate) : null;
  if (!values.endDate) errors.endDate = "required";
  else if (!end) errors.endDate = "invalid";
  else if (start && end < start) errors.endDate = "beforeStart";
  else if (start && maxDays !== undefined && leaveDays(start, end) > maxDays)
    errors.endDate = "exceedsMaxDays";
  if (values.reason.trim().length > 500) errors.reason = "tooLong";
  return errors;
}

export type LeaveTypeFormValues = {
  name: string;
  defaultDays: string;
};

export type LeaveTypeFormErrors = Partial<
  Record<keyof LeaveTypeFormValues | "form", string>
>;

export function validateLeaveTypeForm(
  values: LeaveTypeFormValues,
): LeaveTypeFormErrors {
  const errors: LeaveTypeFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = "required";
  else if (name.length > 100) errors.name = "tooLong";
  if (!values.defaultDays.trim()) errors.defaultDays = "required";
  else if (!/^\d+$/.test(values.defaultDays.trim()))
    errors.defaultDays = "invalid";
  return errors;
}
