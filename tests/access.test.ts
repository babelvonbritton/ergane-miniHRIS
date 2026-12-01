import { test, expect } from "vitest";
import { canManageEmployees } from "../src/lib/access";

test("platform admin, company admin and HR may manage employees", () => {
  expect(canManageEmployees("PLATFORM_ADMIN")).toBe(true);
  expect(canManageEmployees("COMPANY_ADMIN")).toBe(true);
  expect(canManageEmployees("HR")).toBe(true);
});

test("manager and employee may not manage employees", () => {
  expect(canManageEmployees("MANAGER")).toBe(false);
  expect(canManageEmployees("EMPLOYEE")).toBe(false);
});
