// Granular feature access: every module is split into sections,
// and every section into actions. Each action is one permission
// key, and a position carries one row per permission that
// overrides the role template for that permission. No row means
// the template decides.
import type { Role } from "@/generated/client";
import { roleRank } from "./access";

export type Permission =
  | "employees.directory.view"
  | "employees.directory.create"
  | "employees.directory.edit"
  | "employees.directory.setStatus"
  | "employees.organization.view"
  | "employees.organization.manage"
  | "attendance.self.view"
  | "attendance.self.checkIn"
  | "attendance.self.checkOut"
  | "attendance.roster.view"
  | "attendance.records.create"
  | "attendance.records.edit"
  | "attendance.records.delete"
  | "leave.requests.view"
  | "leave.requests.request"
  | "leave.requests.requestForOthers"
  | "leave.requests.decide"
  | "leave.requests.cancelOwn"
  | "leave.requests.cancelOthers"
  | "leave.types.view"
  | "leave.types.manage"
  | "payroll.runs.view"
  | "payroll.runs.create"
  | "payroll.runs.finalize"
  | "payroll.payslips.view"
  | "payroll.paychecks.view"
  | "payroll.salaries.view"
  | "payroll.salaries.edit"
  | "payroll.settings.view"
  | "payroll.settings.edit"
  | "recruitment.postings.view"
  | "recruitment.postings.create"
  | "recruitment.postings.edit"
  | "recruitment.applicants.view"
  | "recruitment.applicants.move"
  | "recruitment.applicants.hire"
  | "recruitment.applicants.downloadCv"
  | "settings.profile.view"
  | "settings.profile.edit"
  | "settings.users.view"
  | "settings.users.grant"
  | "settings.users.changeRole"
  | "settings.users.setActive"
  | "settings.users.revokeInvitation"
  | "settings.audit.view"
  | "settings.errorLog.view"
  | "settings.featureAccess.view"
  | "settings.featureAccess.propose";

export type PermissionModule =
  | "employees"
  | "attendance"
  | "leave"
  | "payroll"
  | "recruitment"
  | "settings";

export type PermissionSectionDef = {
  key: string;
  permissions: readonly Permission[];
};

export type PermissionModuleDef = {
  module: PermissionModule;
  sections: readonly PermissionSectionDef[];
};

// The catalog: module, then section, then action. The order
// here is the order the grant form shows them in.
export const PERMISSION_CATALOG: readonly PermissionModuleDef[] = [
  {
    module: "employees",
    sections: [
      {
        key: "directory",
        permissions: [
          "employees.directory.view",
          "employees.directory.create",
          "employees.directory.edit",
          "employees.directory.setStatus",
        ],
      },
      {
        key: "organization",
        permissions: [
          "employees.organization.view",
          "employees.organization.manage",
        ],
      },
    ],
  },
  {
    module: "attendance",
    sections: [
      {
        key: "self",
        permissions: [
          "attendance.self.view",
          "attendance.self.checkIn",
          "attendance.self.checkOut",
        ],
      },
      {
        key: "roster",
        permissions: ["attendance.roster.view"],
      },
      {
        key: "records",
        permissions: [
          "attendance.records.create",
          "attendance.records.edit",
          "attendance.records.delete",
        ],
      },
    ],
  },
  {
    module: "leave",
    sections: [
      {
        key: "requests",
        permissions: [
          "leave.requests.view",
          "leave.requests.request",
          "leave.requests.requestForOthers",
          "leave.requests.decide",
          "leave.requests.cancelOwn",
          "leave.requests.cancelOthers",
        ],
      },
      {
        key: "types",
        permissions: ["leave.types.view", "leave.types.manage"],
      },
    ],
  },
  {
    module: "payroll",
    sections: [
      {
        key: "runs",
        permissions: [
          "payroll.runs.view",
          "payroll.runs.create",
          "payroll.runs.finalize",
        ],
      },
      {
        key: "payslips",
        permissions: ["payroll.payslips.view"],
      },
      {
        key: "paychecks",
        permissions: ["payroll.paychecks.view"],
      },
      {
        key: "salaries",
        permissions: ["payroll.salaries.view", "payroll.salaries.edit"],
      },
      {
        key: "settings",
        permissions: ["payroll.settings.view", "payroll.settings.edit"],
      },
    ],
  },
  {
    module: "recruitment",
    sections: [
      {
        key: "postings",
        permissions: [
          "recruitment.postings.view",
          "recruitment.postings.create",
          "recruitment.postings.edit",
        ],
      },
      {
        key: "applicants",
        permissions: [
          "recruitment.applicants.view",
          "recruitment.applicants.move",
          "recruitment.applicants.hire",
          "recruitment.applicants.downloadCv",
        ],
      },
    ],
  },
  {
    module: "settings",
    sections: [
      {
        key: "profile",
        permissions: ["settings.profile.view", "settings.profile.edit"],
      },
      {
        key: "users",
        permissions: [
          "settings.users.view",
          "settings.users.grant",
          "settings.users.changeRole",
          "settings.users.setActive",
          "settings.users.revokeInvitation",
        ],
      },
      {
        key: "audit",
        permissions: ["settings.audit.view"],
      },
      {
        key: "errorLog",
        permissions: ["settings.errorLog.view"],
      },
      {
        key: "featureAccess",
        permissions: [
          "settings.featureAccess.view",
          "settings.featureAccess.propose",
        ],
      },
    ],
  },
];

