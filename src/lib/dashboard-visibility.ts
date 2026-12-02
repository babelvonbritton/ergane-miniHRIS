// Which dashboard sections one user sees. Pure: the page loads
// the effective permissions once, then asks this function.
import type { Role } from "@/generated/client";
import {
  MANAGER_PERMISSIONS,
  permissionsOfModule,
  type Permission,
  type PermissionModule,
} from "./permissions";

export type DashboardVisibility = {
  employees: boolean;
  attendance: boolean;
  leave: boolean;
  payroll: boolean;
  recruitment: boolean;
  // The employee's own attendance and leave only, never any
  // company-wide element.
  personal: boolean;
};

// A manager sees a module's section only when a position row
// grants one of that module's permissions above the manager
// template: the template alone never opens a manager section,
// except attendance, which a manager always sees.
function managerUnlock(
  module: PermissionModule,
  permissions: ReadonlySet<Permission>,
  explicit: ReadonlySet<Permission>,
): boolean {
  const template = new Set(MANAGER_PERMISSIONS);
  return permissionsOfModule(module).some(
    (permission) =>
      !template.has(permission) &&
      permissions.has(permission) &&
      explicit.has(permission),
  );
}

export function dashboardSections(
  role: Role,
  permissions: ReadonlySet<Permission>,
  explicit: ReadonlySet<Permission>,
): DashboardVisibility {
  const none: DashboardVisibility = {
    employees: false,
    attendance: false,
    leave: false,
    payroll: false,
    recruitment: false,
    personal: false,
  };
  if (role === "EMPLOYEE") return { ...none, personal: true };
  // A section never renders when the user holds no permission
  // in that module at all.
  const moduleVisible = (module: PermissionModule): boolean => {
    if (!permissionsOfModule(module).some((p) => permissions.has(p)))
      return false;
    if (role === "HR") return module !== "payroll";
    if (role === "MANAGER") {
      if (module === "attendance") return true;
      return managerUnlock(module, permissions, explicit);
    }
    return true;
  };
  return {
    employees: moduleVisible("employees"),
    attendance: moduleVisible("attendance"),
    leave: moduleVisible("leave"),
    payroll: moduleVisible("payroll"),
    recruitment: moduleVisible("recruitment"),
    personal: false,
  };
}
