import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { buildPaycheckDocument, paycheckLabels } from "@/lib/paycheck";
import { formatIDR, formatPeriod } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaPayrollRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import PaycheckPreview from "@/components/PaycheckPreview";
import StatusPill from "./StatusPill";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { userId, role, companyId, permissions } = await requirePermission(
    "payroll.runs.view",
    "payroll.payslips.view",
  );
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const t = await getTranslations("payroll");
  const locale = await getLocale();
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const payroll = new PrismaPayrollRepository(client);
  const canViewSalaries = permissions.has("payroll.salaries.view");
  const canViewPayrollSettings = permissions.has("payroll.settings.view");
  const canCreateRun = permissions.has("payroll.runs.create");
  const isEmployee = role === "EMPLOYEE";
  const page = parsePage(params.page);

  if (isEmployee) {
    const own = await employees.findByUserId(userId, companyId);
    const companyName =
      (await companies.findProfile(companyId))?.name ?? "";
    const slipPage = own
      ? await payroll.listPayslipsByEmployee(companyId, own.id, {
          page,
          pageSize: PAGE_SIZE,
        })
      : { items: [], total: 0, page: 1 };
    const slips = slipPage.items;
    return (
      <div>
        <h1 className="text-2xl font-bold">{t("myPayslips")}</h1>
        {!own ? (
          <p className="mt-6 text-muted">{t("noRecord")}</p>
        ) : slips.length === 0 ? (
          <p className="mt-6 text-muted">{t("emptyPayslips")}</p>
        ) : (
          <ul className="mt-6 flex flex-col gap-4">
            {slips.map((slip) => (
              <li
                key={slip.id}
                className="flex items-center gap-2 rounded-xl border border-border bg-surface"
              >
                <Link
                  href={`/app/payroll/payslip/${slip.id}`}
                  className="block min-w-0 flex-1 rounded-xl p-5 hover:bg-border/25 motion-safe:transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">
                        {formatPeriod(slip.period, locale)}
                      </h2>
                      <p className="mt-0.5 text-sm text-muted">
                        {t("gross")} {formatIDR(slip.gross, locale)}
                        {" · "}
                        {t("net")} {formatIDR(slip.net, locale)}
                      </p>
                    </div>
                    <StatusPill
                      status={slip.runStatus}
                      label={t(
                        slip.runStatus === "DRAFT"
                          ? "statusDraft"
                          : "statusFinalized",
                      )}
                    />
                  </div>
                </Link>
                {slip.runStatus === "FINALIZED" &&
                  permissions.has("payroll.paychecks.view") && (
                    <div className="shrink-0 pr-4">
                      <PaycheckPreview
                      document={buildPaycheckDocument({
                        companyName,
                        employeeName: own.fullName,
                        employeeCode: own.employeeCode,
                        period: slip.period,
                        periodLabel: formatPeriod(slip.period, locale),
                        breakdown: slip.breakdown,
                        labels: paycheckLabels(t),
                        formatAmount: (amount) => formatIDR(amount, locale),
                      })}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <Pagination
          page={slipPage.page}
          total={slipPage.total}
          basePath="/app/payroll"
          params={{}}
        />
      </div>
    );
  }

  const runPage = await payroll.listRunsByCompany(companyId, {
    page,
    pageSize: PAGE_SIZE,
  });
  const runs = runPage.items;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("runs")}</h1>
        {(canViewSalaries || canViewPayrollSettings || canCreateRun) && (
          <div className="flex flex-wrap gap-2">
            {canViewSalaries && (
              <Link
                href="/app/payroll/salaries"
                className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
              >
                {t("salaries")}
              </Link>
            )}
            {canViewPayrollSettings && (
              <Link
                href="/app/payroll/settings"
                className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
              >
                {t("settings")}
              </Link>
            )}
            {canCreateRun && (
              <Link
                href="/app/payroll/new"
                className="rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
              >
                {t("newRun")}
              </Link>
            )}
          </div>
        )}
      </div>
      {runs.length === 0 ? (
        <p className="mt-8 text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {runs.map((run) => (
            <li
              key={run.id}
              className="rounded-xl border border-border bg-surface"
            >
              <Link
                href={`/app/payroll/${run.id}`}
                className="block rounded-xl p-5 hover:bg-border/25 motion-safe:transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">
                      {formatPeriod(run.period, locale)}
                    </h2>
                    <p className="mt-0.5 text-sm text-muted">
                      {run.payslipCount}{" "}
                      {run.payslipCount === 1 ? t("payslip") : t("payslips")}
                      {" · "}
                      {t("totalNet")} {formatIDR(run.totalNet, locale)}
                    </p>
                  </div>
                  <StatusPill
                    status={run.status}
                    label={t(
                      run.status === "DRAFT"
                        ? "statusDraft"
                        : "statusFinalized",
                    )}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={runPage.page}
        total={runPage.total}
        basePath="/app/payroll"
        params={{}}
      />
    </div>
  );
}
