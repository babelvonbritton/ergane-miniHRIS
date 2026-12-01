import { test, expect } from "vitest";
import {
  assignableRoles,
  canAssignRole,
  canChangeUserRole,
  canDecideLeave,
  canManageAttendance,
  canManageEmployees,
  canManagePayroll,
  canManageRecruitment,
  canViewRecruitment,
  isCLevel,
} from "../src/lib/access";

test("C-Level, Director and HR may manage employees", () => {
  expect(canManageEmployees("C_LEVEL")).toBe(true);
  expect(canManageEmployees("DIRECTOR")).toBe(true);
  expect(canManageEmployees("HR")).toBe(true);
});

test("C-Level, Director and HR may manage payroll", () => {
  expect(canManagePayroll("C_LEVEL")).toBe(true);
  expect(canManagePayroll("DIRECTOR")).toBe(true);
  expect(canManagePayroll("HR")).toBe(true);
  expect(canManagePayroll("MANAGER")).toBe(false);
  expect(canManagePayroll("EMPLOYEE")).toBe(false);
});

test("manager and employee may not manage employees", () => {
  expect(canManageEmployees("MANAGER")).toBe(false);
  expect(canManageEmployees("EMPLOYEE")).toBe(false);
});

test("C-Level, Director and HR may manage attendance", () => {
  expect(canManageAttendance("C_LEVEL")).toBe(true);
  expect(canManageAttendance("DIRECTOR")).toBe(true);
  expect(canManageAttendance("HR")).toBe(true);
  expect(canManageAttendance("MANAGER")).toBe(false);
  expect(canManageAttendance("EMPLOYEE")).toBe(false);
});

test("manager, C-Level, Director and HR may decide leave", () => {
  expect(canDecideLeave("MANAGER")).toBe(true);
  expect(canDecideLeave("C_LEVEL")).toBe(true);
  expect(canDecideLeave("DIRECTOR")).toBe(true);
  expect(canDecideLeave("HR")).toBe(true);
  expect(canDecideLeave("EMPLOYEE")).toBe(false);
});

test("only C-Level is C-Level", () => {
  expect(isCLevel("C_LEVEL")).toBe(true);
  expect(isCLevel("DIRECTOR")).toBe(false);
  expect(isCLevel("HR")).toBe(false);
});

test("role assignment follows the hierarchy and cannot be reversed", () => {
  expect(assignableRoles("C_LEVEL")).toEqual([
    "C_LEVEL",
    "DIRECTOR",
    "HR",
    "MANAGER",
    "EMPLOYEE",
  ]);
  expect(assignableRoles("DIRECTOR")).toEqual([
    "HR",
    "MANAGER",
    "EMPLOYEE",
  ]);
  expect(assignableRoles("HR")).toEqual(["MANAGER", "EMPLOYEE"]);
  expect(assignableRoles("MANAGER")).toEqual([]);
  expect(assignableRoles("EMPLOYEE")).toEqual([]);

  expect(canAssignRole("HR", "MANAGER")).toBe(true);
  expect(canAssignRole("HR", "EMPLOYEE")).toBe(true);
  expect(canAssignRole("HR", "HR")).toBe(false);
  expect(canAssignRole("HR", "DIRECTOR")).toBe(false);
  expect(canAssignRole("DIRECTOR", "HR")).toBe(true);
  expect(canAssignRole("DIRECTOR", "DIRECTOR")).toBe(false);
  expect(canAssignRole("DIRECTOR", "C_LEVEL")).toBe(false);
  expect(canAssignRole("C_LEVEL", "DIRECTOR")).toBe(true);
});

test("changing a user's role touches both ends of the hierarchy", () => {
  // Only C-Level may change a Director's role, in either direction.
  expect(canChangeUserRole("C_LEVEL", "DIRECTOR", "MANAGER")).toBe(true);
  expect(canChangeUserRole("C_LEVEL", "MANAGER", "DIRECTOR")).toBe(true);
  expect(canChangeUserRole("DIRECTOR", "DIRECTOR", "MANAGER")).toBe(false);
  expect(canChangeUserRole("DIRECTOR", "MANAGER", "DIRECTOR")).toBe(false);
  expect(canChangeUserRole("HR", "MANAGER", "EMPLOYEE")).toBe(true);
  expect(canChangeUserRole("HR", "MANAGER", "HR")).toBe(false);
  expect(canChangeUserRole("HR", "HR", "EMPLOYEE")).toBe(false);
});

test("HR, Director and C-Level manage recruitment; managers read it", () => {
  expect(canManageRecruitment("C_LEVEL")).toBe(true);
  expect(canManageRecruitment("DIRECTOR")).toBe(true);
  expect(canManageRecruitment("HR")).toBe(true);
  expect(canManageRecruitment("MANAGER")).toBe(false);
  expect(canManageRecruitment("EMPLOYEE")).toBe(false);
  expect(canViewRecruitment("MANAGER")).toBe(true);
  expect(canViewRecruitment("EMPLOYEE")).toBe(false);
});
