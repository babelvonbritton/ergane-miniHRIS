import type { Role } from "@/generated/client";
import {
  FEATURE_LEVELS,
  FEATURE_MODULES,
  levelRank,
  roleModuleLevel,
  roleRank,
  type FeatureLevel,
  type FeatureModule,
} from "./access";

// One stored row for a position: it wins over the role template
// for its module, and says nothing about the other modules.
export type PositionAccessRow = {
  module: FeatureModule;
  level: FeatureLevel;
};

export type ModuleAccessMap = Record<FeatureModule, FeatureLevel>;

// The effective access for one user: the role template, with any
// position row winning for its own module. A user with no linked
// employee, or no position, gets the template alone.
export function resolveEffectiveAccess(
  role: Role,
  rows: PositionAccessRow[],
): ModuleAccessMap {
  const access = {} as ModuleAccessMap;
  for (const mod of FEATURE_MODULES) {
    access[mod] = roleModuleLevel(role, mod);
  }
  for (const row of rows) {
    access[row.module] = row.level;
  }
  return access;
}

export function meetsLevel(level: FeatureLevel, min: FeatureLevel): boolean {
  return levelRank(level) >= levelRank(min);
}

// The levels a position's form starts from: stored rows win, and
// an unset module starts from the role template of the position's
// least-privileged holders, so the form never starts by granting
// more than the template of someone already in the position. A
// holder with no account counts as employee-level, and a position
// with no holders starts from the employee template.
export function positionFormLevels(
  rows: PositionAccessRow[],
  holderRoles: (Role | null)[],
): ModuleAccessMap {
  const base =
    holderRoles.length === 0
      ? "EMPLOYEE"
      : holderRoles.reduce<Role>(
          (lowest, role) =>
            roleRank(role ?? "EMPLOYEE") < roleRank(lowest)
              ? (role ?? "EMPLOYEE")
              : lowest,
          holderRoles[0] ?? "EMPLOYEE",
        );
  const access = {} as ModuleAccessMap;
  for (const mod of FEATURE_MODULES) {
    access[mod] = roleModuleLevel(base, mod);
  }
  for (const row of rows) {
    access[row.module] = row.level;
  }
  return access;
}

// Parses a stored levels snapshot back into a full map. Unknown
// modules and levels are dropped; a module missing from the
// snapshot falls back to the role template.
export function parseLevelMap(value: unknown, role: Role): ModuleAccessMap {
  const access = {} as ModuleAccessMap;
  for (const mod of FEATURE_MODULES) {
    access[mod] = roleModuleLevel(role, mod);
  }
  if (typeof value !== "object" || value === null) return access;
  for (const [key, level] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (
      (FEATURE_MODULES as readonly string[]).includes(key) &&
      (FEATURE_LEVELS as readonly string[]).includes(level as string)
    ) {
      access[key as FeatureModule] = level as FeatureLevel;
    }
  }
  return access;
}

// Leave has two tiers inside "manage": deciding requests is a
// manager's job, while administering leave (recording for others,
// cancelling for others, managing leave types) is an HR job. The
// role template gives managers the first tier only. A position row
// that sets LEAVE to MANAGE grants both tiers explicitly, so the
// admin who set it chose full leave management for that position.
export function canAdministerLeave(
  role: Role,
  effectiveLeave: FeatureLevel,
  leaveExplicit: boolean,
): boolean {
  if (effectiveLeave !== "MANAGE") return false;
  if (leaveExplicit) return true;
  return (
    role === "OWNER" ||
    role === "C_LEVEL" ||
    role === "DIRECTOR" ||
    role === "HR"
  );
}

// The approval rule for a pending proposal: the approver must be a
// different user whose role is strictly higher than the role the
// proposer held when they proposed. Any higher role may approve,
// not just the next rung up; self-approval is never allowed.
export function canApproveProposal(
  proposerRole: Role,
  proposerId: string,
  approverRole: Role,
  approverId: string,
): boolean {
  if (approverId === proposerId) return false;
  return roleRank(approverRole) > roleRank(proposerRole);
}
