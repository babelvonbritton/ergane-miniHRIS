import type { Role } from "@/generated/client";

// Roles that may change employee data in their company. Everyone
// with a company may read it; EMPLOYEE is scoped to their own
// record by the pages that serve it.
export const MANAGER_ROLES: Role[] = [
  "PLATFORM_ADMIN",
  "COMPANY_ADMIN",
  "HR",
];

export function canManageEmployees(role: Role): boolean {
  return MANAGER_ROLES.includes(role);
}
