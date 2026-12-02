import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaAuditLogRepository,
  PrismaCompanyRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { HIRED_STAGE_NAME } from "@/lib/recruitment";
import { stageLabelKey } from "@/lib/stages";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";

type HistoryDetail = {
  labelKey: string;
  detail?: string;
  employeeCode?: string;
  note?: string;
};

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function historyDetail(
  action: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  stageLabel: (name: string) => string,
): HistoryDetail {
  if (action === "applicant.moveStage") {
    return {
      labelKey: "historyMoveStage",
      detail: `${stageLabel(String(before?.stage ?? ""))} → ${stageLabel(String(after?.stage ?? ""))}`,
    };
  }
  if (action === "applicant.hire") {
    return {
      labelKey: "historyHire",
      detail: stageLabel(String(after?.stage ?? "")),
      employeeCode: String(after?.employeeCode ?? ""),
    };
  }
  return {
    labelKey: "historyNotes",
    note:
      typeof after?.notes === "string" && after.notes ? after.notes : undefined,
  };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  if (!permissions.has("recruitment.applicants.view")) redirect("/app");
  const t = await getTranslations("recruitment");
  const tStages = await getTranslations("stages");
  const stageLabel = (name: string) => {
    const key = stageLabelKey(name);
    return key ? tStages(key) : name;
  };
  const locale = await getLocale();
  const client = createPrismaClient();
  const applicants = new PrismaApplicantRepository(client);
  const audit = new PrismaAuditLogRepository(client);
  const users = new PrismaUserRepository(client);
  const applicant = await applicants.findById(id, companyId);
  if (!applicant) notFound();
  const timezone =
    (await new PrismaCompanyRepository(client).findTimezone(companyId)) ??
    "UTC";
  const canHire = permissions.has("recruitment.applicants.hire");
  const canDownloadCv = permissions.has("recruitment.applicants.downloadCv");
  const isHired = applicant.stageName === HIRED_STAGE_NAME;
  const page = parsePage((await searchParams).page);
  const historyPage = await audit.listByEntity(
    "Applicant",
    applicant.id,
    companyId,
    { page, pageSize: PAGE_SIZE },
  );
  const history = historyPage.items;
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  });
  const actorNames = new Map<string, string>();
  for (const entry of history) {
    if (!actorNames.has(entry.actorId)) {
      const user = await users.findById(entry.actorId);
      actorNames.set(
        entry.actorId,
        user?.name ?? user?.email ?? entry.actorId,
      );
    }
  }
  return (
    <div>
      <Link
        href={`/app/recruitment/${applicant.jobPostingId}`}
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {applicant.jobPostingTitle}
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{applicant.fullName}</h1>
          <p className="mt-1 text-muted">{applicant.email}</p>
          <p className="mt-2 text-sm">
            {t("stage")}:{" "}
            <span className="font-medium">{stageLabel(applicant.stageName)}</span>
          </p>
        </div>
        {canHire && !isHired && (
          <Link
            href={`/app/recruitment/applicants/${applicant.id}/hire`}
            className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
          >
            {t("hire")}
          </Link>
        )}
        {isHired && (
          <span className="rounded-full border border-border px-4 py-2 text-sm font-medium">
            {t("hired")}
          </span>
        )}
      </div>

      {applicant.cvKey && canDownloadCv && (
        <div className="mt-8 max-w-xl">
          <h2 className="text-sm font-medium">{t("cv")}</h2>
          <p className="mt-2">
            <a
              href={`/api/recruitment/applicants/${applicant.id}/cv`}
              className="text-sm font-medium text-ergane-navy underline hover:text-ergane-navy/80 motion-safe:transition-colors"
            >
              {t("downloadCv", {
                size:
                  applicant.cvSize !== null
                    ? formatFileSize(applicant.cvSize)
                    : "—",
              })}
            </a>
          </p>
        </div>
      )}

      {/* Notes are the applicant's own words from their
      application: shown read-only, never edited, by anyone. */}
      {applicant.notes && (
        <div className="mt-8 max-w-xl">
          <h2 className="text-sm font-medium">{t("notes")}</h2>
          <p className="mt-2 whitespace-pre-line">{applicant.notes}</p>
        </div>
      )}

      <h2 className="mt-8 text-lg font-semibold">{t("history")}</h2>
      {history.length === 0 ? (
        <p className="mt-4 text-muted">{t("noHistory")}</p>
      ) : (
        <ul className="mt-4 flex max-w-xl flex-col gap-3">
          {history.map((entry, index) => {
            const before =
              entry.before && typeof entry.before === "object"
                ? (entry.before as Record<string, unknown>)
                : null;
            const after =
              entry.after && typeof entry.after === "object"
                ? (entry.after as Record<string, unknown>)
                : null;
            const detail = historyDetail(entry.action, before, after, stageLabel);
            return (
              <li
                key={`${entry.createdAt.toISOString()}-${index}`}
                className="rounded-xl border border-border bg-surface p-4"
              >
                <p className="text-sm font-medium">
                  {t(detail.labelKey)}
                </p>
                {detail.detail && (
                  <p className="mt-1 text-sm text-muted">{detail.detail}</p>
                )}
                {detail.note && (
                  <p className="mt-1 whitespace-pre-line text-sm text-muted">
                    {detail.note}
                  </p>
                )}
                {detail.employeeCode && (
                  <p className="mt-1 text-sm text-muted">
                    {t("hiredAs", { code: detail.employeeCode })}
                  </p>
                )}
                <p className="mt-2 text-xs text-muted">
                  {actorNames.get(entry.actorId)} ·{" "}
                  {dateFormat.format(entry.createdAt)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination
        page={historyPage.page}
        total={historyPage.total}
        basePath={`/app/recruitment/applicants/${applicant.id}`}
        params={{}}
      />
    </div>
  );
}
