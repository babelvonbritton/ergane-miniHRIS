"use server";

import { revalidatePath } from "next/cache";
import type { FeatureLevel, FeatureModule } from "@/generated/client";
import { FEATURE_LEVELS, FEATURE_MODULES } from "@/lib/access";
import { requireCompany } from "@/lib/auth-helpers";
import { loadEffectiveAccess } from "@/lib/effective-access";
import {
  decideProposal,
  proposeFeatureAccess,
} from "@/lib/feature-access-management";
import { createPrismaClient } from "@/lib/prisma";
import type { DbClient } from "@/lib/repositories";
import {
  PrismaAuditLogRepository,
  PrismaEmployeeRepository,
  PrismaFeatureAccessProposalRepository,
  PrismaPositionFeatureAccessRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";

function stores() {
  const client = createPrismaClient();
  return {
    client,
    positions: new PrismaPositionRepository(client),
    employees: new PrismaEmployeeRepository(client),
    access: new PrismaPositionFeatureAccessRepository(client),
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
    access: new PrismaPositionFeatureAccessRepository(tx),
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

// Saving a position's levels: the Owner applies them at once,
// everyone else files a proposal for a higher-level user to
// approve. The cap is checked again here, so a tampered request
// cannot grant above the saver's own access.
export async function savePositionAccess(
  positionId: string,
  prevState: PositionAccessFormState,
  formData: FormData,
): Promise<PositionAccessFormState> {
  const { userId, role, companyId } = await requireCompany();
  enterTenantContext({ userId, companyId });
  if (role === "EMPLOYEE") {
    return { ok: false, mode: null, errors: { form: "notAllowed" } };
  }
  const levels = {} as Record<FeatureModule, FeatureLevel>;
  for (const mod of FEATURE_MODULES) {
    const value = text(formData, `level-${mod}`);
    if (!(FEATURE_LEVELS as readonly string[]).includes(value)) {
      return { ok: false, mode: null, errors: { form: "invalid" } };
    }
    levels[mod] = value as FeatureLevel;
  }
  const { access: actorAccess } = await loadEffectiveAccess(
    userId,
    role,
    companyId,
  );
  const { client } = stores();
  const result = await client.$transaction(async (tx) =>
    proposeFeatureAccess(
      txStores(tx),
      { companyId, actorId: userId, actorRole: role, actorAccess },
      { positionId, levels },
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
  if (role === "EMPLOYEE") return { ok: false, error: "notAllowed" };
  const { access: actorAccess } = await loadEffectiveAccess(
    userId,
    role,
    companyId,
  );
  const { client } = stores();
  const result = await client.$transaction(async (tx) =>
    decideProposal(
      txStores(tx),
      { companyId, actorId: userId, actorRole: role, actorAccess },
      { proposalId, decision },
    ),
  );
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/app/settings/feature-access");
  return { ok: true };
}
