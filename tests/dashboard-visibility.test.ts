// Which dashboard sections one user sees: the visibility matrix
// the user specified (Owner/C-Level/Director all, HR all but
// payroll, Manager attendance plus only sections a position row
// unlocked with a manage-tier permission, Employee personal
// only) and the universal guard for every role: a section never
// renders when the user holds no permission in that module.
import { describe, expect, it } from "vitest";
import { dashboardSections } from "../src/lib/dashboard-visibility";
import {
  ALL_PERMISSIONS,
  rolePermissions,
  type Permission,
} from "../src/lib/permissions";

const noExplicit = new Set<Permission>();

function withoutModule(
  permissions: ReadonlySet<Permission>,
  module: string,
): Set<Permission> {
  return new Set(
    [...permissions].filter((p) => !p.startsWith(`${module}.`)),
  );
}

describe("dashboardSections", () => {
  it("shows everything to the Owner", () => {
    expect(
      dashboardSections("OWNER", rolePermissions("OWNER"), noExplicit),
    ).toEqual({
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
      expect(dashboardSections(role, rolePermissions(role), noExplicit)).toEqual({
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
    expect(dashboardSections("HR", rolePermissions("HR"), noExplicit)).toEqual({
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
      dashboardSections("MANAGER", rolePermissions("MANAGER"), noExplicit),
    ).toEqual({
      employees: false,
      attendance: true,
      leave: false,
      payroll: false,
      recruitment: false,
      personal: false,
    });
  });

  it("shows payroll to a Manager with an explicit payroll manage grant", () => {
    const permissions = new Set(rolePermissions("MANAGER"));
    permissions.add("payroll.runs.create");
    expect(
      dashboardSections(
        "MANAGER",
        permissions,
        new Set<Permission>(["payroll.runs.create"]),
      ),
    ).toMatchObject({ attendance: true, payroll: true, leave: false });
  });

  it("shows leave to a Manager with an explicit leave admin grant", () => {
    const permissions = new Set(rolePermissions("MANAGER"));
    permissions.add("leave.types.view");
    expect(
      dashboardSections(
        "MANAGER",
        permissions,
        new Set<Permission>(["leave.types.view"]),
      ),
    ).toMatchObject({ attendance: true, leave: true, payroll: false });
  });

  it("does not open payroll for a Manager whose row only repeats the template", () => {
    // The row grants payroll.runs.view, which the manager
    // template already holds: no manage-tier grant, no section.
    expect(
      dashboardSections(
        "MANAGER",
        rolePermissions("MANAGER"),
        new Set<Permission>(["payroll.runs.view"]),
      ),
    ).toMatchObject({ attendance: true, payroll: false });
  });

  it("shows only the personal view to a common Employee", () => {
    expect(
      dashboardSections("EMPLOYEE", rolePermissions("EMPLOYEE"), noExplicit),
    ).toEqual({
      employees: false,
      attendance: false,
      leave: false,
      payroll: false,
      recruitment: false,
      personal: true,
    });
  });

  it("never shows a module with no permission to any role", () => {
    const owner = withoutModule(rolePermissions("OWNER"), "attendance");
    expect(dashboardSections("OWNER", owner, noExplicit).attendance).toBe(
      false,
    );
    const hr = withoutModule(rolePermissions("HR"), "attendance");
    expect(dashboardSections("HR", hr, noExplicit).attendance).toBe(false);
    const manager = withoutModule(rolePermissions("MANAGER"), "attendance");
    expect(
      dashboardSections("MANAGER", manager, new Set<Permission>(["attendance.roster.view"])).attendance,
    ).toBe(false);
  });

  it("the catalog still covers every dashboard module", () => {
    for (const mod of ["employees", "attendance", "leave", "payroll", "recruitment"]) {
      expect(
        ALL_PERMISSIONS.some((p) => p.startsWith(`${mod}.`)),
      ).toBe(true);
    }
  });
});
