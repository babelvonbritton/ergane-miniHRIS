import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { PostingStatus } from "@/generated/client";
import { requireAccess } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaJobPostingRepository } from "@/lib/prisma-repositories";
import { POSTING_STATUSES } from "@/lib/recruitment-validation";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import Select from "@/components/Select";
import StatusPill from "./StatusPill";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  if (!permissions.has("recruitment.postings.view")) redirect("/app");
  const params = await searchParams;
  const t = await getTranslations("recruitment");
  const client = createPrismaClient();
  const postings = new PrismaJobPostingRepository(client);
  const canCreate = permissions.has("recruitment.postings.create");
  const status = POSTING_STATUSES.includes(params.status as PostingStatus)
    ? (params.status as PostingStatus)
    : undefined;
  const page = parsePage(params.page);
  const postingPage = await postings.listByCompany(companyId, {
    status,
    page,
    pageSize: PAGE_SIZE,
  });
  const rows = postingPage.items;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        {canCreate && (
          <Link
            href="/app/recruitment/new"
            className="rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
          >
            {t("newPosting")}
          </Link>
        )}
      </div>

      <form
        method="get"
        className="mt-6 flex max-w-xl flex-wrap items-end gap-3"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="status" className="sr-only">
            {t("status")}
          </label>
          <Select id="status" name="status" defaultValue={params.status ?? ""}>
            <option value="">{t("allStatuses")}</option>
            {POSTING_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(
                  `status${value === "DRAFT" ? "Draft" : value === "PUBLISHED" ? "Published" : "Closed"}`,
                )}
              </option>
            ))}
          </Select>
        </div>
        <button
          type="submit"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("filter")}
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="mt-8 text-muted">{t("noPostings")}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {rows.map((posting) => (
            <li
              key={posting.id}
              className="rounded-xl border border-border bg-surface"
            >
              <Link
                href={`/app/recruitment/${posting.id}`}
                className="block rounded-xl p-5 hover:bg-border/25 motion-safe:transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{posting.title}</h2>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted">
                      {posting.description}
                    </p>
                    <p className="mt-2 text-sm text-muted">
                      {t("applicants", { count: posting.applicantCount })}
                    </p>
                  </div>
                  <StatusPill
                    status={posting.status}
                    label={t(
                      `status${posting.status === "DRAFT" ? "Draft" : posting.status === "PUBLISHED" ? "Published" : "Closed"}`,
                    )}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={postingPage.page}
        total={postingPage.total}
        basePath="/app/recruitment"
        params={{ status: params.status }}
      />
    </div>
  );
}
