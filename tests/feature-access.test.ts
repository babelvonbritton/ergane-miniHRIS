import { test, expect } from "vitest";
import {
  canAdministerLeave,
  canApproveProposal,
  positionFormLevels,
  resolveEffectiveAccess,
} from "../src/lib/feature-access";
import {
  canProposeForPosition,
  decideProposal,
  levelsAboveOwnAccess,
  proposeFeatureAccess,
  type FeatureAccessDeps,
} from "../src/lib/feature-access-management";
import type {
  FeatureLevel,
  FeatureModule,
} from "../src/generated/client";
import type {
  PositionAccessRow,
  ProposalRecord,
} from "../src/lib/repositories";

const ALL_MANAGE: Record<FeatureModule, FeatureLevel> = {
  EMPLOYEES: "MANAGE",
  ATTENDANCE: "MANAGE",
  LEAVE: "MANAGE",
  PAYROLL: "MANAGE",
  RECRUITMENT: "MANAGE",
  SETTINGS: "MANAGE",
};

const MANAGER_TEMPLATE: Record<FeatureModule, FeatureLevel> = {
  EMPLOYEES: "VIEW",
  ATTENDANCE: "VIEW",
  LEAVE: "MANAGE",
  PAYROLL: "VIEW",
  RECRUITMENT: "VIEW",
  SETTINGS: "NONE",
};

test("a position row wins for its module, the template covers the rest", () => {
  const access = resolveEffectiveAccess("MANAGER", [
    { module: "PAYROLL", level: "MANAGE" },
    { module: "RECRUITMENT", level: "NONE" },
  ]);
  expect(access.PAYROLL).toBe("MANAGE");
  expect(access.RECRUITMENT).toBe("NONE");
  expect(access.EMPLOYEES).toBe("VIEW");
  expect(access.SETTINGS).toBe("NONE");
});

test("no position rows means the role template alone", () => {
  expect(resolveEffectiveAccess("MANAGER", [])).toEqual(MANAGER_TEMPLATE);
  expect(resolveEffectiveAccess("EMPLOYEE", []).RECRUITMENT).toBe("NONE");
  expect(resolveEffectiveAccess("OWNER", []).SETTINGS).toBe("MANAGE");
});

// Leave has two tiers inside "manage": deciding requests is a
// manager's job, administering leave (recording for others,
// cancelling for others, managing leave types) is an HR job. The
// template gives managers the first tier only; a position row
// that sets LEAVE to MANAGE grants both tiers explicitly.
test("administering leave needs the HR tier or an explicit row", () => {
  // The template alone: managers decide but do not administer.
  expect(canAdministerLeave("MANAGER", "MANAGE", false)).toBe(false);
  expect(canAdministerLeave("HR", "MANAGE", false)).toBe(true);
  expect(canAdministerLeave("DIRECTOR", "MANAGE", false)).toBe(true);
  expect(canAdministerLeave("OWNER", "MANAGE", false)).toBe(true);
  // An explicit row grants both tiers, even to a manager or an
  // employee position.
  expect(canAdministerLeave("MANAGER", "MANAGE", true)).toBe(true);
  expect(canAdministerLeave("EMPLOYEE", "MANAGE", true)).toBe(true);
  // Below manage, nobody administers.
  expect(canAdministerLeave("HR", "VIEW", true)).toBe(false);
  expect(canAdministerLeave("HR", "NONE", false)).toBe(false);
});

