import type { Role } from "@/generated/client";

// The hierarchy, highest first. The Owner sits above C-Level: a
// C-Level seat (CTO, COO, CFO) is a position, not a rung above
// the Owner.
export const ROLE_RANK: Record<Role, number> = {
  OWNER: 5,
  C_LEVEL: 4,
  DIRECTOR: 3,
  HR: 2,
  MANAGER: 1,
  EMPLOYEE: 0,
};

export function roleRank(role: Role): number {
  return ROLE_RANK[role];
}

export function isOwner(role: Role): boolean {
  return role === "OWNER";
}

export function isCLevel(role: Role): boolean {
  return role === "C_LEVEL";
}

// Who may assign which roles, on the employee creation form and
// anywhere else a role is granted. The hierarchy cannot be
// reversed: a role may only assign roles below its own, plus its
// own level for the Owner alone. Only the Owner assigns the Owner
// role or a C-Level role.
export function assignableRoles(role: Role): Role[] {
  if (role === "OWNER")
    return ["OWNER", "C_LEVEL", "DIRECTOR", "HR", "MANAGER", "EMPLOYEE"];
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
// the assigner may assign, so only the Owner can change an
// Owner's or a C-Level's role, in either direction.
export function canChangeUserRole(
  assigner: Role,
  current: Role,
  target: Role,
): boolean {
  const allowed = assignableRoles(assigner);
  return allowed.includes(current) && allowed.includes(target);
}
