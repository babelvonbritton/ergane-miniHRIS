import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toDateInput } from "@/lib/attendance";
import { requireManageEmployees } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaAttendanceRepository } from "@/lib/prisma-repositories";
import AttendanceForm from "../../AttendanceForm";

function toTimeInput(date: Date | null): string {
  return date ? date.toISOString().slice(11, 16) : "";
}

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTranslations("attendance");
  const { companyId } = await requireManageEmployees();
  const { id } = await params;
  const client = createPrismaClient();
  const attendance = new PrismaAttendanceRepository(client);
  const record = await attendance.findById(id, companyId);
  if (!record) notFound();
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
      <p className="mt-1 text-sm text-muted">{t("timesUtc")}</p>
      <AttendanceForm
        mode="update"
        recordId={record.id}
        employeeName={`${record.employeeName} (${record.employeeCode})`}
        initialValues={{
          employeeId: record.employeeId,
          date: toDateInput(record.checkedInAt),
          inTime: toTimeInput(record.checkedInAt),
          outTime: toTimeInput(record.checkedOutAt),
        }}
      />
    </main>
  );
}
