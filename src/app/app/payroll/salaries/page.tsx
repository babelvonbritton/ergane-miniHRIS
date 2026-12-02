import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { formatIDR } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaEmployeeRepository,
  PrismaSalaryRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { userId, companyId } = await requireModuleAccess("PAYROLL", "MANAGE");
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const t = await getTranslations("payroll");
  const locale = await getLocale();
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const salaries = new PrismaSalaryRepository(client);
  const page = parsePage(params.page);
  const employeePage = await employees.listByCompany(companyId, {
    status: "ACTIVE",
    page,
    pageSize: PAGE_SIZE,
  });
  const active = employeePage.items;
  const salaryRows = await salaries.listByEmployees(
    companyId,
    active.map((employee) => employee.id),
  );
  const byEmployee = new Map(
    salaryRows.map((row) => [row.employeeId, row]),
  );
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("salaries")}</h1>
        <Link
          href="/app/payroll"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>
      {active.length === 0 ? (
        <p className="mt-8 text-muted">{t("emptyPayslips")}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {active.map((employee) => {
            const salary = byEmployee.get(employee.id);
            return (
              <li
                key={employee.id}
                className="rounded-xl border border-border bg-surface"
              >
                <Link
                  href={`/app/payroll/salaries/${employee.id}`}
                  className="block rounded-xl p-5 hover:bg-border/25 motion-safe:transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">
                        {employee.fullName} ({employee.employeeCode})
                      </h2>
                      {salary ? (
                        <p className="mt-0.5 text-sm text-muted">
                          {formatIDR(salary.baseSalary, locale)}
                          {salary.allowances.length > 0 &&
                            ` + ${salary.allowances.length} ${t("allowances").toLowerCase()}`}
                          {" · "}
                          {t("effectiveFrom")}{" "}
                          {dateFormat.format(salary.effectiveFrom)}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-sm text-muted">
                          {t("noSalary")}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-sm font-medium">
                      {t("editSalary")}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination
        page={employeePage.page}
        total={employeePage.total}
        basePath="/app/payroll/salaries"
        params={{}}
      />
    </div>
  );
}
