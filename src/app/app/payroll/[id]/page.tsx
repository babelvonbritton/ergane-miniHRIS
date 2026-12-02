import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { buildPaycheckDocument, paycheckLabels } from "@/lib/paycheck";
import { formatIDR, formatPeriod } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaPayrollRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import FinalizeButton from "../FinalizeButton";
import Pagination from "@/components/Pagination";
import PaycheckPreview from "@/components/PaycheckPreview";
import StatusPill from "../StatusPill";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const { userId, role, companyId, permissions } = await requirePermission("payroll.runs.view");
  enterTenantContext({ userId, companyId });
  if (role === "EMPLOYEE") redirect("/app/payroll");
  const t = await getTranslations("payroll");
  const locale = await getLocale();
  const client = createPrismaClient();
  const users = new PrismaUserRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const payroll = new PrismaPayrollRepository(client);
  const canFinalize = permissions.has("payroll.runs.finalize");
  const canPreviewPaycheck = permissions.has("payroll.paychecks.view");
  const run = await payroll.findRunById(id, companyId);
  if (!run) notFound();
  const timezone =
    (await new PrismaCompanyRepository(client).findTimezone(companyId)) ??
    "UTC";
  const companyName =
    (await new PrismaCompanyRepository(client).findProfile(companyId))
      ?.name ?? "";
  const page = parsePage((await searchParams).page);
  const slipPage = await payroll.listPayslipsByRun(id, companyId, {
    page,
    pageSize: PAGE_SIZE,
  });
  const slips = slipPage.items;
  const { items: active } = await employees.listByCompany(companyId, {
    status: "ACTIVE",
  });
  const included = new Set(slips.map((slip) => slip.employeeId));
  const skipped = active.filter((employee) => !included.has(employee.id));
  let finalizerName: string | null = null;
  if (run.finalizedById) {
    const finalizer = await users.findById(run.finalizedById);
    finalizerName = finalizer?.name ?? finalizer?.email ?? null;
  }
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: timezone,
  });
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">{formatPeriod(run.period, locale)}</h1>
        <Link
          href="/app/payroll"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <StatusPill
          status={run.status}
          label={t(
            run.status === "DRAFT" ? "statusDraft" : "statusFinalized",
          )}
        />
        {run.status === "DRAFT" && (
          <p className="text-sm text-muted">{t("draftNote")}</p>
        )}
        {run.status === "FINALIZED" && finalizerName && run.finalizedAt && (
          <p className="text-sm text-muted">
            {t("finalizedBy", { name: finalizerName })}
            {" · "}
            {t("finalizedAt", { date: dateFormat.format(run.finalizedAt) })}
          </p>
        )}
      </div>

      <dl className="mt-6 flex max-w-xl flex-col gap-2 rounded-xl border border-border bg-surface p-5">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{t("totalGross")}</dt>
          <dd className="font-medium">{formatIDR(run.totalGross, locale)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{t("totalDeductions")}</dt>
          <dd className="font-medium">
            {formatIDR(run.totalDeductions, locale)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{t("totalNet")}</dt>
          <dd className="font-medium">{formatIDR(run.totalNet, locale)}</dd>
        </div>
      </dl>

      {skipped.length > 0 && (
        <p className="mt-4 text-sm text-muted">
          {t("skipped", { count: skipped.length })}{" "}
          {skipped
            .slice(0, 10)
            .map((employee) => employee.fullName)
            .join(", ")}
          {skipped.length > 10 &&
            ` ${t("skippedMore", { count: skipped.length - 10 })}`}
        </p>
      )}

      {slips.length === 0 ? (
        <p className="mt-8 text-muted">{t("emptyPayslips")}</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-2xl text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted">
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("employee")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  {t("gross")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  {t("pph21")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  {t("bpjsKesehatan")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  {t("bpjsKetenagakerjaan")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  {t("net")}
                </th>
                {run.status === "FINALIZED" && (
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    {t("paycheck")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {slips.map((slip) => (
                <tr
                  key={slip.id}
                  className="border-b border-border last:border-b-0"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/app/payroll/payslip/${slip.id}`}
                      className="font-medium hover:underline"
                    >
                      {slip.employeeName} ({slip.employeeCode})
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatIDR(slip.gross, locale)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatIDR(slip.pph21, locale)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatIDR(slip.bpjsKesehatan, locale)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatIDR(slip.bpjsKetenagakerjaan, locale)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium">
                    {formatIDR(slip.net, locale)}
                  </td>
                  {run.status === "FINALIZED" && canPreviewPaycheck && (
                    <td className="px-4 py-3 text-right">
                      <PaycheckPreview
                        document={buildPaycheckDocument({
                          companyName,
                          employeeName: slip.employeeName,
                          employeeCode: slip.employeeCode,
                          period: slip.period,
                          periodLabel: formatPeriod(slip.period, locale),
                          breakdown: slip.breakdown,
                          labels: paycheckLabels(t),
                          formatAmount: (amount) =>
                            formatIDR(amount, locale),
                        })}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        page={slipPage.page}
        total={slipPage.total}
        basePath={`/app/payroll/${run.id}`}
        params={{}}
      />

      {canFinalize && run.status === "DRAFT" && (
        <div>
          <p className="mt-6 text-sm text-muted">{t("finalizeHint")}</p>
          <FinalizeButton id={run.id} />
        </div>
      )}
    </div>
  );
}
