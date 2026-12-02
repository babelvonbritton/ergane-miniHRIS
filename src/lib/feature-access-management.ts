// Feature access: proposing per-position module levels, and the
// approval workflow that lets them take effect. Every function
// verifies the company boundary and the proposer's rights before
// writing, and writes its own audit row, so the server actions
// stay thin.
import type { FeatureLevel, FeatureModule, Role } from "@/generated/client";
import { FEATURE_MODULES, levelRank } from "./access";
import {
  canApproveProposal,
  type ModuleAccessMap,
} from "./feature-access";
import { ProposalNotPendingError } from "./repositories";
import type {
  AuditLogWriter,
  EmployeeStore,
  FeatureAccessProposalStore,
  PositionFeatureAccessStore,
  PositionStore,
} from "./repositories";

export type FeatureAccessDeps = {
  positions: PositionStore;
  employees: Pick<EmployeeStore, "listHoldersByPosition">;
  access: PositionFeatureAccessStore;
  proposals: FeatureAccessProposalStore;
  audit: AuditLogWriter;
};

export type FeatureAccessContext = {
  companyId: string;
  actorId: string;
  actorRole: Role;
  actorAccess: ModuleAccessMap;
};

// Who may propose for a position: the Owner, C-Level, Director
// and HR may propose for any position. A Manager may propose only
// for positions held solely by employees (or with no holders at
// all); an Employee may propose for nothing.
export function canProposeForPosition(
  actorRole: Role,
  holders: { role: Role | null }[],
): boolean {
  if (
    actorRole === "OWNER" ||
    actorRole === "C_LEVEL" ||
    actorRole === "DIRECTOR" ||
    actorRole === "HR"
  ) {
    return true;
  }
  if (actorRole !== "MANAGER") return false;
  return holders.every((holder) => holder.role === null || holder.role === "EMPLOYEE");
}

// The modules where the proposed map sits above the proposer's
// own effective level. Nobody may grant a level above their own.
export function levelsAboveOwnAccess(
  levels: Record<FeatureModule, FeatureLevel>,
  actorAccess: ModuleAccessMap,
): FeatureModule[] {
  return FEATURE_MODULES.filter(
    (module) => levelRank(levels[module]) > levelRank(actorAccess[module]),
  );
}

export type ProposeFeatureAccessError =
  | "notFound"
  | "notAllowed"
  | "aboveOwnAccess";

export type ProposeFeatureAccessResult =
  | { ok: true; mode: "applied" }
  | { ok: true; mode: "proposed"; proposalId: string }
  | { ok: false; error: ProposeFeatureAccessError };

// Saving a position's levels: the Owner applies them at once,
// everyone else files a proposal that sits pending until a
// higher-level user approves it.
export async function proposeFeatureAccess(
  deps: FeatureAccessDeps,
  context: FeatureAccessContext,
  input: {
    positionId: string;
    levels: Record<FeatureModule, FeatureLevel>;
  },
): Promise<ProposeFeatureAccessResult> {
  const { companyId, actorId, actorRole, actorAccess } = context;
  const position = await deps.positions.findById(input.positionId, companyId);
  if (!position) return { ok: false, error: "notFound" };
  const holders = await deps.employees.listHoldersByPosition(
    input.positionId,
    companyId,
  );
  if (!canProposeForPosition(actorRole, holders)) {
    return { ok: false, error: "notAllowed" };
  }
  if (levelsAboveOwnAccess(input.levels, actorAccess).length > 0) {
    return { ok: false, error: "aboveOwnAccess" };
  }
  if (actorRole === "OWNER") {
    await deps.access.upsertLevels(companyId, input.positionId, input.levels);
    await deps.audit.write({
      actorId,
      companyId,
      action: "featureAccess.apply",
      entity: "PositionFeatureAccess",
      entityId: input.positionId,
      after: { position: position.name, levels: input.levels },
    });
    return { ok: true, mode: "applied" };
  }
  const proposal = await deps.proposals.create({
    companyId,
    positionId: input.positionId,
    proposerId: actorId,
    proposerRole: actorRole,
    levels: input.levels,
  });
  await deps.audit.write({
    actorId,
    companyId,
    action: "featureAccess.propose",
    entity: "FeatureAccessProposal",
    entityId: proposal.id,
    after: { position: position.name, levels: input.levels },
  });
  return { ok: true, mode: "proposed", proposalId: proposal.id };
}

export type DecideProposalError = "notFound" | "notPending" | "notAllowed";

export type DecideProposalResult =
  | { ok: true }
  | { ok: false; error: DecideProposalError };

// Deciding a pending proposal: the approver must be a different
// user whose role is strictly higher than the proposer's.
// Approving applies the proposed levels at once; rejecting
// changes nothing.
export async function decideProposal(
  deps: FeatureAccessDeps,
  context: FeatureAccessContext,
  input: { proposalId: string; decision: "approve" | "reject" },
): Promise<DecideProposalResult> {
  const { companyId, actorId, actorRole } = context;
  const proposal = await deps.proposals.findById(input.proposalId, companyId);
  if (!proposal) return { ok: false, error: "notFound" };
  if (proposal.status !== "PENDING") {
    return { ok: false, error: "notPending" };
  }
  if (
    !canApproveProposal(
      proposal.proposerRole,
      proposal.proposerId,
      actorRole,
      actorId,
    )
  ) {
    return { ok: false, error: "notAllowed" };
  }
  if (input.decision === "approve") {
    // The mark goes first: it is guarded on the PENDING status,
    // so a concurrent approver is refused here, before any
    // level is applied. The caller runs the whole decision in
    // one transaction, so a failure later rolls the mark back.
    try {
      await deps.proposals.decide(
        proposal.id,
        companyId,
        "APPROVED",
        actorId,
      );
    } catch (error) {
      if (error instanceof ProposalNotPendingError) {
        return { ok: false, error: "notPending" };
      }
      throw error;
    }
    await deps.access.upsertLevels(
      companyId,
      proposal.positionId,
      proposal.levels,
    );
    await deps.audit.write({
      actorId,
      companyId,
      action: "featureAccess.approve",
      entity: "FeatureAccessProposal",
      entityId: proposal.id,
      after: {
        position: proposal.positionName,
        levels: proposal.levels,
      },
    });
    await deps.audit.write({
      actorId,
      companyId,
      action: "featureAccess.apply",
      entity: "PositionFeatureAccess",
      entityId: proposal.positionId,
      after: {
        position: proposal.positionName,
        levels: proposal.levels,
      },
    });
    return { ok: true };
  }
  try {
    await deps.proposals.decide(proposal.id, companyId, "REJECTED", actorId);
  } catch (error) {
    if (error instanceof ProposalNotPendingError) {
      return { ok: false, error: "notPending" };
    }
    throw error;
  }
  await deps.audit.write({
    actorId,
    companyId,
    action: "featureAccess.reject",
    entity: "FeatureAccessProposal",
    entityId: proposal.id,
    after: { position: proposal.positionName, levels: proposal.levels },
  });
  return { ok: true };
}
