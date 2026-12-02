import { getLocale, getTranslations } from "next-intl/server";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { formatDateTime } from "@/lib/attendance";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAuditLogRepository,
  PrismaCompanyMembershipRepository,
  PrismaCompanyRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import RoleBadge from "@/components/RoleBadge";
import type { Role } from "@/generated/client";
import SettingsNav from "../SettingsNav";

const inputClass =
  "rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95";

export default async function SettingsAuditLogPage() {
  const { userId, companyId } = await requireModuleAccess("SETTINGS", "MANAGE");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("settings");
  const locale = await getLocale();
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const audit = new PrismaAuditLogRepository(client);
  const users = new PrismaUserRepository(client);
  const memberships = new PrismaCompanyMembershipRepository(client);
  const profile = await companies.findProfile(companyId);
  const timezone = profile?.timezone ?? "UTC";
  const entries = await audit.listByCompany(companyId, 100);
  const actors = new Map<string, { email: string; role: Role | null }>();
  for (const entry of entries) {
    if (actors.has(entry.actorId)) continue;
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
      <h1 className="text-2xl font-semibold">{t("auditLog")}</h1>
      <SettingsNav current="audit" />
      <div className="mt-4">
        <a href="/api/settings/audit-log" className={inputClass}>
          {t("downloadAudit")}
        </a>
      </div>
      {entries.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{t("auditEmpty")}</p>
      ) : (
        <ul className="mt-6">
          {entries.map((entry, index) => {
            const actor = actors.get(entry.actorId);
            return (
              <li
                key={`${entry.entity}-${entry.entityId}-${entry.createdAt.getTime()}-${index}`}
                className="flex flex-wrap items-baseline gap-x-3 border-b border-border py-2 text-sm last:border-b-0"
              >
                <span className="text-muted">
                  {formatDateTime(
                    new Date(entry.createdAt),
                    locale,
                    timezone,
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {actor?.email}
                </span>
                {actor?.role ? <RoleBadge role={actor.role} /> : null}
                <span className="font-medium">{entry.action}</span>
                <span className="text-muted">{entry.entity}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
