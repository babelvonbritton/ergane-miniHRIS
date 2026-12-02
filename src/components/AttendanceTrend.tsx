// The month's daily attendance as a bar strip: one bar per
// day, height is the share of employees present that day. The
// numbers are text below the strip, so the strip itself is
// exposed as one image with a summary, not thirty-one stops.
// Bars are capped in width, so early in the month two days do
// not stretch across the whole strip, and a day with nobody
// present still shows a 2px sliver, so the strip reads as a
// chart from day one instead of one stray bar. Each bar carries
// its day number underneath.
import { getTranslations } from "next-intl/server";
import type { AttendanceMonth } from "@/lib/dashboard";

export default async function AttendanceTrend({
  summary,
  monthLabel,
  locale,
}: {
  summary: AttendanceMonth;
  monthLabel: string;
  locale: string;
}) {
  const t = await getTranslations("dashboard");
  const rate = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(summary.rate);
  const summaryText = t("attendanceSummary", {
    month: monthLabel,
    present: summary.presentDays,
    total: summary.employeeDays,
    rate,
  });
  return (
    <div>
      <div
        role="img"
        aria-label={summaryText}
        className="flex h-24 items-end gap-0.5"
      >
        {summary.days.map((day) => (
          <div
            key={day.date}
            aria-hidden="true"
            title={`${day.date}: ${day.present} ${t("present")}, ${day.absent} ${t("absent")}`}
            className="min-w-0 max-w-12 flex-1 rounded-t bg-ergane-navy"
            style={{
              height:
                summary.employeeCount === 0
                  ? 0
                  : day.present === 0
                    ? 2
                    : `${(day.present / summary.employeeCount) * 100}%`,
            }}
          />
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex gap-0.5">
        {summary.days.map((day) => (
          <span
            key={day.date}
            className="min-w-0 max-w-12 flex-1 text-center text-[11px] leading-none text-muted"
          >
            {Number(day.date.slice(8, 10))}
          </span>
        ))}
      </div>
      <dl className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted">{t("presentDays")}</dt>
          <dd className="mt-1 text-2xl font-semibold">
            {summary.presentDays}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t("absentDays")}</dt>
          <dd className="mt-1 text-2xl font-semibold">
            {summary.employeeDays - summary.presentDays}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t("attendanceRate")}</dt>
          <dd className="mt-1 text-2xl font-semibold">{rate}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-muted">{summaryText}</p>
    </div>
  );
}
