// Which dashboard sections one user sees. Pure: the page loads
// the effective access once, then asks this function.
import type { Role } from "@/generated/client";
import type { FeatureModule } from "@/generated/client";
import type { ModuleAccessMap } from "./feature-access";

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

export function dashboardSections(
  role: Role,
  access: ModuleAccessMap,
  explicit: ReadonlySet<FeatureModule>,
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
  // A module's section for a manager, except attendance: only
  // when their position explicitly grants MANAGE for it. The
  // role template alone (VIEW) never opens a manager section.
  const moduleVisible = (module: FeatureModule): boolean => {
    if (access[module] === "NONE") return false;
    if (role === "HR") return module !== "PAYROLL";
    if (role === "MANAGER") {
      if (module === "ATTENDANCE") return true;
      return explicit.has(module) && access[module] === "MANAGE";
    }
    return true;
  };
  return {
    employees: moduleVisible("EMPLOYEES"),
    attendance: moduleVisible("ATTENDANCE"),
    leave: moduleVisible("LEAVE"),
    payroll: moduleVisible("PAYROLL"),
    recruitment: moduleVisible("RECRUITMENT"),
    personal: false,
  };
}
