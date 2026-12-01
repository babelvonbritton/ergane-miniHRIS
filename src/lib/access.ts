import type { Role } from "@/generated/client";

// Roles that may change employee data in their company. Everyone
// with a company may read it; EMPLOYEE is scoped to their own
// record by the pages that serve it.
export const MANAGER_ROLES: Role[] = ["C_LEVEL", "DIRECTOR", "HR"];

export function canManageEmployees(role: Role): boolean {
  return MANAGER_ROLES.includes(role);
}

// C-Level runs the whole system. It is the only role that may
// change another user's role, including a Director's.
export function isCLevel(role: Role): boolean {
  return role === "C_LEVEL";
}

export function canChangeRoles(role: Role): boolean {
  return role === "C_LEVEL";
}

// The same three roles manage attendance: HR records it, Directors
// and C-Level oversee it.
export function canManageAttendance(role: Role): boolean {
  return MANAGER_ROLES.includes(role);
}

// Leave decisions add the requester's manager: a manager approves
// or rejects their own team's requests, alongside the three roles
// that manage employees.
export function canDecideLeave(role: Role): boolean {
  return role === "MANAGER" || MANAGER_ROLES.includes(role);
}

// Directors are hard-scoped to their own company: every repository
// call takes the caller's companyId, and there is no cross-company
// read path anywhere in the app. A Director can never see another
// company's data, including its settings.
