import { test, expect } from "vitest";
import {
  canChangeRoles,
  canDecideLeave,
  canManageAttendance,
  canManageEmployees,
  isCLevel,
} from "../src/lib/access";

test("C-Level, Director and HR may manage employees", () => {
  expect(canManageEmployees("C_LEVEL")).toBe(true);
  expect(canManageEmployees("DIRECTOR")).toBe(true);
  expect(canManageEmployees("HR")).toBe(true);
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

test("only C-Level may change roles", () => {
  expect(canChangeRoles("C_LEVEL")).toBe(true);
  expect(canChangeRoles("DIRECTOR")).toBe(false);
  expect(canChangeRoles("HR")).toBe(false);
  expect(canChangeRoles("MANAGER")).toBe(false);
  expect(canChangeRoles("EMPLOYEE")).toBe(false);
});
