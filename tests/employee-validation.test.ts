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
  employeeCode: "EMP-001",
  departmentId: "d1",
  positionId: "p1",
  joinDate: "2024-01-15",
};

test("a complete form has no errors", () => {
  expect(validateEmployeeForm(valid)).toEqual({});
});

test("blank fields report required", () => {
  const errors = validateEmployeeForm({
    fullName: "  ",
    email: "",
    employeeCode: "",
    departmentId: "",
    positionId: "",
    joinDate: "",
  });
  expect(errors).toEqual({
    fullName: "required",
    email: "required",
    employeeCode: "required",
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

test("a code with spaces or slashes reports invalid", () => {
  expect(validateEmployeeForm({ ...valid, employeeCode: "EMP 1" }).employeeCode).toBe(
    "invalid",
  );
  expect(
    validateEmployeeForm({ ...valid, employeeCode: "EMP/1" }).employeeCode,
  ).toBe("invalid");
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

test("the next code follows the highest EMP number", () => {
  expect(suggestEmployeeCode(["EMP-001", "EMP-002", "EMP-005"])).toBe(
    "EMP-006",
  );
  expect(suggestEmployeeCode([])).toBe("EMP-001");
  expect(suggestEmployeeCode(["ABC-9", "EMP-012"])).toBe("EMP-013");
  expect(suggestEmployeeCode(["EMP-999"])).toBe("EMP-1000");
});
