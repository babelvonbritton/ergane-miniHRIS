import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaEmployeeRepository,
  PrismaSalaryRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import SalaryForm from "../../SalaryForm";

export default async function Page({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const { employeeId } = await params;
  const { userId, companyId } = await requirePermission("payroll.salaries.view");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("payroll");
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const salaries = new PrismaSalaryRepository(client);
  const employee = await employees.findById(employeeId, companyId);
  if (!employee) notFound();
  const salary = await salaries.findByEmployee(employeeId, companyId);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {t("salaryFor", {
            name: `${employee.fullName} (${employee.employeeCode})`,
          })}
        </h1>
        <Link
          href="/app/payroll/salaries"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("backToSalaries")}
        </Link>
      </div>
      <SalaryForm
        employeeId={employee.id}
        initialValues={{
          baseSalary: salary ? String(salary.baseSalary) : "",
          effectiveFrom: salary
            ? salary.effectiveFrom.toISOString().slice(0, 10)
            : "",
          allowances: salary
            ? salary.allowances.map((item) => ({
                name: item.name,
                amount: String(item.amount),
              }))
            : [],
        }}
      />
    </div>
  );
}
