import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDateTime } from "@/lib/attendance";
import { requireCompany } from "@/lib/auth-helpers";
import { loadEffectiveAccess } from "@/lib/effective-access";
import { canProposeForPosition } from "@/lib/feature-access-management";
import { canApproveProposal, positionFormPermissions } from "@/lib/permissions";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaFeatureAccessProposalRepository,
  PrismaPositionPermissionRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import SettingsNav from "../SettingsNav";
import PendingProposalRow from "./PendingProposalRow";
import PositionAccessForm from "./PositionAccessForm";

export default async function FeatureAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; proposalPage?: string }>;
}) {
  const { userId, role, companyId } = await requireCompany();
  enterTenantContext({ userId, companyId });
  if (role === "EMPLOYEE") redirect("/app");
  const params = await searchParams;
  const t = await getTranslations("featureAccess");
  const locale = await getLocale();
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const positions = new PrismaPositionRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const access = new PrismaPositionPermissionRepository(client);
  const proposals = new PrismaFeatureAccessProposalRepository(client);
  const page = parsePage(params.page);
  const proposalPage = parsePage(params.proposalPage);
  const [profile, positionPage, proposalPageResult] = await Promise.all([
    companies.findProfile(companyId),
    positions.listByCompany(companyId, { page, pageSize: PAGE_SIZE }),
    proposals.listPendingByCompany(companyId, {
      page: proposalPage,
      pageSize: PAGE_SIZE,
    }),
  ]);
  const positionRows = positionPage.items;
  const pending = proposalPageResult.items;
  const timezone = profile?.timezone ?? "UTC";
  const { permissions: actorPermissions } = await loadEffectiveAccess(
    userId,
    role,
    companyId,
  );
  const positionViews = await Promise.all(
    positionRows.map(async (position) => {
      const [holders, rows] = await Promise.all([
        employees.listHoldersByPosition(position.id, companyId),
        access.listByPosition(position.id, companyId),
      ]);
      return {
        position,
        holders,
        rows,
        permissions: positionFormPermissions(
          rows,
          holders.map((holder) => holder.role),
        ),
        storedPermissions: rows.map((row) => row.permission),
        editable: canProposeForPosition(
          role,
          holders.map((holder) => ({ role: holder.role })),
        ),
      };
    }),
  );
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <SettingsNav current="featureAccess" />
      <section className="mt-6">
        <h2 className="text-lg font-medium">{t("pending")}</h2>
        {pending.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("noPending")}</p>
        ) : (
          <ul className="mt-3">
            {pending.map((proposal) => (
              <PendingProposalRow
                key={proposal.id}
                id={proposal.id}
                positionName={proposal.positionName}
                proposerName={proposal.proposerName}
                proposerEmail={proposal.proposerEmail}
                proposerRole={proposal.proposerRole}
                permissions={proposal.permissions}
                createdAt={formatDateTime(
                  proposal.createdAt,
                  locale,
                  timezone,
                )}
                canDecide={canApproveProposal(
                  proposal.proposerRole,
                  proposal.proposerId,
                  role,
                  userId,
                )}
              />
            ))}
          </ul>
        )}
        <Pagination
          page={proposalPageResult.page}
          total={proposalPageResult.total}
          basePath="/app/settings/feature-access"
          params={{ page: params.page }}
          paramName="proposalPage"
        />
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-medium">{t("positions")}</h2>
        {positionViews.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("noPositions")}</p>
        ) : (
          positionViews.map((view) => (
            <PositionAccessForm
              key={view.position.id}
              positionId={view.position.id}
              positionName={view.position.name}
              holders={view.holders}
              initialPermissions={view.permissions}
              storedPermissions={view.storedPermissions}
              actorPermissions={actorPermissions}
              editable={view.editable}
            />
          ))
        )}
        <Pagination
          page={positionPage.page}
          total={positionPage.total}
          basePath="/app/settings/feature-access"
          params={{ proposalPage: params.proposalPage }}
        />
      </section>
    </div>
  );
}
