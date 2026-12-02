// Pure helpers behind the payroll bar chart: geometry and
// short axis labels.
import { describe, expect, it } from "vitest";
import {
  chartGeometry,
  formatShortIDR,
  shortPeriodLabel,
} from "../src/lib/payroll-chart";

const periods = [
  { period: "2026-10", gross: 100, deductions: 10, net: 90, payslipCount: 1 },
  { period: "2026-11", gross: 200, deductions: 20, net: 180, payslipCount: 2 },
];

describe("chartGeometry", () => {
  it("scales bar heights to the largest gross", () => {
    const { bars, baselineY, maxValue } = chartGeometry(periods);
    expect(maxValue).toBe(200);
    expect(baselineY).toBe(248);
    expect(bars).toHaveLength(2);
    expect(bars[1].height).toBe(232);
    expect(bars[0].height).toBe(116);
    expect(bars[0].y).toBe(132);
    expect(bars[1].y).toBe(16);
    expect(bars[0].x).toBe(136);
    expect(bars[1].x).toBe(456);
    expect(bars[0].width).toBe(48);
  });

  it("renders no bars for an empty chart", () => {
    const { bars, maxValue } = chartGeometry([]);
    expect(bars).toEqual([]);
    expect(maxValue).toBe(0);
  });
});

describe("formatShortIDR", () => {
  it("shortens millions and billions, keeps small amounts full", () => {
    expect(formatShortIDR(1_500_000, "id")).toBe("Rp1,5 jt");
    expect(formatShortIDR(2_500_000_000, "id")).toBe("Rp2,5 M");
    expect(formatShortIDR(500_000, "id")).toBe("Rp500.000");
    expect(formatShortIDR(1_500_000, "en")).toBe("Rp1.5 jt");
  });
});

describe("shortPeriodLabel", () => {
  it("shortens a YYYY-MM period for the axis", () => {
    expect(shortPeriodLabel("2026-12", "id")).toBe("Des 26");
    expect(shortPeriodLabel("2026-12", "en")).toBe("Dec 26");
    expect(shortPeriodLabel("garbage", "en")).toBe("garbage");
  });
});
