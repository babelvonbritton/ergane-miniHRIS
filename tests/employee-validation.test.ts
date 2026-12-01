import { test, expect } from "vitest";
import {
  suggestEmployeeCode,
  validateDepartmentForm,
  validateEmployeeForm,
  validatePositionForm,
  type EmployeeFormValues,
} from "../src/lib/employee-validation";

const valid: EmployeeFormValues = {
  fullName: "Andi Pratama",
  email: "andi@contoh.id",
  departmentId: "d1",
  positionId: "p1",
  joinDate: "2024-01-15",
  role: "EMPLOYEE",
};

test("a complete form has no errors", () => {
  expect(validateEmployeeForm(valid)).toEqual({});
});

test("a role of no access is fine, an unknown role is not", () => {
  expect(validateEmployeeForm({ ...valid, role: "" })).toEqual({});
  expect(validateEmployeeForm({ ...valid, role: "SUPERUSER" })).toEqual({
    role: "invalid",
  });
});

test("blank fields report required", () => {
  const errors = validateEmployeeForm({
    fullName: "  ",
    email: "",
    departmentId: "",
    positionId: "",
    joinDate: "",
    role: "",
  });
  expect(errors).toEqual({
    fullName: "required",
    email: "required",
    departmentId: "required",
    positionId: "required",
    joinDate: "required",
  });
});

test("a malformed email reports invalid", () => {
  expect(validateEmployeeForm({ ...valid, email: "andi@" }).email).toBe(
    "invalid",
  );
});

test("an unparseable join date reports invalid", () => {
  expect(
    validateEmployeeForm({ ...valid, joinDate: "not-a-date" }).joinDate,
  ).toBe("invalid");
});

test("an overlong name reports tooLong", () => {
  expect(
    validateEmployeeForm({ ...valid, fullName: "A".repeat(101) }).fullName,
  ).toBe("tooLong");
});

test("department names must be present and short", () => {
  expect(validateDepartmentForm({ name: " " })).toEqual({ name: "required" });
  expect(validateDepartmentForm({ name: "A".repeat(101) })).toEqual({
    name: "tooLong",
  });
  expect(validateDepartmentForm({ name: "Operasional" })).toEqual({});
});

test("position names must be present and short", () => {
  expect(validatePositionForm({ name: "", departmentId: "" })).toEqual({
    name: "required",
  });
  expect(validatePositionForm({ name: "Staff", departmentId: "" })).toEqual(
    {},
  );
});

test("the next code follows the highest number under the prefix", () => {
  expect(suggestEmployeeCode("EMP", ["EMP-001", "EMP-002", "EMP-005"])).toBe(
    "EMP-006",
  );
  expect(suggestEmployeeCode("EMP", [])).toBe("EMP-001");
  expect(suggestEmployeeCode("EMP", ["ABC-9", "EMP-012"])).toBe("EMP-013");
  expect(suggestEmployeeCode("EMP", ["EMP-999"])).toBe("EMP-1000");
  expect(suggestEmployeeCode("KRY", ["KRY-003", "EMP-009"])).toBe("KRY-004");
});
