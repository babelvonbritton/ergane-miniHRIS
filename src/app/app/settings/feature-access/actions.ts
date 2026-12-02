"use server";

import { revalidatePath } from "next/cache";
import { requireCompany } from "@/lib/auth-helpers";
import { loadEffectiveAccess } from "@/lib/effective-access";
import {
  decideProposal,
  proposeFeatureAccess,
} from "@/lib/feature-access-management";
import {
  ALL_PERMISSIONS,
  type Permission,
} from "@/lib/permissions";
import { createPrismaClient } from "@/lib/prisma";
import type { DbClient } from "@/lib/repositories";
import {
  PrismaAuditLogRepository,
  PrismaEmployeeRepository,
  PrismaFeatureAccessProposalRepository,
  PrismaPositionPermissionRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";

function stores() {
  const client = createPrismaClient();
  return {
    client,
    positions: new PrismaPositionRepository(client),
    employees: new PrismaEmployeeRepository(client),
    access: new PrismaPositionPermissionRepository(client),
    proposals: new PrismaFeatureAccessProposalRepository(client),
    audit: new PrismaAuditLogRepository(client),
  };
}

// The same five stores backed by a transaction client, so the
// service's reads and writes all land in one transaction.
function txStores(tx: DbClient) {
  return {
    positions: new PrismaPositionRepository(tx),
    employees: new PrismaEmployeeRepository(tx),
    access: new PrismaPositionPermissionRepository(tx),
    proposals: new PrismaFeatureAccessProposalRepository(tx),
    audit: new PrismaAuditLogRepository(tx),
  };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export type PositionAccessFormState = {
  ok: boolean;
  mode: "applied" | "proposed" | null;
  errors: Partial<Record<"form", string>>;
};

// Saving a position's permissions: the Owner applies them at
// once, everyone else files a proposal for a higher-level user
// to approve. The cap is checked again here, so a tampered
// request cannot grant above the saver's own permissions.
export async function savePositionAccess(
  positionId: string,
  prevState: PositionAccessFormState,
  formData: FormData,
): Promise<PositionAccessFormState> {
  const { userId, role, companyId } = await requireCompany();
  enterTenantContext({ userId, companyId });
  const { permissions: actorPermissions } = await loadEffectiveAccess(
    userId,
    role,
    companyId,
  );
  if (!actorPermissions.has("settings.featureAccess.propose")) {
    return { ok: false, mode: null, errors: { form: "notAllowed" } };
  }
  const permissions = {} as Record<Permission, boolean>;
  for (const permission of ALL_PERMISSIONS) {
    const value = text(formData, `perm-${permission}`);
    if (value !== "true" && value !== "false") {
      return { ok: false, mode: null, errors: { form: "invalid" } };
    }
    permissions[permission] = value === "true";
  }
  const { client } = stores();
  const result = await client.$transaction(async (tx) =>
    proposeFeatureAccess(
      txStores(tx),
      {
        companyId,
        actorId: userId,
        actorRole: role,
        actorPermissions,
      },
      { positionId, permissions },
    ),
  );
  if (!result.ok) {
    return { ok: false, mode: null, errors: { form: result.error } };
  }
  revalidatePath("/app/settings/feature-access");
  return { ok: true, mode: result.mode, errors: {} };
}

export async function decideProposalAction(
  proposalId: string,
  decision: "approve" | "reject",
): Promise<{ ok: boolean; error?: string }> {
  const { userId, role, companyId } = await requireCompany();
  enterTenantContext({ userId, companyId });
  const { permissions: actorPermissions } = await loadEffectiveAccess(
    userId,
    role,
    companyId,
  );
  if (!actorPermissions.has("settings.featureAccess.view"))
    return { ok: false, error: "notAllowed" };
  const { client } = stores();
  const result = await client.$transaction(async (tx) =>
    decideProposal(
      txStores(tx),
      {
        companyId,
        actorId: userId,
        actorRole: role,
        actorPermissions,
      },
      { proposalId, decision },
    ),
  );
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/app/settings/feature-access");
  return { ok: true };
}
