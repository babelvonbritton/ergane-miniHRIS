import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth-helpers";
import { PAGE_SIZE } from "@/lib/pagination";
import { formatIDR } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaApplicationStageRepository,
  PrismaJobPostingRepository,
} from "@/lib/prisma-repositories";
import { stageLabelKey } from "@/lib/stages";
import { enterTenantContext } from "@/lib/tenant-context";
import StageMoveSelect from "../StageMoveSelect";
import StatusPill from "../StatusPill";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  if (!permissions.has("recruitment.postings.view")) redirect("/app");
  const t = await getTranslations("recruitment");
  const tStages = await getTranslations("stages");
  const locale = await getLocale();
  const client = createPrismaClient();
  const postings = new PrismaJobPostingRepository(client);
  const stages = new PrismaApplicationStageRepository(client);
  const applicants = new PrismaApplicantRepository(client);
  const posting = await postings.findById(id, companyId);
  if (!posting) notFound();
  const stageRows = await stages.listByCompany(companyId);
  // Each stage group shows its first page of applicants; a
  // ?show_<stageId>=N param grows that stage's group on demand,
  // so a stage with hundreds of applicants never renders them
  // all at once.
  const shownFor = (stageId: string) => {
    const raw = query[`show_${stageId}`];
    const value = Number(Array.isArray(raw) ? raw[0] : raw);
    return Number.isFinite(value) && value > PAGE_SIZE
      ? Math.floor(value)
      : PAGE_SIZE;
  };
  const stageGroups = await Promise.all(
    stageRows.map(async (stage) => {
      const shown = shownFor(stage.id);
      const result = await applicants.listByPosting(id, companyId, {
        stageId: stage.id,
        page: 1,
        pageSize: shown,
      });
      return { stage, shown, ...result };
    }),
  );
  const totalApplicants = stageGroups.reduce(
    (sum, group) => sum + group.total,
    0,
  );
  const showHref = (stageId: string, count: number | null) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key === `show_${stageId}` || value === undefined) continue;
      next.set(key, Array.isArray(value) ? value[0] : value);
    }
    if (count !== null) next.set(`show_${stageId}`, String(count));
    const qs = next.toString();
    return qs ? `/app/recruitment/${id}?${qs}` : `/app/recruitment/${id}`;
  };
  const canEdit = permissions.has("recruitment.postings.edit");
  const canMove = permissions.has("recruitment.applicants.move");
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
          {canEdit && (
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
      {stageRows.length === 0 || totalApplicants === 0 ? (
        <p className="mt-4 text-muted">{t("noApplicants")}</p>
      ) : (
        <div className="mt-4 flex flex-col gap-6">
          {stageGroups.map(({ stage, items, total, shown }) => {
            if (total === 0) return null;
            return (
              <section key={stage.id}>
                <h3 className="text-sm font-semibold text-muted">
                  {(() => {
                    const key = stageLabelKey(stage.name);
                    return key ? tStages(key) : stage.name;
                  })()}{" "}
                  ({total})
                </h3>
                <ul className="mt-2 flex flex-col gap-3">
                  {items.map((applicant) => (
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
                        {canMove && (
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
                {total > shown ? (
                  <Link
                    href={showHref(stage.id, shown + PAGE_SIZE)}
                    className="mt-3 inline-block rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
                  >
                    {t("showMore")}
                  </Link>
                ) : shown > PAGE_SIZE ? (
                  <Link
                    href={showHref(stage.id, null)}
                    className="mt-3 inline-block rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
                  >
                    {t("showLess")}
                  </Link>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
