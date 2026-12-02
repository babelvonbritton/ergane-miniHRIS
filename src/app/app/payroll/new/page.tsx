import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { toDateInput } from "@/lib/attendance";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaSalaryRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import RunForm from "../RunForm";

export default async function Page() {
  const { userId, companyId } = await requireModuleAccess("PAYROLL", "MANAGE");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("payroll");
  const locale = await getLocale();
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const salaries = new PrismaSalaryRepository(client);
  const { items: active } = await employees.listByCompany(companyId, {
    status: "ACTIVE",
  });
  const salaryRows = await salaries.listByCompany(companyId);
  const withSalary = new Set(salaryRows.map((row) => row.employeeId));
  const monthFormat = new Intl.DateTimeFormat(locale, {
    month: "long",
    timeZone: "UTC",
  });
  const months = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1).padStart(2, "0"),
    label: monthFormat.format(new Date(Date.UTC(2026, index, 1))),
  }));
  const timezone =
    (await new PrismaCompanyRepository(client).findTimezone(companyId)) ??
    "UTC";
  const [currentYear, currentMonth] = toDateInput(new Date(), timezone)
    .split("-")
    .map(Number);
  const years = [currentYear - 1, currentYear, currentYear + 1].map(String);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("newRun")}</h1>
        <Link
          href="/app/payroll"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>
      <RunForm
        months={months}
        years={years}
        withSalary={active.filter((employee) => withSalary.has(employee.id)).length}
        withoutSalary={active.filter((employee) => !withSalary.has(employee.id)).length}
        initialValues={{
          year: String(currentYear),
          month: String(currentMonth).padStart(2, "0"),
        }}
      />
    </div>
  );
}
