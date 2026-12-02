// Granular feature access: the permission catalog, the role
// template, row overrides, and the propose/decide service. The
// invariant under test: with no position rows, the permission
// sets reproduce the old none/view/manage template exactly.
import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ALL_PERMISSIONS,
  canApproveProposal,
  parsePermissionMap,
  permissionsAboveOwnAccess,
  positionFormPermissions,
  resolveEffectivePermissions,
  rolePermissions,
  type Permission,
  type PositionPermissionRow,
} from "../src/lib/permissions";
import {
  canProposeForPosition,
  decideProposal,
  proposeFeatureAccess,
  type FeatureAccessDeps,
} from "../src/lib/feature-access-management";
import type { ProposalRecord } from "../src/lib/repositories";

function fullMap(granted: boolean): Record<Permission, boolean> {
  const map = {} as Record<Permission, boolean>;
  for (const permission of ALL_PERMISSIONS) map[permission] = granted;
  return map;
}

const ALL_GRANTED = fullMap(true);

test("the catalog holds 48 unique permissions across six modules", () => {
  expect(ALL_PERMISSIONS).toHaveLength(48);
  expect(new Set(ALL_PERMISSIONS).size).toBe(48);
});

test("Owner, C-Level, Director and HR hold every permission", () => {
  for (const role of ["OWNER", "C_LEVEL", "DIRECTOR", "HR"] as const) {
    expect(rolePermissions(role).size).toBe(48);
  }
});

test("the manager template is the old template's view set plus leave decide", () => {
  const manager = rolePermissions("MANAGER");
  expect(manager.size).toBe(16);
  expect(manager.has("employees.directory.view")).toBe(true);
  expect(manager.has("employees.directory.create")).toBe(false);
  expect(manager.has("attendance.self.view")).toBe(true);
  expect(manager.has("attendance.roster.view")).toBe(false);
  expect(manager.has("leave.requests.decide")).toBe(true);
  expect(manager.has("leave.requests.requestForOthers")).toBe(false);
  expect(manager.has("leave.types.manage")).toBe(false);
  expect(manager.has("payroll.runs.view")).toBe(true);
  expect(manager.has("payroll.salaries.view")).toBe(false);
  expect(manager.has("recruitment.applicants.downloadCv")).toBe(true);
  expect(manager.has("recruitment.postings.create")).toBe(false);
  expect(manager.has("settings.featureAccess.view")).toBe(true);
  expect(manager.has("settings.errorLog.view")).toBe(false);
  expect(manager.has("settings.profile.view")).toBe(false);
});

test("the employee template is the old template's view set, own records only", () => {
  const employee = rolePermissions("EMPLOYEE");
  expect(employee.size).toBe(9);
  expect(employee.has("employees.directory.view")).toBe(true);
  expect(employee.has("attendance.self.checkIn")).toBe(true);
  expect(employee.has("attendance.roster.view")).toBe(false);
  expect(employee.has("leave.requests.request")).toBe(true);
  expect(employee.has("leave.requests.decide")).toBe(false);
  expect(employee.has("payroll.payslips.view")).toBe(true);
  expect(employee.has("payroll.runs.view")).toBe(false);
  expect(employee.has("recruitment.postings.view")).toBe(false);
  expect(employee.has("settings.featureAccess.view")).toBe(false);
});

test("a position row wins for its permission, both directions", () => {
  // Grant: a manager's position gains payroll create.
  const granted = resolveEffectivePermissions("MANAGER", [
    { permission: "payroll.runs.create", granted: true },
  ]);
  expect(granted.has("payroll.runs.create")).toBe(true);
  expect(granted.has("payroll.runs.view")).toBe(true);
  // Deny: an HR holder loses leave decide through a row.
  const denied = resolveEffectivePermissions("HR", [
    { permission: "leave.requests.decide", granted: false },
    { permission: "leave.types.manage", granted: false },
  ]);
  expect(denied.has("leave.requests.decide")).toBe(false);
  expect(denied.has("leave.types.manage")).toBe(false);
  expect(denied.has("leave.requests.view")).toBe(true);
  // No rows means the role template alone.
  expect(resolveEffectivePermissions("MANAGER", [])).toEqual(
    rolePermissions("MANAGER"),
  );
});

