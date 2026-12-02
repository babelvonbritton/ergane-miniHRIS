// Feature access: proposing per-position permissions, and the
// approval workflow that lets them take effect. Every function
// verifies the company boundary and the proposer's rights before
// writing, and writes its own audit row, so the server actions
// stay thin.
import type { Role } from "@/generated/client";
import {
  canApproveProposal,
  permissionsAboveOwnAccess,
  type Permission,
} from "./permissions";
import { logError } from "./error-log";
import { ProposalNotPendingError } from "./repositories";
import type {
  AuditLogWriter,
  EmployeeStore,
  FeatureAccessProposalStore,
  PositionPermissionStore,
  PositionStore,
} from "./repositories";

export type FeatureAccessDeps = {
  positions: PositionStore;
  employees: Pick<EmployeeStore, "listHoldersByPosition">;
  access: PositionPermissionStore;
  proposals: FeatureAccessProposalStore;
  audit: AuditLogWriter;
};

export type FeatureAccessContext = {
  companyId: string;
  actorId: string;
  actorRole: Role;
  actorPermissions: ReadonlySet<Permission>;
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

export type ProposeFeatureAccessError =
  | "notFound"
  | "notAllowed"
  | "aboveOwnAccess";

export type ProposeFeatureAccessResult =
  | { ok: true; mode: "applied" }
  | { ok: true; mode: "proposed"; proposalId: string }
  | { ok: false; error: ProposeFeatureAccessError };

// Saving a position's permissions: the Owner applies them at
// once, everyone else files a proposal that sits pending until
// a higher-level user approves it.
export async function proposeFeatureAccess(
  deps: FeatureAccessDeps,
  context: FeatureAccessContext,
  input: {
    positionId: string;
    permissions: Record<Permission, boolean>;
  },
): Promise<ProposeFeatureAccessResult> {
  const { companyId, actorId, actorRole, actorPermissions } = context;
  const position = await deps.positions.findById(input.positionId, companyId);
  if (!position) return { ok: false, error: "notFound" };
  const holders = await deps.employees.listHoldersByPosition(
    input.positionId,
    companyId,
  );
  if (!canProposeForPosition(actorRole, holders)) {
    return { ok: false, error: "notAllowed" };
  }
  if (permissionsAboveOwnAccess(input.permissions, actorPermissions).length > 0) {
    return { ok: false, error: "aboveOwnAccess" };
  }
  if (actorRole === "OWNER") {
    await deps.access.upsertPermissions(
      companyId,
      input.positionId,
      input.permissions,
    );
    await deps.audit.write({
      actorId,
      companyId,
      action: "featureAccess.apply",
      entity: "PositionPermission",
      entityId: input.positionId,
      after: { position: position.name, permissions: input.permissions },
    });
    return { ok: true, mode: "applied" };
  }
  const proposal = await deps.proposals.create({
    companyId,
    positionId: input.positionId,
    proposerId: actorId,
    proposerRole: actorRole,
    permissions: input.permissions,
  });
  await deps.audit.write({
    actorId,
    companyId,
    action: "featureAccess.propose",
    entity: "FeatureAccessProposal",
    entityId: proposal.id,
    after: { position: position.name, permissions: input.permissions },
  });
  return { ok: true, mode: "proposed", proposalId: proposal.id };
}

export type DecideProposalError = "notFound" | "notPending" | "notAllowed";

export type DecideProposalResult =
  | { ok: true }
  | { ok: false; error: DecideProposalError };

// Deciding a pending proposal: the approver must be a different
// user whose role is strictly higher than the proposer's.
// Approving applies the proposed permissions at once; rejecting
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
    // permission is applied. The caller runs the whole decision
    // in one transaction, so a failure later rolls the mark back.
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
      await logError(null, { context: "featureAccess.approve", error });
      throw error;
    }
    await deps.access.upsertPermissions(
      companyId,
      proposal.positionId,
      proposal.permissions,
    );
    await deps.audit.write({
      actorId,
      companyId,
      action: "featureAccess.approve",
      entity: "FeatureAccessProposal",
      entityId: proposal.id,
      after: {
        position: proposal.positionName,
        permissions: proposal.permissions,
      },
    });
    await deps.audit.write({
      actorId,
      companyId,
      action: "featureAccess.apply",
      entity: "PositionPermission",
      entityId: proposal.positionId,
      after: {
        position: proposal.positionName,
        permissions: proposal.permissions,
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
    await logError(null, { context: "featureAccess.reject", error });
    throw error;
  }
  await deps.audit.write({
    actorId,
    companyId,
    action: "featureAccess.reject",
    entity: "FeatureAccessProposal",
    entityId: proposal.id,
    after: { position: proposal.positionName, permissions: proposal.permissions },
  });
  return { ok: true };
}
