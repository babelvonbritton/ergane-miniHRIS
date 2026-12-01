import { test, expect } from "vitest";
import {
  assignableRoles,
  canAssignRole,
  canChangeUserRole,
  isCLevel,
  isOwner,
  levelRank,
  roleModuleLevel,
  roleRank,
} from "../src/lib/access";

test("the role template matches the gates the app has always enforced", () => {
  const template = {
    OWNER: {
      EMPLOYEES: "MANAGE",
      ATTENDANCE: "MANAGE",
      LEAVE: "MANAGE",
      PAYROLL: "MANAGE",
      RECRUITMENT: "MANAGE",
      SETTINGS: "MANAGE",
    },
    C_LEVEL: {
      EMPLOYEES: "MANAGE",
      ATTENDANCE: "MANAGE",
      LEAVE: "MANAGE",
      PAYROLL: "MANAGE",
      RECRUITMENT: "MANAGE",
      SETTINGS: "MANAGE",
    },
    DIRECTOR: {
      EMPLOYEES: "MANAGE",
      ATTENDANCE: "MANAGE",
      LEAVE: "MANAGE",
      PAYROLL: "MANAGE",
      RECRUITMENT: "MANAGE",
      SETTINGS: "MANAGE",
    },
    HR: {
      EMPLOYEES: "MANAGE",
      ATTENDANCE: "MANAGE",
      LEAVE: "MANAGE",
      PAYROLL: "MANAGE",
      RECRUITMENT: "MANAGE",
      SETTINGS: "MANAGE",
    },
    MANAGER: {
      EMPLOYEES: "VIEW",
      ATTENDANCE: "VIEW",
      LEAVE: "MANAGE",
      PAYROLL: "VIEW",
      RECRUITMENT: "VIEW",
      SETTINGS: "NONE",
    },
    EMPLOYEE: {
      EMPLOYEES: "VIEW",
      ATTENDANCE: "VIEW",
      LEAVE: "VIEW",
      PAYROLL: "VIEW",
      RECRUITMENT: "NONE",
      SETTINGS: "NONE",
    },
  } as const;
  for (const [role, modules] of Object.entries(template)) {
    for (const [module, level] of Object.entries(modules)) {
      expect(
        roleModuleLevel(
          role as keyof typeof template,
          module as keyof (typeof template)["OWNER"],
        ),
      ).toBe(level);
    }
  }
});

test("levels rank none below view below manage", () => {
  expect(levelRank("NONE")).toBe(0);
  expect(levelRank("VIEW")).toBe(1);
  expect(levelRank("MANAGE")).toBe(2);
});

test("the hierarchy ranks Owner above C-Level", () => {
  expect(roleRank("OWNER")).toBeGreaterThan(roleRank("C_LEVEL"));
  expect(roleRank("C_LEVEL")).toBeGreaterThan(roleRank("DIRECTOR"));
  expect(roleRank("DIRECTOR")).toBeGreaterThan(roleRank("HR"));
  expect(roleRank("HR")).toBeGreaterThan(roleRank("MANAGER"));
  expect(roleRank("MANAGER")).toBeGreaterThan(roleRank("EMPLOYEE"));
  expect(isOwner("OWNER")).toBe(true);
  expect(isOwner("C_LEVEL")).toBe(false);
  expect(isCLevel("C_LEVEL")).toBe(true);
  expect(isCLevel("OWNER")).toBe(false);
});

test("role assignment follows the hierarchy and cannot be reversed", () => {
  expect(assignableRoles("OWNER")).toEqual([
    "OWNER",
    "C_LEVEL",
    "DIRECTOR",
    "HR",
    "MANAGER",
    "EMPLOYEE",
  ]);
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

  expect(canAssignRole("OWNER", "OWNER")).toBe(true);
  expect(canAssignRole("OWNER", "C_LEVEL")).toBe(true);
  expect(canAssignRole("C_LEVEL", "OWNER")).toBe(false);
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
  // Only the Owner may change an Owner's or a C-Level's role.
  expect(canChangeUserRole("OWNER", "C_LEVEL", "MANAGER")).toBe(true);
  expect(canChangeUserRole("OWNER", "OWNER", "C_LEVEL")).toBe(true);
  expect(canChangeUserRole("C_LEVEL", "OWNER", "MANAGER")).toBe(false);
  expect(canChangeUserRole("C_LEVEL", "C_LEVEL", "MANAGER")).toBe(true);
  expect(canChangeUserRole("C_LEVEL", "DIRECTOR", "MANAGER")).toBe(true);
  expect(canChangeUserRole("C_LEVEL", "MANAGER", "DIRECTOR")).toBe(true);
  expect(canChangeUserRole("DIRECTOR", "DIRECTOR", "MANAGER")).toBe(false);
  expect(canChangeUserRole("DIRECTOR", "MANAGER", "DIRECTOR")).toBe(false);
  expect(canChangeUserRole("HR", "MANAGER", "EMPLOYEE")).toBe(true);
  expect(canChangeUserRole("HR", "MANAGER", "HR")).toBe(false);
  expect(canChangeUserRole("HR", "HR", "EMPLOYEE")).toBe(false);
});
