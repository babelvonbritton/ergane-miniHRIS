import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { formatDateTime } from "@/lib/attendance";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAuditLogRepository,
  PrismaCompanyMembershipRepository,
  PrismaCompanyRepository,
  PrismaErrorLogRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import pkg from "../../../../package.json";
import RoleBadge from "@/components/RoleBadge";
import type { Role } from "@/generated/client";
import SettingsNav from "./SettingsNav";
import ProfileForm from "./ProfileForm";

const inputClass =
  "rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95";

export default async function SettingsPage() {
  const { userId, companyId, permissions } = await requirePermission(
    "settings.profile.view",
  );
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("settings");
  const tLegal = await getTranslations("legal");
  const locale = await getLocale();
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const audit = new PrismaAuditLogRepository(client);
  const errors = new PrismaErrorLogRepository(client);
  const users = new PrismaUserRepository(client);
  const memberships = new PrismaCompanyMembershipRepository(client);
  const profile = await companies.findProfile(companyId);
  const timezone = profile?.timezone ?? "UTC";
  const { items: entries } = await audit.listByCompany(companyId, { limit: 5 });
  const canViewErrors = permissions.has("settings.errorLog.view");
  const { items: errorEntries } = canViewErrors
    ? await errors.listByCompany(companyId, { limit: 5 })
    : { items: [] };
  const actors = new Map<string, { email: string; role: Role | null }>();
  for (const entry of [...entries, ...errorEntries]) {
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
      <h1 className="text-2xl font-semibold">{t("profile")}</h1>
      <SettingsNav current="profile" />
      {profile && (
        <ProfileForm
          initialValues={{
            name: profile.name,
            timezone: profile.timezone ?? "",
            employeeCodePrefix: profile.employeeCodePrefix,
            mapsLink: "",
            officeLat:
              profile.officeLat === null ? "" : String(profile.officeLat),
            officeLng:
              profile.officeLng === null ? "" : String(profile.officeLng),
            officeRadiusM:
              profile.officeRadiusM === null
                ? ""
                : String(profile.officeRadiusM),
          }}
        />
      )}
      <p className="mt-6 text-sm text-muted">
        {t("appVersion")}: {pkg.version}
      </p>
      <section className="mt-6 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-lg font-medium">{t("legal")}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/privacy" className={inputClass}>
            {tLegal("privacy")}
          </Link>
          <Link href="/terms" className={inputClass}>
            {tLegal("terms")}
          </Link>
        </div>
      </section>
      <section className="mt-6 rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">{t("auditLatest")}</h2>
          <div className="flex flex-wrap gap-2">
            <a href="/api/settings/audit-log" className={inputClass}>
              {t("downloadAudit")}
            </a>
            <Link href="/app/settings/audit-log" className={inputClass}>
              {t("viewAll")}
            </Link>
          </div>
        </div>
        {entries.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("auditEmpty")}</p>
        ) : (
          <ul className="mt-3">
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
      </section>
      {canViewErrors && (
        <section className="mt-6 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-medium">{t("errorLatest")}</h2>
            <div className="flex flex-wrap gap-2">
              <a href="/api/settings/error-log" className={inputClass}>
                {t("downloadErrors")}
              </a>
              <Link href="/app/settings/error-log" className={inputClass}>
                {t("viewAll")}
              </Link>
            </div>
          </div>
          {errorEntries.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t("errorEmpty")}</p>
          ) : (
            <ul className="mt-3">
              {errorEntries.map((entry, index) => {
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
        </section>
      )}
    </div>
  );
}
