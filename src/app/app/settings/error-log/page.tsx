import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission } from "@/lib/auth-helpers";
import { formatDateTime } from "@/lib/attendance";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyMembershipRepository,
  PrismaCompanyRepository,
  PrismaErrorLogRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import RoleBadge from "@/components/RoleBadge";
import type { Role } from "@/generated/client";
import SettingsNav from "../SettingsNav";

const inputClass =
  "rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95";

export default async function SettingsErrorLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { userId, companyId } = await requirePermission(
    "settings.errorLog.view",
  );
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const t = await getTranslations("settings");
  const locale = await getLocale();
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const errors = new PrismaErrorLogRepository(client);
  const users = new PrismaUserRepository(client);
  const memberships = new PrismaCompanyMembershipRepository(client);
  const profile = await companies.findProfile(companyId);
  const timezone = profile?.timezone ?? "UTC";
  const page = parsePage(params.page);
  const entryPage = await errors.listByCompany(companyId, {
    page,
    pageSize: PAGE_SIZE,
  });
  const entries = entryPage.items;
  const actors = new Map<string, { email: string; role: Role | null }>();
  for (const entry of entries) {
    if (!entry.actorId || actors.has(entry.actorId)) continue;
    const actor = await users.findById(entry.actorId);
    const membership = await memberships.findByUserAndCompany(
      entry.actorId,
      companyId,
    );
    actors.set(entry.actorId, {
      email: actor?.email ?? entry.actorId,
      role: membership?.role ?? null,
    });
  }
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("errorLog")}</h1>
      <SettingsNav current="errorLog" />
      <div className="mt-4">
        <a href="/api/settings/error-log" className={inputClass}>
          {t("downloadErrors")}
        </a>
      </div>
      {entries.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{t("errorEmpty")}</p>
      ) : (
        <ul className="mt-6">
          {entries.map((entry, index) => {
            const actor = entry.actorId
              ? actors.get(entry.actorId)
              : undefined;
            return (
              <li
                key={`${entry.code}-${entry.createdAt.getTime()}-${index}`}
                className="flex flex-wrap items-baseline gap-x-3 border-b border-border py-2 text-sm last:border-b-0"
              >
                <span className="text-muted">
                  {formatDateTime(
                    new Date(entry.createdAt),
                    locale,
                    timezone,
                  )}
                </span>
                <span className="font-medium">{entry.code}</span>
                {actor && (
                  <span className="min-w-0 flex-1 truncate">
                    {actor.email}
                  </span>
                )}
                {actor?.role ? <RoleBadge role={actor.role} /> : null}
                <span className="min-w-0 flex-1 truncate">
                  {entry.message}
                </span>
                <span className="text-muted">{entry.context}</span>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination
        page={entryPage.page}
        total={entryPage.total}
        basePath="/app/settings/error-log"
        params={{}}
      />
    </div>
  );
}