test("the leave tiers are explicit permissions now", () => {
  // Managers decide but do not administer leave.
  const manager = rolePermissions("MANAGER");
  expect(manager.has("leave.requests.decide")).toBe(true);
  expect(manager.has("leave.requests.requestForOthers")).toBe(false);
  expect(manager.has("leave.requests.cancelOthers")).toBe(false);
  expect(manager.has("leave.types.view")).toBe(false);
  // A row granting the admin permissions gives both tiers.
  const withAdmin = resolveEffectivePermissions("MANAGER", [
    { permission: "leave.requests.requestForOthers", granted: true },
    { permission: "leave.requests.cancelOthers", granted: true },
    { permission: "leave.types.manage", granted: true },
  ]);
  expect(withAdmin.has("leave.requests.requestForOthers")).toBe(true);
  expect(withAdmin.has("leave.requests.cancelOthers")).toBe(true);
  expect(withAdmin.has("leave.types.manage")).toBe(true);
});

test("the form starts from stored rows, then the least-privileged holder template", () => {
  const rows: PositionPermissionRow[] = [
    { permission: "payroll.runs.view", granted: false },
  ];
  // All holders are managers: unset permissions follow the manager template.
  expect(
    positionFormPermissions(rows, ["MANAGER", "MANAGER"])[
      "payroll.runs.view"
    ],
  ).toBe(false);
  expect(
    positionFormPermissions(rows, ["MANAGER", "MANAGER"])[
      "leave.requests.decide"
    ],
  ).toBe(true);
  // One employee among managers: the employee template wins for unset permissions.
  expect(
    positionFormPermissions(rows, ["MANAGER", "EMPLOYEE"])[
      "recruitment.postings.view"
    ],
  ).toBe(false);
  expect(
    positionFormPermissions(rows, ["MANAGER", "EMPLOYEE"])[
      "leave.requests.decide"
    ],
  ).toBe(false);
  // No holders: the employee template.
  expect(positionFormPermissions([], [])["payroll.runs.view"]).toBe(false);
  expect(positionFormPermissions([], [])["payroll.payslips.view"]).toBe(true);
});

test("parsing a stored map drops unknown keys and falls back to the template", () => {
  const parsed = parsePermissionMap(
    {
      "payroll.runs.view": false,
      "leave.requests.decide": true,
      "bogus.permission": true,
      "employees.directory.view": "yes",
    },
    "MANAGER",
  );
  expect(parsed["payroll.runs.view"]).toBe(false);
  expect(parsed["leave.requests.decide"]).toBe(true);
  expect(parsed["employees.directory.view"]).toBe(true);
  expect("bogus.permission" in parsed).toBe(false);
  // A missing or malformed stored value is the template alone.
  expect(parsePermissionMap(null, "EMPLOYEE")).toEqual(
    Object.fromEntries(
      ALL_PERMISSIONS.map((p) => [p, rolePermissions("EMPLOYEE").has(p)]),
    ),
  );
});

test("approval needs a different, strictly higher role", () => {
  expect(canApproveProposal("HR", "u-hr", "DIRECTOR", "u-dir")).toBe(true);
  expect(canApproveProposal("HR", "u-hr", "OWNER", "u-owner")).toBe(true);
  expect(canApproveProposal("HR", "u-hr", "C_LEVEL", "u-c")).toBe(true);
  expect(canApproveProposal("DIRECTOR", "u-dir", "DIRECTOR", "u-dir2")).toBe(
    false,
  );
  expect(canApproveProposal("DIRECTOR", "u-dir", "HR", "u-hr")).toBe(false);
  expect(canApproveProposal("HR", "u-hr", "DIRECTOR", "u-hr")).toBe(false);
  expect(canApproveProposal("MANAGER", "u-mgr", "MANAGER", "u-mgr2")).toBe(
    false,
  );
});

test("who may propose for a position", () => {
  const managerHolders = [{ role: "MANAGER" as const }];
  const employeeHolders = [{ role: "EMPLOYEE" as const }];
  const mixedHolders = [{ role: "MANAGER" as const }, { role: null }];
  for (const role of ["OWNER", "C_LEVEL", "DIRECTOR", "HR"] as const) {
    expect(canProposeForPosition(role, managerHolders)).toBe(true);
  }
  expect(canProposeForPosition("MANAGER", employeeHolders)).toBe(true);
  expect(canProposeForPosition("MANAGER", [])).toBe(true);
  expect(canProposeForPosition("MANAGER", managerHolders)).toBe(false);
  expect(canProposeForPosition("MANAGER", mixedHolders)).toBe(false);
  expect(canProposeForPosition("EMPLOYEE", employeeHolders)).toBe(false);
});

