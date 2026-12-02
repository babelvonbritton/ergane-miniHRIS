import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import AttendanceTrend from "@/components/AttendanceTrend";
import PayrollChart from "@/components/PayrollChart";
import { requireCompany } from "@/lib/auth-helpers";
import { formatDate } from "@/lib/attendance";
import {
  getAttendanceMonth,
  getDashboardCounts,
  getFinalizedPayrollPeriods,
  getLeaveMonth,
  getPersonalAttendance,
  getPersonalLeave,
} from "@/lib/dashboard";
import type {
  AttendanceMonth,
  LeaveMonth,
  PayrollPeriodPoint,
} from "@/lib/dashboard";
import { dashboardSections } from "@/lib/dashboard-visibility";
import { loadEffectiveAccess } from "@/lib/effective-access";
import { logError } from "@/lib/error-log";
import { formatIDR, formatPeriod } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAttendanceRepository,
  PrismaDepartmentRepository,
  PrismaEmployeeRepository,
  PrismaErrorLogRepository,
  PrismaJobPostingRepository,
  PrismaLeaveRepository,
  PrismaLeaveRequestRepository,
  PrismaPayrollRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";

function monthLabel(now: Date, locale: string): string {
  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return formatPeriod(period, locale);
}

function leaveStatusKey(status: string): string {
  return `status${status === "PENDING" ? "Pending" : status === "APPROVED" ? "Approved" : status === "REJECTED" ? "Rejected" : "Cancelled"}`;
}

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  const tLeave = await getTranslations("leave");
  const locale = await getLocale();
  const context = await requireCompany();
  enterTenantContext({ userId: context.userId, companyId: context.companyId });
  const companyId = context.companyId;
  const companyName = context.companyName;
  const { permissions, explicit } = await loadEffectiveAccess(
    context.userId,
    context.role,
    companyId,
  );
  const sections = dashboardSections(context.role, permissions, explicit);
  await connection();
  const now = new Date();
  const month = monthLabel(now, locale);
  const prisma = createPrismaClient();
  const employees = new PrismaEmployeeRepository(prisma);
  const attendance = new PrismaAttendanceRepository(prisma);
  const leave = new PrismaLeaveRepository(prisma);
  const errors = new PrismaErrorLogRepository(prisma);

  // A common employee sees only their own attendance and leave.
  // No company-wide element, count, or statistic is loaded for
  // them at all.
  if (sections.personal) {
    const own = await employees.findByUserId(context.userId, companyId);
    if (!own) {
      return (
        <div>
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          {companyName && (
            <p className="mt-1 text-lg font-medium">{companyName}</p>
          )}
          <p className="mt-4 text-muted">{t("noRecord")}</p>
        </div>
      );
    }
    const [monthAttendance, personalLeave] = await Promise.all([
      getPersonalAttendance(
        { attendance },
        companyId,
        own.id,
        own.joinDate,
        now,
      ).catch(async (error) => {
        await logError(errors, { context: "dashboard.personal", error });
        return null;
      }),
      getPersonalLeave({ leave }, companyId, own.id).catch(
        async (error) => {
          await logError(errors, { context: "dashboard.personal", error });
          return null;
        },
      ),
    ]);
    return (
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        {companyName && (
          <p className="mt-1 text-lg font-medium">{companyName}</p>
        )}
        <section className="mt-8">
          <h2 className="text-lg font-semibold">
            {t("myAttendance")} · {month}
          </h2>
          {monthAttendance ? (
            <div className="mt-4">
              <AttendanceTrend
                summary={monthAttendance}
                monthLabel={month}
                locale={locale}
              />
            </div>
          ) : (
            <p className="mt-4 text-muted">{t("empty")}</p>
          )}
        </section>
        <section className="mt-8">
          <h2 className="text-lg font-semibold">{t("myLeave")}</h2>
          {personalLeave ? (
            <>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface p-4">
                  <dt className="text-sm text-muted">
                    {tLeave("statusPending")}
                  </dt>
                  <dd className="mt-1 text-3xl font-semibold">
                    {personalLeave.pending}
                  </dd>
                </div>
                <div className="rounded-xl border border-border bg-surface p-4">
                  <dt className="text-sm text-muted">
                    {tLeave("statusApproved")}
                  </dt>
                  <dd className="mt-1 text-3xl font-semibold">
                    {personalLeave.approved}
                  </dd>
                </div>
              </dl>
              <h3 className="mt-6 text-base font-medium">
                {t("recentLeave")}
              </h3>
              {personalLeave.recent.length === 0 ? (
                <p className="mt-3 text-muted">{tLeave("empty")}</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-3">
                  {personalLeave.recent.map((request) => (
                    <li
                      key={request.id}
                      className="rounded-xl border border-border bg-surface p-4"
                    >
                      <p className="font-medium">
                        {request.leaveTypeName}
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        {`${formatDate(request.startDate, locale)} – ${formatDate(request.endDate, locale)}`}
                        {" · "}
                        {tLeave(leaveStatusKey(request.status))}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-4 text-muted">{t("empty")}</p>
          )}
        </section>
      </div>
    );
  }

  let counts = null;
  try {
    counts = await getDashboardCounts(
      {
        employees,
        departments: new PrismaDepartmentRepository(prisma),
        leaveRequests: new PrismaLeaveRequestRepository(prisma),
        postings: new PrismaJobPostingRepository(prisma),
      },
      companyId,
    );
  } catch (error) {
    await logError(errors, { context: "dashboard.counts", error });
    counts = null;
  }
  if (!counts) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        {companyName && (
          <p className="mt-1 text-lg font-medium">{companyName}</p>
        )}
        <p className="mt-4 text-muted">{t("empty")}</p>
      </div>
    );
  }
  // Each analytics section loads only when visible, and a failed
  // load blanks that section instead of the whole dashboard.
  const [attendanceMonth, leaveMonth, payrollPeriods]: [
    AttendanceMonth | null,
    LeaveMonth | null,
    PayrollPeriodPoint[] | null,
  ] = await Promise.all([
    sections.attendance
      ? getAttendanceMonth(
          { attendance, employees },
          companyId,
          now,
        ).catch(async (error) => {
          await logError(errors, { context: "dashboard.attendance", error });
          return null;
        })
      : null,
    sections.leave
      ? getLeaveMonth(
          {
            leave,
            leaveRequests: new PrismaLeaveRequestRepository(prisma),
          },
          companyId,
          now,
        ).catch(async (error) => {
          await logError(errors, { context: "dashboard.leave", error });
          return null;
        })
      : null,
    sections.payroll
      ? getFinalizedPayrollPeriods(
          { payroll: new PrismaPayrollRepository(prisma) },
          companyId,
        ).catch(async (error) => {
          await logError(errors, { context: "dashboard.payroll", error });
          return null;
        })
      : null,
  ]);
  // The count cards follow the same visibility rules as the
  // sections: a manager sees a card only with an explicit MANAGE
  // grant for its module, and an employee never sees them. The
  // pending-leave count is NOT a card: the Leave section below
  // already shows it, so a card here would show the same number
  // twice on one screen.
  const stats = [
    ...(sections.employees
      ? [
          { label: t("employees"), value: counts.employees },
          { label: t("departments"), value: counts.departments },
        ]
      : []),
    ...(sections.recruitment
      ? [{ label: t("openPostings"), value: counts.openPostings }]
      : []),
  ];
  const latestPayroll =
    payrollPeriods && payrollPeriods.length > 0
      ? payrollPeriods[payrollPeriods.length - 1]
      : null;
  // The generic empty state only shows when no section is
  // visible at all; a visible section with a failed load shows
  // its own empty state instead.
  const hasVisibleSection =
    stats.length > 0 ||
    sections.attendance ||
    sections.leave ||
    sections.payroll;
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {companyName && (
        <p className="mt-1 text-lg font-medium">{companyName}</p>
      )}
      {!hasVisibleSection && (
        <p className="mt-4 text-muted">{t("empty")}</p>
      )}
      {stats.length > 0 && (
        <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-border bg-surface p-4"
            >
              <dt className="text-sm text-muted">{stat.label}</dt>
              <dd className="mt-1 text-3xl font-semibold">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {sections.attendance && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">
            {t("attendance")} · {month}
          </h2>
          {attendanceMonth ? (
            <div className="mt-4">
              <AttendanceTrend
                summary={attendanceMonth}
                monthLabel={month}
                locale={locale}
              />
            </div>
          ) : (
            <p className="mt-4 text-muted">{t("empty")}</p>
          )}
        </section>
      )}
      {sections.leave && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">{t("leave")}</h2>
          {leaveMonth ? (
            <>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface p-4">
                  <dt className="text-sm text-muted">
                    {tLeave("statusPending")}
                  </dt>
                  <dd className="mt-1 text-3xl font-semibold">
                    {leaveMonth.pending}
                  </dd>
                </div>
                <div className="rounded-xl border border-border bg-surface p-4">
                  <dt className="text-sm text-muted">
                    {t("approvedThisMonth")}
                  </dt>
                  <dd className="mt-1 text-3xl font-semibold">
                    {leaveMonth.approved}
                  </dd>
                </div>
              </dl>
              <h3 className="mt-6 text-base font-medium">
                {t("byLeaveType")}
              </h3>
              {leaveMonth.byType.length === 0 ? (
                <p className="mt-3 text-muted">{t("noLeaveThisMonth")}</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-3">
                  {leaveMonth.byType.map((row) => {
                    const max = leaveMonth.byType[0]?.count ?? 1;
                    return (
                      <li key={row.leaveTypeName}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          {/* A leave-type name is user text, so it
                          truncates instead of widening the row (and
                          the page) when it runs long. The full name
                          is on the title. */}
                          <span
                            className="min-w-0 truncate font-medium"
                            title={row.leaveTypeName}
                          >
                            {row.leaveTypeName}
                          </span>
                          <span className="shrink-0 text-muted">
                            {row.count}
                          </span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-border/50">
                          <div
                            className="h-2 rounded-full bg-ergane-navy"
                            style={{
                              width: `${(row.count / max) * 100}%`,
                            }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-4 text-muted">{t("empty")}</p>
          )}
        </section>
      )}
      {sections.payroll && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">{t("payroll")}</h2>
          {payrollPeriods === null ? (
            <p className="mt-4 text-muted">{t("empty")}</p>
          ) : payrollPeriods.length === 0 ? (
            <p className="mt-4 text-muted">{t("noFinalizedPayroll")}</p>
          ) : (
            <>
              {latestPayroll && (
                <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-surface p-4">
                    <dt className="text-sm text-muted">
                      {t("currentPeriodGross")} ·{" "}
                      {formatPeriod(latestPayroll.period, locale)}
                    </dt>
                    <dd className="mt-1 text-3xl font-semibold">
                      {formatIDR(latestPayroll.gross, locale)}
                    </dd>
                  </div>
                </dl>
              )}
              <div className="mt-4 rounded-xl border border-border bg-surface p-4">
                <PayrollChart periods={payrollPeriods} locale={locale} />
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
