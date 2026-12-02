import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { toDateInput } from "@/lib/attendance";
import { requirePermission } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import AttendanceForm from "../AttendanceForm";

export default async function Page() {
  const t = await getTranslations("attendance");
  const { userId, companyId } = await requirePermission("attendance.records.create");
  enterTenantContext({ userId, companyId });
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const [timezone, employeesPage] = await Promise.all([
    companies.findTimezone(companyId),
    employees.listByCompany(companyId, {
      status: "ACTIVE",
    }),
  ]);
  const active = employeesPage.items;
  const zone = timezone ?? "UTC";
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("record")}</h1>
        <Link
          href="/app/attendance/history"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-surface-muted motion-safe:transition-colors motion-safe:active:scale-95"
        >
          {t("backHistory")}
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted">
        {timezone
          ? t("timesInZone", { zone: timezone })
          : t("timesUtc")}
      </p>
      <AttendanceForm
        mode="record"
        employees={active.map((employee) => ({
          id: employee.id,
          fullName: employee.fullName,
          employeeCode: employee.employeeCode,
        }))}
        initialValues={{
          employeeId: "",
          date: toDateInput(new Date(), zone),
          inTime: "",
          outTime: "",
        }}
        today={toDateInput(new Date(), zone)}
      />
    </main>
  );
}