test("nobody may propose a permission above their own", () => {
  // A manager holds payroll view, not payroll create.
  const managerMap = Object.fromEntries(
    ALL_PERMISSIONS.map((p) => [p, rolePermissions("MANAGER").has(p)]),
  ) as Record<Permission, boolean>;
  expect(
    permissionsAboveOwnAccess(
      { ...managerMap, "payroll.runs.create": true },
      rolePermissions("MANAGER"),
    ),
  ).toEqual(["payroll.runs.create"]);
  expect(
    permissionsAboveOwnAccess(managerMap, rolePermissions("MANAGER")),
  ).toEqual([]);
  // Denying a permission is always allowed, even one the
  // proposer does not hold.
  expect(
    permissionsAboveOwnAccess(
      { ...managerMap, "settings.profile.edit": false },
      rolePermissions("MANAGER"),
    ),
  ).toEqual([]);
  // HR holds everything, so nothing is above reach.
  expect(
    permissionsAboveOwnAccess(ALL_GRANTED, rolePermissions("HR")),
  ).toEqual([]);
});

function makeDeps(
  holders: { id: string; employeeCode: string; fullName: string; role: "MANAGER" | "EMPLOYEE" | null }[] = [
    { id: "e1", employeeCode: "EMP-001", fullName: "Andi", role: "MANAGER" },
  ],
) {
  const rows: PositionPermissionRow[] = [];
  const proposals: ProposalRecord[] = [];
  const audits: { action: string; entityId: string }[] = [];
  const deps: FeatureAccessDeps = {
    positions: {
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      findById: async (id, companyId) =>
        companyId === "c1" && id === "p1"
          ? { id: "p1", name: "Finance Manager", departmentId: null }
          : null,
      findByName: async () => null,
      create: async () => {
        throw new Error("must not create");
      },
      update: async () => {
        throw new Error("must not update");
      },
      delete: async () => {
        throw new Error("must not delete");
      },
    },
    employees: {
      listHoldersByPosition: async () => holders,
    },
    access: {
      listByPosition: async () => [...rows],
      upsertPermissions: async (_companyId, _positionId, permissions) => {
        rows.length = 0;
        for (const permission of ALL_PERMISSIONS) {
          rows.push({ permission, granted: permissions[permission] });
        }
      },
    },
    proposals: {
      create: async (input) => {
        const proposal: ProposalRecord = {
          id: `prop-${proposals.length + 1}`,
          positionId: input.positionId,
          positionName: "Finance Manager",
          proposerId: input.proposerId,
          proposerName: null,
          proposerEmail: "hr@contoh.id",
          proposerRole: input.proposerRole,
          permissions: input.permissions,
          status: "PENDING",
          decidedById: null,
          decidedAt: null,
          createdAt: new Date("2026-12-01"),
        };
        proposals.push(proposal);
        return proposal;
      },
      listPendingByCompany: async () => {
        const items = proposals.filter((p) => p.status === "PENDING");
        return { items, total: items.length, page: 1 };
      },
      findById: async (id, companyId) =>
        companyId === "c1"
          ? (proposals.find((p) => p.id === id) ?? null)
          : null,
      decide: async (id, _companyId, status, decidedById) => {
        const found = proposals.find((p) => p.id === id);
        if (!found) throw new Error("missing proposal");
        found.status = status;
        found.decidedById = decidedById;
        found.decidedAt = new Date("2026-12-02");
      },
    },
    audit: {
      write: async (entry) => {
        audits.push({ action: entry.action, entityId: entry.entityId });
      },
      purgeBeyondLimit: async () => 0,
    },
  };
  return { deps, rows, proposals, audits };
}

test("the Owner applies at once; everyone else files a proposal", async () => {
  const { deps, rows, proposals, audits } = makeDeps();
  const applied = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-owner",
      actorRole: "OWNER",
      actorPermissions: rolePermissions("OWNER"),
    },
    { positionId: "p1", permissions: ALL_GRANTED },
  );
  expect(applied).toEqual({ ok: true, mode: "applied" });
  expect(rows).toHaveLength(48);
  expect(proposals).toHaveLength(0);
  expect(audits.map((a) => a.action)).toEqual(["featureAccess.apply"]);

  const payrollViewOnly = {
    ...ALL_GRANTED,
    "payroll.runs.create": false,
    "payroll.runs.finalize": false,
    "payroll.salaries.view": false,
    "payroll.salaries.edit": false,
    "payroll.settings.view": false,
    "payroll.settings.edit": false,
  };
  const proposed = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-hr",
      actorRole: "HR",
      actorPermissions: rolePermissions("HR"),
    },
    { positionId: "p1", permissions: payrollViewOnly },
  );
  expect(proposed.ok).toBe(true);
  if (proposed.ok && proposed.mode === "proposed") {
    expect(proposals).toHaveLength(1);
    expect(proposals[0].permissions["payroll.runs.create"]).toBe(false);
    expect(proposals[0].permissions["payroll.runs.view"]).toBe(true);
  } else {
    throw new Error("expected a proposal");
  }
  expect(audits.map((a) => a.action)).toEqual([
    "featureAccess.apply",
    "featureAccess.propose",
  ]);
});