export const ALL_PERMISSIONS: readonly Permission[] =
  PERMISSION_CATALOG.flatMap((def) =>
    def.sections.flatMap((section) => section.permissions),
  );

export function permissionsOfModule(
  module: PermissionModule,
): readonly Permission[] {
  return (
    PERMISSION_CATALOG.find((def) => def.module === module)?.sections.flatMap(
      (section) => section.permissions,
    ) ?? []
  );
}

// The manager template: the old template's VIEW permissions,
// plus leave decide. Managers view the rest and manage leave;
// they hold no settings permission except opening the feature
// access page, which they could already do by role.
export const MANAGER_PERMISSIONS: readonly Permission[] = [
  "employees.directory.view",
  "attendance.self.view",
  "attendance.self.checkIn",
  "attendance.self.checkOut",
  "leave.requests.view",
  "leave.requests.request",
  "leave.requests.cancelOwn",
  "leave.requests.decide",
  "payroll.runs.view",
  "payroll.payslips.view",
  "payroll.paychecks.view",
  "recruitment.postings.view",
  "recruitment.applicants.view",
  "recruitment.applicants.downloadCv",
  "settings.featureAccess.view",
  "settings.featureAccess.propose",
];

// The employee template: the old template's VIEW permissions,
// all scoped to the employee's own records by the pages.
export const EMPLOYEE_PERMISSIONS: readonly Permission[] = [
  "employees.directory.view",
  "attendance.self.view",
  "attendance.self.checkIn",
  "attendance.self.checkOut",
  "leave.requests.view",
  "leave.requests.request",
  "leave.requests.cancelOwn",
  "payroll.payslips.view",
  "payroll.paychecks.view",
];

// The role template: what a role holds before any position row
// says otherwise. Owner, C-Level, Director and HR hold every
// permission; the manager and employee sets above match the
// old template exactly, so a company with no position rows
// behaves exactly as it did before granular access.
export function rolePermissions(role: Role): ReadonlySet<Permission> {
  if (role === "MANAGER") return new Set(MANAGER_PERMISSIONS);
  if (role === "EMPLOYEE") return new Set(EMPLOYEE_PERMISSIONS);
  return new Set(ALL_PERMISSIONS);
}

// One stored row for a position: it wins over the role template
// for its permission, and says nothing about the others.
export type PositionPermissionRow = {
  permission: Permission;
  granted: boolean;
};

// The effective permissions for one user: the role template,
// with any position row winning for its own permission. A user
// with no linked employee, or no position, gets the template
// alone.
export function resolveEffectivePermissions(
  role: Role,
  rows: PositionPermissionRow[],
): ReadonlySet<Permission> {
  const held = new Set(rolePermissions(role));
  for (const row of rows) {
    if (row.granted) held.add(row.permission);
    else held.delete(row.permission);
  }
  return held;
}

// The permissions a position's form starts from: stored rows
// win, and an unset permission starts from the role template of
// the position's least-privileged holders, so the form never
// starts by granting more than the template of someone already
// in the position. A holder with no account counts as
// employee-level, and a position with no holders starts from
// the employee template.
export function positionFormPermissions(
  rows: PositionPermissionRow[],
  holderRoles: (Role | null)[],
): Record<Permission, boolean> {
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
  const template = rolePermissions(base);
  const permissions = {} as Record<Permission, boolean>;
  for (const permission of ALL_PERMISSIONS) {
    permissions[permission] = template.has(permission);
  }
  for (const row of rows) {
    permissions[row.permission] = row.granted;
  }
  return permissions;
}

// Parses a stored permission map back into a full map. Unknown
// permissions are dropped; a permission missing from the map
// falls back to the role template.
export function parsePermissionMap(
  value: unknown,
  role: Role,
): Record<Permission, boolean> {
  const template = rolePermissions(role);
  const permissions = {} as Record<Permission, boolean>;
  for (const permission of ALL_PERMISSIONS) {
    permissions[permission] = template.has(permission);
  }
  if (typeof value !== "object" || value === null) return permissions;
  for (const [key, granted] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (
      (ALL_PERMISSIONS as readonly string[]).includes(key) &&
      typeof granted === "boolean"
    ) {
      permissions[key as Permission] = granted;
    }
  }
  return permissions;
}

// The permissions the submitted map grants above the
// proposer's own effective permissions. Nobody may grant a
// permission they do not hold; denying one is always allowed.
export function permissionsAboveOwnAccess(
  submitted: Record<Permission, boolean>,
  actorPermissions: ReadonlySet<Permission>,
): Permission[] {
  return ALL_PERMISSIONS.filter(
    (permission) => submitted[permission] && !actorPermissions.has(permission),
  );
}

// The approval rule for a pending proposal: the approver must be
// a different user whose role is strictly higher than the role
// the proposer held when they proposed. Any higher role may
// approve, not just the next rung up; self-approval is never
// allowed.
export function canApproveProposal(
  proposerRole: Role,
  proposerId: string,
  approverRole: Role,
  approverId: string,
): boolean {
  if (approverId === proposerId) return false;
  return roleRank(approverRole) > roleRank(proposerRole);
}
