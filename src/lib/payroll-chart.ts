// Pure geometry and labels for the payroll bar chart: one bar
// per finalized period, height proportional to gross.
import type { PayrollPeriodPoint } from "./dashboard";

export type ChartBar = {
  period: string;
  x: number;
  y: number;
  width: number;
  height: number;
  value: number;
};

export type ChartGeometry = {
  bars: ChartBar[];
  baselineY: number;
  maxValue: number;
};

export const CHART_WIDTH = 640;
export const CHART_HEIGHT = 280;

export function chartGeometry(
  periods: PayrollPeriodPoint[],
  width: number = CHART_WIDTH,
  height: number = CHART_HEIGHT,
): ChartGeometry {
  const top = 16;
  const bottom = 32;
  const maxBarHeight = height - top - bottom;
  const baselineY = top + maxBarHeight;
  const maxValue = Math.max(0, ...periods.map((point) => point.gross));
  const slot = periods.length === 0 ? 0 : width / periods.length;
  const barWidth = Math.min(48, slot * 0.55);
  const bars = periods.map((point, index) => {
    const barHeight =
      maxValue === 0 ? 0 : (point.gross / maxValue) * maxBarHeight;
    return {
      period: point.period,
      x: slot * index + (slot - barWidth) / 2,
      y: baselineY - barHeight,
      width: barWidth,
      height: barHeight,
      value: point.gross,
    };
  });
  return { bars, baselineY, maxValue };
}

// Short axis labels: Rp12 jt, Rp1,5 M. Full amounts stay in the
// hover line and the breakdown, so the axis never crowds.
export function formatShortIDR(amount: number, locale: string): string {
  if (amount >= 1_000_000_000)
    return `Rp${new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }).format(amount / 1_000_000_000)} M`;
  if (amount >= 1_000_000)
    return `Rp${new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }).format(amount / 1_000_000)} jt`;
  return `Rp${new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).format(amount)}`;
}

// "Dec 26" for a YYYY-MM period, for the chart's x axis.
export function shortPeriodLabel(period: string, locale: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return period;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)),
  );
}
