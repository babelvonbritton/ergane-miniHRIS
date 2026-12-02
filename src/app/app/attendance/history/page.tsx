import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import {
  dayRange,
  formatTime,
  toDateInput,
} from "@/lib/attendance";
import { requirePermission } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAttendanceRepository,
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import DatePicker from "@/components/DatePicker";
import Pagination from "@/components/Pagination";
import Select from "@/components/Select";
import HistoryDeleteButton from "./HistoryDeleteButton";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; employeeId?: string; page?: string }>;
}) {
  const t = await getTranslations("attendance");
  const locale = await getLocale();
  const { userId, companyId, permissions } = await requirePermission("attendance.self.view");
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const attendance = new PrismaAttendanceRepository(client);
  const timezone =
    (await new PrismaCompanyRepository(client).findTimezone(companyId)) ??
    "UTC";
  const manage = permissions.has("attendance.roster.view");
  const canRecord = permissions.has("attendance.records.create");
  const canEdit = permissions.has("attendance.records.edit");
  const canDelete = permissions.has("attendance.records.delete");
  const own = await employees.findByUserId(userId, companyId);
  const date = params.date ?? toDateInput(new Date(), timezone);
  const { start, end } = dayRange(new Date(`${date}T00:00:00.000Z`));
  const employeeId = manage ? (params.employeeId ?? "") : (own?.id ?? "");
  const page = parsePage(params.page);
  const managed = manage
    ? await attendance.listByDay(companyId, start, end, {
        employeeIds: employeeId ? [employeeId] : undefined,
        page,
        pageSize: PAGE_SIZE,
      })
    : null;
  const ownRecords =
    !manage && own
      ? await attendance.listByEmployee(companyId, own.id, start, end)
      : [];
  const records = managed?.items ?? ownRecords;
  const total = managed?.total ?? ownRecords.length;
  const currentPage = managed?.page ?? 1;
  const { items: allEmployees } = manage
    ? await employees.listByCompany(companyId, { status: "ACTIVE" })
    : { items: [] };

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("history")}</h1>
        <Link
          href="/app/attendance"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-surface-muted motion-safe:transition-colors motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted">
        {timezone === "UTC"
          ? t("timesUtc")
          : t("timesInZone", { zone: timezone })}
      </p>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("date")}
          <DatePicker
            id="date"
            name="date"
            defaultValue={date}
            today={toDateInput(new Date(), timezone)}
          />
        </label>
        {manage && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("employee")}
            <Select
              name="employeeId"
              defaultValue={employeeId}
            >
              <option value="">{t("allEmployees")}</option>
              {allEmployees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.fullName} ({employee.employeeCode})
                </option>
              ))}
            </Select>
          </label>
        )}
        <button
          type="submit"
          className="rounded-full bg-ergane-navy px-5 py-2.5 text-sm font-medium text-white hover:bg-ergane-navy/90 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("show")}
        </button>
        {canRecord && (
          <Link
            href="/app/attendance/record"
            className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:bg-surface-muted motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("record")}
          </Link>
        )}
      </form>

      {records.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-6 space-y-2">
          {records.map((record) => (
            <li
              key={record.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3"
            >
              <div>
                <p className="font-medium">
                  {record.employeeName}{" "}
                  <span className="font-normal text-muted">
                    ({record.employeeCode})
                  </span>
                </p>
                <p className="text-sm text-muted">
                  {t("checkedInAt")} {formatTime(record.checkedInAt, locale, timezone)}
                  {" · "}
                  {record.checkedOutAt
                    ? `${t("checkedOutAt")} ${formatTime(record.checkedOutAt, locale, timezone)}`
                    : t("notYet")}
                  {" · "}
                  {record.method === "GPS" ? t("gps") : t("web")}
                </p>
              </div>
              {(canEdit || canDelete) && (
                <div className="flex shrink-0 items-center gap-2">
                  {canEdit && (
                    <Link
                      href={`/app/attendance/${record.id}/edit`}
                      className="rounded-full border border-border px-3 py-1.5 text-sm hover:bg-surface-muted motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
                    >
                      {t("editRecord")}
                    </Link>
                  )}
                  {canDelete && <HistoryDeleteButton id={record.id} />}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={currentPage}
        total={total}
        basePath="/app/attendance/history"
        params={{ date: params.date, employeeId: params.employeeId }}
      />
    </main>
  );
}
