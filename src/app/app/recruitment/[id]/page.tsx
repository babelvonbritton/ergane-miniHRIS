import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth-helpers";
import { formatIDR } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaApplicationStageRepository,
  PrismaJobPostingRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import StageMoveSelect from "../StageMoveSelect";
import StatusPill from "../StatusPill";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, companyId, access } = await requireAccess();
  enterTenantContext({ userId, companyId });
  if (access.RECRUITMENT === "NONE") redirect("/app");
  const t = await getTranslations("recruitment");
  const locale = await getLocale();
  const client = createPrismaClient();
  const postings = new PrismaJobPostingRepository(client);
  const stages = new PrismaApplicationStageRepository(client);
  const applicants = new PrismaApplicantRepository(client);
  const posting = await postings.findById(id, companyId);
  if (!posting) notFound();
  const [stageRows, applicantRows] = await Promise.all([
    stages.listByCompany(companyId),
    applicants.listByPosting(id, companyId),
  ]);
  const canManage = access.RECRUITMENT === "MANAGE";
  return (
    <div>
      <Link
        href="/app/recruitment"
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {t("back")}
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{posting.title}</h1>
          <p className="mt-2 max-w-2xl whitespace-pre-line">{posting.description}</p>
          {(posting.salaryMin !== null || posting.salaryMax !== null) && (
            <p className="mt-3 font-medium">
              {posting.salaryMin !== null && posting.salaryMax !== null
                ? t("salaryRange", {
                    min: formatIDR(posting.salaryMin, locale),
                    max: formatIDR(posting.salaryMax, locale),
                  })
                : posting.salaryMin !== null
                  ? t("salaryFrom", {
                      amount: formatIDR(posting.salaryMin, locale),
                    })
                  : t("salaryUpTo", {
                      amount: formatIDR(posting.salaryMax ?? 0, locale),
                    })}
            </p>
          )}
          {posting.closesAt && (
            <p className="mt-3 text-sm text-muted">
              {t("closesAt", {
                date: new Intl.DateTimeFormat(locale, {
                  dateStyle: "medium",
                  timeZone: "UTC",
                }).format(posting.closesAt),
              })}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <StatusPill
            status={posting.status}
            label={t(
              `status${posting.status === "DRAFT" ? "Draft" : posting.status === "PUBLISHED" ? "Published" : "Closed"}`,
            )}
          />
          {canManage && (
            <Link
              href={`/app/recruitment/${posting.id}/edit`}
              className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              {t("edit")}
            </Link>
          )}
        </div>
      </div>

      {posting.responsibilities && (
        <section className="mt-8 max-w-2xl">
          <h2 className="text-lg font-semibold">
            {t("responsibilities")}
          </h2>
          <p className="mt-2 whitespace-pre-line">
            {posting.responsibilities}
          </p>
        </section>
      )}
      {posting.requirements && (
        <section className="mt-8 max-w-2xl">
          <h2 className="text-lg font-semibold">{t("requirements")}</h2>
          <p className="mt-2 whitespace-pre-line">{posting.requirements}</p>
        </section>
      )}

      <h2 className="mt-8 text-lg font-semibold">
        {t("applicants", { count: posting.applicantCount })}
      </h2>
      {stageRows.length === 0 || applicantRows.length === 0 ? (
        <p className="mt-4 text-muted">{t("noApplicants")}</p>
      ) : (
        <div className="mt-4 flex flex-col gap-6">
          {stageRows.map((stage) => {
            const inStage = applicantRows.filter(
              (applicant) => applicant.stageId === stage.id,
            );
            if (inStage.length === 0) return null;
            return (
              <section key={stage.id}>
                <h3 className="text-sm font-semibold text-muted">
                  {stage.name} ({inStage.length})
                </h3>
                <ul className="mt-2 flex flex-col gap-3">
                  {inStage.map((applicant) => (
                    <li
                      key={applicant.id}
                      className="rounded-xl border border-border bg-surface p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Link
                            href={`/app/recruitment/applicants/${applicant.id}`}
                            className="font-medium hover:underline"
                          >
                            {applicant.fullName}
                          </Link>
                          <p className="text-sm text-muted">
                            {applicant.email}
                          </p>
                        </div>
                        {canManage && (
                          <div className="w-48">
                            <StageMoveSelect
                              applicantId={applicant.id}
                              stages={stageRows}
                              currentStageId={applicant.stageId}
                            />
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