test("the form starts from stored rows, then the least-privileged holder template", () => {
  const rows: PositionAccessRow[] = [{ module: "PAYROLL", level: "NONE" }];
  // All holders are managers: unset modules follow the manager template.
  expect(
    positionFormLevels(rows, ["MANAGER", "MANAGER"]).PAYROLL,
  ).toBe("NONE");
  expect(
    positionFormLevels(rows, ["MANAGER", "MANAGER"]).LEAVE,
  ).toBe("MANAGE");
  // One employee among managers: the employee template wins for unset modules.
  expect(
    positionFormLevels(rows, ["MANAGER", "EMPLOYEE"]).ATTENDANCE,
  ).toBe("VIEW");
  expect(
    positionFormLevels(rows, ["MANAGER", "EMPLOYEE"]).RECRUITMENT,
  ).toBe("NONE");
  // No holders: the employee template.
  expect(positionFormLevels([], []).PAYROLL).toBe("VIEW");
  expect(positionFormLevels([], []).RECRUITMENT).toBe("NONE");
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

test("nobody may propose above their own effective level", () => {
  // A manager with payroll view cannot propose payroll manage.
  expect(
    levelsAboveOwnAccess(
      { ...MANAGER_TEMPLATE, PAYROLL: "MANAGE" },
      MANAGER_TEMPLATE,
    ),
  ).toEqual(["PAYROLL"]);
  expect(levelsAboveOwnAccess(MANAGER_TEMPLATE, MANAGER_TEMPLATE)).toEqual(
    [],
  );
  // An HR Manager holds manage everywhere, so manage is within reach.
  expect(levelsAboveOwnAccess(ALL_MANAGE, ALL_MANAGE)).toEqual([]);
});

function makeDeps(
  holders: { id: string; employeeCode: string; fullName: string; role: "MANAGER" | "EMPLOYEE" | null }[] = [
    { id: "e1", employeeCode: "EMP-001", fullName: "Andi", role: "MANAGER" },
  ],
) {
  const rows: PositionAccessRow[] = [];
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
      upsertLevels: async (_companyId, _positionId, levels) => {
        rows.length = 0;
        for (const mod of Object.keys(levels) as FeatureModule[]) {
          rows.push({ module: mod, level: levels[mod] });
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
          levels: input.levels,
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
      actorAccess: ALL_MANAGE,
    },
    { positionId: "p1", levels: ALL_MANAGE },
  );
  expect(applied).toEqual({ ok: true, mode: "applied" });
  expect(rows).toHaveLength(6);
  expect(proposals).toHaveLength(0);
  expect(audits.map((a) => a.action)).toEqual(["featureAccess.apply"]);

  const proposed = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-hr",
      actorRole: "HR",
      actorAccess: ALL_MANAGE,
    },
    { positionId: "p1", levels: { ...ALL_MANAGE, PAYROLL: "VIEW" } },
  );
  expect(proposed.ok).toBe(true);
  if (proposed.ok && proposed.mode === "proposed") {
    expect(proposals).toHaveLength(1);
    expect(proposals[0].levels.PAYROLL).toBe("VIEW");
  } else {
    throw new Error("expected a proposal");
  }
  expect(audits.map((a) => a.action)).toEqual([
    "featureAccess.apply",
    "featureAccess.propose",
  ]);
});

test("a proposal above the proposer's own access is refused", async () => {
  const { deps } = makeDeps([
    { id: "e1", employeeCode: "EMP-001", fullName: "Andi", role: "EMPLOYEE" },
  ]);
  const result = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-mgr",
      actorRole: "MANAGER",
      actorAccess: MANAGER_TEMPLATE,
    },
    { positionId: "p1", levels: { ...MANAGER_TEMPLATE, PAYROLL: "MANAGE" } },
  );
  expect(result).toEqual({ ok: false, error: "aboveOwnAccess" });
});

test("a manager cannot propose for a manager-held position", async () => {
  const { deps } = makeDeps();
  const result = await proposeFeatureAccess(
    deps,
    {
      companyId: "c1",
      actorId: "u-mgr",
      actorRole: "MANAGER",
      actorAccess: MANAGER_TEMPLATE,
    },
    { positionId: "p1", levels: MANAGER_TEMPLATE },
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
      actorAccess: ALL_MANAGE,
    },
    { positionId: "p1", levels: { ...ALL_MANAGE, PAYROLL: "VIEW" } },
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
        actorAccess: ALL_MANAGE,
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
        actorAccess: MANAGER_TEMPLATE,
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
      actorAccess: ALL_MANAGE,
    },
    { proposalId, decision: "approve" },
  );
  expect(approved).toEqual({ ok: true });
  expect(proposals[0].status).toBe("APPROVED");
  expect(rows.find((r) => r.module === "PAYROLL")?.level).toBe("VIEW");
  // A decided proposal cannot be decided again.
  expect(
    await decideProposal(
      deps,
      {
        companyId: "c1",
        actorId: "u-owner",
        actorRole: "OWNER",
        actorAccess: ALL_MANAGE,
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
      actorAccess: ALL_MANAGE,
    },
    { positionId: "p1", levels: { ...ALL_MANAGE, PAYROLL: "NONE" } },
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
      actorAccess: ALL_MANAGE,
    },
    { proposalId: proposed.proposalId, decision: "reject" },
  );
  expect(rejected).toEqual({ ok: true });
  expect(proposals[0].status).toBe("REJECTED");
  expect(rows).toHaveLength(0);
});
