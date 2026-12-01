import type {
  FeatureLevel,
  FeatureModule,
  Role,
} from "@/generated/client";

export type { FeatureLevel, FeatureModule } from "@/generated/client";

// The six areas whose access a position may be granted, and the
// three levels each one may sit at. The string literals are written
// out instead of importing the generated enum objects: this module
// is imported by unit tests, and the generated client cannot be
// imported at runtime there.
export const FEATURE_MODULES: readonly FeatureModule[] = [
  "EMPLOYEES",
  "ATTENDANCE",
  "LEAVE",
  "PAYROLL",
  "RECRUITMENT",
  "SETTINGS",
];

export const FEATURE_LEVELS: readonly FeatureLevel[] = [
  "NONE",
  "VIEW",
  "MANAGE",
];

export function levelRank(level: FeatureLevel): number {
  return level === "MANAGE" ? 2 : level === "VIEW" ? 1 : 0;
}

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

// The role template: what a role may do in each module before any
// position row says otherwise. This matches the role gates the app
// has always enforced, so a company with no position rows behaves
// exactly as it did before per-position access existed.
export function roleModuleLevel(
  role: Role,
  module: FeatureModule,
): FeatureLevel {
  switch (module) {
    case "EMPLOYEES":
      return role === "EMPLOYEE" || role === "MANAGER" ? "VIEW" : "MANAGE";
    case "ATTENDANCE":
      return role === "EMPLOYEE" || role === "MANAGER" ? "VIEW" : "MANAGE";
    case "LEAVE":
      return role === "EMPLOYEE" ? "VIEW" : "MANAGE";
    case "PAYROLL":
      return role === "EMPLOYEE" || role === "MANAGER" ? "VIEW" : "MANAGE";
    case "RECRUITMENT":
      return role === "EMPLOYEE" ? "NONE" : role === "MANAGER" ? "VIEW" : "MANAGE";
    case "SETTINGS":
      return role === "EMPLOYEE" || role === "MANAGER" ? "NONE" : "MANAGE";
  }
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
