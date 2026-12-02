import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toDateInput, toTimeInput } from "@/lib/attendance";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAttendanceRepository,
  PrismaCompanyRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import AttendanceForm from "../../AttendanceForm";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTranslations("attendance");
  const { userId, companyId } = await requireModuleAccess("ATTENDANCE", "MANAGE");
  enterTenantContext({ userId, companyId });
  const { id } = await params;
  const client = createPrismaClient();
  const attendance = new PrismaAttendanceRepository(client);
  const companies = new PrismaCompanyRepository(client);
  const [record, timezone] = await Promise.all([
    attendance.findById(id, companyId),
    companies.findTimezone(companyId),
  ]);
  if (!record) notFound();
  const zone = timezone ?? "UTC";
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("editRecord")}</h1>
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
        mode="update"
        recordId={record.id}
        employeeName={`${record.employeeName} (${record.employeeCode})`}
        initialValues={{
          employeeId: record.employeeId,
          date: toDateInput(record.checkedInAt, zone),
          inTime: toTimeInput(record.checkedInAt, zone),
          outTime: toTimeInput(record.checkedOutAt, zone),
        }}
        today={toDateInput(new Date(), zone)}
      />
    </main>
  );
}
