import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { dayRange, formatDate, formatTime } from "@/lib/attendance";
import { requirePermission } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAttendanceRepository,
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import CheckInCard from "./CheckInCard";
import Pagination from "@/components/Pagination";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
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
  const { start, end } = dayRange(new Date());
  const own = await employees.findByUserId(userId, companyId);
  const manage = permissions.has("attendance.roster.view");
  const page = parsePage(params.page);
  const open = own
    ? await attendance.findOpen(companyId, own.id, start, end)
    : null;
  const ownToday = own
    ? await attendance.listByEmployee(companyId, own.id, start, end)
    : [];
  const lastDone = ownToday.find((r) => r.checkedOutAt) ?? null;
  const employeePage = manage
    ? await employees.listByCompany(companyId, {
        status: "ACTIVE",
        page,
        pageSize: PAGE_SIZE,
      })
    : { items: [], total: 0, page: 1 };
  const rosterRecords = manage
    ? (
        await attendance.listByDay(companyId, start, end, {
          employeeIds: employeePage.items.map((employee) => employee.id),
        })
      ).items
    : [];
  const roster = employeePage.items.map((employee) => ({
    employee,
    records: rosterRecords.filter((r) => r.employeeId === employee.id),
  }));

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <span className="text-sm text-muted">
          {formatDate(new Date(), locale, timezone)}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted">
        {timezone === "UTC"
          ? t("timesUtc")
          : t("timesInZone", { zone: timezone })}
      </p>

      <section className="mt-6" aria-label={t("yourStatus")}>
        <CheckInCard
          locale={locale}
          timeZone={timezone}
          linked={own !== null}
          openCheckedInAt={open?.checkedInAt.toISOString() ?? null}
          lastCheckedOutAt={lastDone?.checkedOutAt?.toISOString() ?? null}
        />
      </section>

      {manage && (
        <section className="mt-8" aria-label={t("roster")}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">{t("roster")}</h2>
            <Link
              href="/app/attendance/history"
              className="rounded-full border border-border px-4 py-2 text-sm hover:bg-surface-muted motion-safe:transition-colors motion-safe:active:scale-95"
            >
              {t("viewHistory")}
            </Link>
          </div>
          {roster.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t("emptyToday")}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {roster.map(({ employee, records }) => {
                const current = records.find((r) => !r.checkedOutAt);
                const done = records.filter((r) => r.checkedOutAt).at(-1);
                return (
                  <li
                    key={employee.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3"
                  >
                    <div>
                      <p className="font-medium">{employee.fullName}</p>
                      <p className="text-sm text-muted">
                        {employee.employeeCode} · {employee.position.name}
                      </p>
                    </div>
                    {current ? (
                      <span className="shrink-0 rounded-full bg-status-active/15 px-3 py-1 text-sm text-status-active">
                        {t("inOffice")} ·{" "}
                        {formatTime(current.checkedInAt, locale, timezone)}
                      </span>
                    ) : done ? (
                      <span className="shrink-0 rounded-full bg-surface-muted px-3 py-1 text-sm text-muted">
                        {t("out")} · {formatTime(done.checkedOutAt!, locale, timezone)}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-surface-muted px-3 py-1 text-sm text-muted">
                        {t("notYet")}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination
            page={employeePage.page}
            total={employeePage.total}
            basePath="/app/attendance"
            params={{}}
          />
        </section>
      )}
    </main>
  );
}
