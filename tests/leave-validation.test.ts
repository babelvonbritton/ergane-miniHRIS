import { test, expect } from "vitest";
import { leaveDays, parseUtcDate } from "../src/lib/leave";
import {
  validateLeaveForm,
  validateLeaveTypeForm,
  type LeaveFormValues,
} from "../src/lib/leave-validation";

test("parseUtcDate parses a valid calendar date as UTC midnight", () => {
  expect(parseUtcDate("2026-12-01")?.toISOString()).toBe(
    "2026-12-01T00:00:00.000Z",
  );
});

test("parseUtcDate rejects impossible dates", () => {
  expect(parseUtcDate("2026-02-30")).toBeNull();
  expect(parseUtcDate("2026-13-01")).toBeNull();
  expect(parseUtcDate("2026-12-1")).toBeNull();
  expect(parseUtcDate("")).toBeNull();
});

test("leaveDays counts inclusively", () => {
  const start = parseUtcDate("2026-12-01") as Date;
  expect(leaveDays(start, start)).toBe(1);
  expect(leaveDays(start, parseUtcDate("2026-12-03") as Date)).toBe(3);
});

const validRequest: LeaveFormValues = {
  employeeId: "",
  leaveTypeId: "type-1",
  startDate: "2026-12-01",
  endDate: "2026-12-03",
  reason: "Family trip",
};

test("a complete request validates", () => {
  expect(validateLeaveForm(validRequest)).toEqual({});
});

test("a request longer than the type's limit is refused", () => {
  // Izin Keperluan Pribadi allows at most 3 days; 5 days is too long.
  expect(validateLeaveForm(validRequest, 3)).toEqual({});
  expect(
    validateLeaveForm({ ...validRequest, endDate: "2026-12-05" }, 3),
  ).toEqual({ endDate: "exceedsMaxDays" });
  expect(
    validateLeaveForm({ ...validRequest, endDate: "2026-12-05" }),
  ).toEqual({});
});

test("type and dates are required", () => {
  expect(
    validateLeaveForm({
      ...validRequest,
      leaveTypeId: "",
      startDate: "",
      endDate: "",
    }),
  ).toEqual({
    leaveTypeId: "required",
    startDate: "required",
    endDate: "required",
  });
});

test("impossible dates are invalid", () => {
  expect(
    validateLeaveForm({ ...validRequest, startDate: "2026-02-30" }),
  ).toEqual({ startDate: "invalid" });
});

test("an end date before the start date is rejected", () => {
  expect(
    validateLeaveForm({
      ...validRequest,
      startDate: "2026-12-03",
      endDate: "2026-12-01",
    }),
  ).toEqual({ endDate: "beforeStart" });
});

test("a same-day request validates", () => {
  expect(
    validateLeaveForm({
      ...validRequest,
      endDate: "2026-12-01",
    }),
  ).toEqual({});
});

test("a reason over 500 characters is too long", () => {
  expect(
    validateLeaveForm({ ...validRequest, reason: "x".repeat(501) }),
  ).toEqual({ reason: "tooLong" });
});

test("a leave type needs a name and a whole number of days", () => {
  expect(validateLeaveTypeForm({ name: "", defaultDays: "" })).toEqual({
    name: "required",
    defaultDays: "required",
  });
  expect(
    validateLeaveTypeForm({ name: "Cuti", defaultDays: "1.5" }),
  ).toEqual({ defaultDays: "invalid" });
  expect(
    validateLeaveTypeForm({ name: "Cuti", defaultDays: "-1" }),
  ).toEqual({ defaultDays: "invalid" });
  expect(
    validateLeaveTypeForm({ name: "Cuti", defaultDays: "12" }),
  ).toEqual({});
});
