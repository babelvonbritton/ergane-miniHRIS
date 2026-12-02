"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { PayrollPeriodPoint } from "@/lib/dashboard";
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  chartGeometry,
  formatShortIDR,
  shortPeriodLabel,
} from "@/lib/payroll-chart";
import { formatIDR, formatPeriod } from "@/lib/payroll";

// One bar per finalized payroll period, gross as the height.
// Hovering or focusing a bar shows its values above the chart;
// clicking it (or Enter / Space on the keyboard) selects the
// period and shows the full breakdown below. The chart is also
// a table for assistive tech: every period's numbers are text.
export default function PayrollChart({
  periods,
  locale,
}: {
  periods: PayrollPeriodPoint[];
  locale: string;
}) {
  const t = useTranslations("dashboard");
  const tPayroll = useTranslations("payroll");
  const { bars, baselineY, maxValue } = chartGeometry(periods);
  const [selected, setSelected] = useState(periods.length - 1);
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const shown = active ?? focused;
  const selectedPoint = periods[selected];
  const navy = "#0B2239";
  const gold = "#C0A062";

  function select(index: number) {
    setSelected(index);
  }

  function onBarKeyDown(
    event: React.KeyboardEvent,
    index: number,
  ) {
    // Native button behavior: Enter selects on keydown, Space
    // selects on release (and must not scroll on keydown).
    if (event.key === "Enter") select(index);
    if (event.key === " ") event.preventDefault();
  }

  function onBarKeyUp(event: React.KeyboardEvent, index: number) {
    if (event.key === " ") select(index);
  }

  return (
    <div>
      <p className="text-sm text-muted">{t("payrollChartHint")}</p>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm font-medium">
        {shown !== null && periods[shown]
          ? `${formatPeriod(periods[shown].period, locale)}: ${tPayroll("gross")} ${formatIDR(periods[shown].gross, locale)} · ${tPayroll("net")} ${formatIDR(periods[shown].net, locale)}`
          : t("payrollChartHoverEmpty")}
      </p>
      <svg
        role="group"
        aria-label={t("payrollChartLabel")}
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="mt-2 h-auto w-full"
      >
        <line
          x1={0}
          y1={baselineY}
          x2={CHART_WIDTH}
          y2={baselineY}
          stroke="currentColor"
          strokeOpacity={0.25}
        />
        <text
          x={CHART_WIDTH}
          y={12}
          textAnchor="end"
          className="fill-muted text-xs"
        >
          {formatShortIDR(maxValue, locale)}
        </text>
        {bars.map((bar, index) => {
          const point = periods[index];
          const isSelected = index === selected;
          const isActive = index === active || index === focused;
          return (
            <g
              key={bar.period}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${formatPeriod(point.period, locale)}: ${tPayroll("gross")} ${formatIDR(point.gross, locale)}, ${tPayroll("net")} ${formatIDR(point.net, locale)}`}
              onClick={() => select(index)}
              onKeyDown={(event) => onBarKeyDown(event, index)}
              onKeyUp={(event) => onBarKeyUp(event, index)}
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setFocused(index)}
              onBlur={() => setFocused(null)}
              className="cursor-pointer outline-none"
            >
              <rect
                x={bar.x}
                y={bar.y}
                width={bar.width}
                height={Math.max(bar.height, 2)}
                rx={4}
                fill={isSelected ? gold : navy}
                fillOpacity={isActive && !isSelected ? 0.75 : 1}
                stroke={index === focused ? gold : "none"}
                strokeWidth={index === focused ? 3 : 0}
                className="transition-opacity duration-150 motion-safe:transition-opacity"
              />
              <text
                x={bar.x + bar.width / 2}
                y={CHART_HEIGHT - 12}
                textAnchor="middle"
                className="fill-muted text-xs"
              >
                {shortPeriodLabel(bar.period, locale)}
              </text>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{t("payrollChartLabel")}</caption>
        <thead>
          <tr>
            <th scope="col">{tPayroll("period")}</th>
            <th scope="col">{tPayroll("gross")}</th>
            <th scope="col">{tPayroll("totalDeductions")}</th>
            <th scope="col">{tPayroll("net")}</th>
            <th scope="col">{tPayroll("payslips")}</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((point) => (
            <tr key={point.period}>
              <td>{formatPeriod(point.period, locale)}</td>
              <td>{formatIDR(point.gross, locale)}</td>
              <td>{formatIDR(point.deductions, locale)}</td>
              <td>{formatIDR(point.net, locale)}</td>
              <td>{point.payslipCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {selectedPoint && (
        <dl className="mt-4 rounded-xl border border-border bg-surface p-4">
          <dt className="text-sm text-muted">{t("selectPeriod")}</dt>
          <dd className="text-lg font-semibold">
            {formatPeriod(selectedPoint.period, locale)}
          </dd>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {(
              [
                { label: tPayroll("gross"), value: selectedPoint.gross, money: true },
                { label: tPayroll("totalDeductions"), value: selectedPoint.deductions, money: true },
                { label: tPayroll("net"), value: selectedPoint.net, money: true },
                { label: tPayroll("payslips"), value: selectedPoint.payslipCount, money: false },
              ]
            ).map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-3">
                <dt className="text-sm text-muted">{row.label}</dt>
                <dd className="font-medium">
                  {row.money ? formatIDR(row.value, locale) : row.value}
                </dd>
              </div>
            ))}
          </div>
        </dl>
      )}
    </div>
  );
}
