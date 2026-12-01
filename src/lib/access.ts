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

// Who may assign which roles, on the employee creation form and
// anywhere else a role is granted. The hierarchy cannot be
// reversed: a role may only assign roles below its own.
// HR assigns Manager and Employee; a Director also assigns HR;
// C-Level assigns every role, including Director.
export function assignableRoles(role: Role): Role[] {
  if (role === "C_LEVEL")
    return ["C_LEVEL", "DIRECTOR", "HR", "MANAGER", "EMPLOYEE"];
  if (role === "DIRECTOR") return ["HR", "MANAGER", "EMPLOYEE"];
  if (role === "HR") return ["MANAGER", "EMPLOYEE"];
  return [];
}

export function canAssignRole(assigner: Role, target: Role): boolean {
  return assignableRoles(assigner).includes(target);
}

// Changing an existing user's role touches both ends: the role
// they have now and the role they would get. Both must be roles
// the assigner may assign, so only C-Level can change a
// Director's role, in either direction.
export function canChangeUserRole(
  assigner: Role,
  current: Role,
  target: Role,
): boolean {
  const allowed = assignableRoles(assigner);
  return allowed.includes(current) && allowed.includes(target);
}

// The same three roles manage attendance: HR records it, Directors
// and C-Level oversee it.
export function canManageAttendance(role: Role): boolean {
  return MANAGER_ROLES.includes(role);
}

// The same three roles manage payroll: HR runs it, Directors
// and C-Level oversee it. Managers read runs and payslips but
// never create, finalise or change a rate.
export function canManagePayroll(role: Role): boolean {
  return MANAGER_ROLES.includes(role);
}

// The same three roles manage recruitment: HR runs it, Directors
// and C-Level oversee it. Managers read the pipeline; employees
// have no recruitment access at all.
export function canManageRecruitment(role: Role): boolean {
  return MANAGER_ROLES.includes(role);
}

export function canViewRecruitment(role: Role): boolean {
  return role === "MANAGER" || MANAGER_ROLES.includes(role);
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