test("a proposal above the proposer's own permissions is refused", async () => {
  const { deps } = makeDeps([
    { id: "e1", employeeCode: "EMP-001", fullName: "Andi", role: "EMPLOYEE" },
  ]);
  const managerMap = Object.fromEntries(
    ALL_PERMISSIONS.map((p) => [p, rolePermissions("MANAGER").has(p)]),
  ) as Record<Permission, boolean>;
  const result = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-mgr",
      actorRole: "MANAGER",
      actorPermissions: rolePermissions("MANAGER"),
    },
    {
      positionId: "p1",
      permissions: { ...managerMap, "payroll.runs.create": true },
    },
  );
  expect(result).toEqual({ ok: false, error: "aboveOwnAccess" });
});

test("a manager cannot propose for a manager-held position", async () => {
  const { deps } = makeDeps();
  const managerMap = Object.fromEntries(
    ALL_PERMISSIONS.map((p) => [p, rolePermissions("MANAGER").has(p)]),
  ) as Record<Permission, boolean>;
  const result = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-mgr",
      actorRole: "MANAGER",
      actorPermissions: rolePermissions("MANAGER"),
    },
    { positionId: "p1", permissions: managerMap },
  );
  expect(result).toEqual({ ok: false, error: "notAllowed" });
});

test("approving applies the rows; rejecting changes nothing", async () => {
  const { deps, rows, proposals } = makeDeps();
  const proposed = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-hr",
      actorRole: "HR",
      actorPermissions: rolePermissions("HR"),
    },
    {
      positionId: "p1",
      permissions: { ...ALL_GRANTED, "payroll.runs.create": false },
    },
  );
  if (!proposed.ok || proposed.mode !== "proposed") {
    throw new Error("expected a proposal");
  }
  const proposalId = proposed.proposalId;

  // The proposer cannot approve their own proposal.
  expect(
    await decideProposal(
      deps,
      {
        companyId: "c1",
        actorId: "u-hr",
        actorRole: "HR",
        actorPermissions: rolePermissions("HR"),
      },
      { proposalId, decision: "approve" },
    ),
  ).toEqual({ ok: false, error: "notAllowed" });
  // A lower role cannot approve either.
  expect(
    await decideProposal(
      deps,
      {
        companyId: "c1",
        actorId: "u-mgr",
        actorRole: "MANAGER",
        actorPermissions: rolePermissions("MANAGER"),
      },
      { proposalId, decision: "approve" },
    ),
  ).toEqual({ ok: false, error: "notAllowed" });

  const approved = await decideProposal(
    deps,
    {
      companyId: "c1",
      actorId: "u-dir",
      actorRole: "DIRECTOR",
      actorPermissions: rolePermissions("DIRECTOR"),
    },
    { proposalId, decision: "approve" },
  );
  expect(approved).toEqual({ ok: true });
  expect(proposals[0].status).toBe("APPROVED");
  expect(
    rows.find((r) => r.permission === "payroll.runs.create")?.granted,
  ).toBe(false);
  // A decided proposal cannot be decided again.
  expect(
    await decideProposal(
      deps,
      {
        companyId: "c1",
        actorId: "u-owner",
        actorRole: "OWNER",
        actorPermissions: rolePermissions("OWNER"),
      },
      { proposalId, decision: "reject" },
    ),
  ).toEqual({ ok: false, error: "notPending" });
});

test("rejecting leaves the position rows untouched", async () => {
  const { deps, rows, proposals } = makeDeps();
  const proposed = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-hr",
      actorRole: "HR",
      actorPermissions: rolePermissions("HR"),
    },
    {
      positionId: "p1",
      permissions: { ...ALL_GRANTED, "payroll.runs.view": false },
    },
  );
  if (!proposed.ok || proposed.mode !== "proposed") {
    throw new Error("expected a proposal");
  }
  const rejected = await decideProposal(
    deps,
    {
      companyId: "c1",
      actorId: "u-dir",
      actorRole: "DIRECTOR",
      actorPermissions: rolePermissions("DIRECTOR"),
    },
    { proposalId: proposed.proposalId, decision: "reject" },
  );
  expect(rejected).toEqual({ ok: true });
  expect(proposals[0].status).toBe("REJECTED");
  expect(rows).toHaveLength(0);
});

test("docs/permissions.md lists every catalog permission", () => {
  const doc = readFileSync(
    join(__dirname, "..", "docs", "permissions.md"),
    "utf-8",
  );
  for (const permission of ALL_PERMISSIONS) {
    expect(doc).toContain(`\`${permission}\``);
  }
  expect(doc).toContain("48 permissions in total.");
});
