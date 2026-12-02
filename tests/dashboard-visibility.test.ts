// Which dashboard sections one user sees: the visibility matrix
// the user specified (Owner/C-Level/Director all, HR all but
// payroll, Manager attendance plus only explicitly granted
// MANAGE modules, Employee personal only) and the universal NONE
// guard for every role.
import { describe, expect, it } from "vitest";
import type { FeatureModule } from "../src/generated/client";
import type { ModuleAccessMap } from "../src/lib/feature-access";
import { dashboardSections } from "../src/lib/dashboard-visibility";

const ALL_MANAGE: ModuleAccessMap = {
  EMPLOYEES: "MANAGE",
  ATTENDANCE: "MANAGE",
  LEAVE: "MANAGE",
  PAYROLL: "MANAGE",
  RECRUITMENT: "MANAGE",
  SETTINGS: "MANAGE",
};

const MANAGER_TEMPLATE: ModuleAccessMap = {
  EMPLOYEES: "VIEW",
  ATTENDANCE: "VIEW",
  LEAVE: "MANAGE",
  PAYROLL: "VIEW",
  RECRUITMENT: "VIEW",
  SETTINGS: "NONE",
};

const EMPLOYEE_TEMPLATE: ModuleAccessMap = {
  EMPLOYEES: "VIEW",
  ATTENDANCE: "VIEW",
  LEAVE: "VIEW",
  PAYROLL: "VIEW",
  RECRUITMENT: "NONE",
  SETTINGS: "NONE",
};

const noExplicit = new Set<FeatureModule>();

describe("dashboardSections", () => {
  it("shows everything to the Owner", () => {
    expect(dashboardSections("OWNER", ALL_MANAGE, noExplicit)).toEqual({
      employees: true,
      attendance: true,
      leave: true,
      payroll: true,
      recruitment: true,
      personal: false,
    });
  });

  it("shows everything to C-Level and Director", () => {
    for (const role of ["C_LEVEL", "DIRECTOR"] as const) {
      expect(dashboardSections(role, ALL_MANAGE, noExplicit)).toEqual({
        employees: true,
        attendance: true,
        leave: true,
        payroll: true,
        recruitment: true,
        personal: false,
      });
    }
  });

  it("shows everything but payroll to HR", () => {
    expect(dashboardSections("HR", ALL_MANAGE, noExplicit)).toEqual({
      employees: true,
      attendance: true,
      leave: true,
      payroll: false,
      recruitment: true,
      personal: false,
    });
  });

  it("shows only attendance to a default Manager", () => {
    expect(
      dashboardSections("MANAGER", MANAGER_TEMPLATE, noExplicit),
    ).toEqual({
      employees: false,
      attendance: true,
      leave: false,
      payroll: false,
      recruitment: false,
      personal: false,
    });
  });

  it("shows payroll to a Manager with a PAYROLL MANAGE grant", () => {
    const access: ModuleAccessMap = { ...MANAGER_TEMPLATE, PAYROLL: "MANAGE" };
    expect(
      dashboardSections("MANAGER", access, new Set(["PAYROLL"])),
    ).toMatchObject({ attendance: true, payroll: true, leave: false });
  });

  it("shows leave to a Manager with a LEAVE MANAGE grant", () => {
    const access: ModuleAccessMap = { ...MANAGER_TEMPLATE, LEAVE: "MANAGE" };
    expect(
      dashboardSections("MANAGER", access, new Set(["LEAVE"])),
    ).toMatchObject({ attendance: true, leave: true, payroll: false });
  });

  it("shows only the personal view to a common Employee", () => {
    expect(
      dashboardSections("EMPLOYEE", EMPLOYEE_TEMPLATE, noExplicit),
    ).toEqual({
      employees: false,
      attendance: false,
      leave: false,
      payroll: false,
      recruitment: false,
      personal: true,
    });
  });

  it("never shows a NONE module to any role", () => {
    const access: ModuleAccessMap = { ...ALL_MANAGE, ATTENDANCE: "NONE" };
    expect(dashboardSections("OWNER", access, noExplicit).attendance).toBe(
      false,
    );
    expect(dashboardSections("HR", access, noExplicit).attendance).toBe(
      false,
    );
    expect(
      dashboardSections("MANAGER", access, new Set(["ATTENDANCE"]))
        .attendance,
    ).toBe(false);
  });
});
