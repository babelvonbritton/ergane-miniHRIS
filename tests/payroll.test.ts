import { test, expect } from "vitest";
import {
  DEFAULT_PAYROLL_SETTINGS,
  computePayslip,
  formatIDR,
  formatPeriod,
  parsePeriod,
  periodEnd,
  periodString,
  resolvePayrollSettings,
  type PayrollSettings,
} from "../src/lib/payroll";

const settings = DEFAULT_PAYROLL_SETTINGS;

// Base 8.000.000 + transport 1.000.000 = gross 9.000.000.
// Kesehatan 1% x 9.000.000 = 90.000 (employer 4% = 360.000).
// JHT 2% = 180.000 (employer 3,7% = 333.000). JP 1% = 90.000
// (employer 2% = 180.000). JKK 0,54% = 48.600, JKM 0,3% = 27.000.
// Biaya jabatan 5% = 450.000. Pension deduction 180.000+90.000
// = 270.000. Net monthly 9.000.000-450.000-270.000 = 8.280.000;
// annualised 99.360.000; PKP 99.360.000-54.000.000 = 45.360.000;
// annual tax 5% = 2.268.000; monthly PPh 21 = 189.000.
// Employee deductions 189.000+90.000+180.000+90.000 = 549.000.
// Net 9.000.000-549.000 = 8.451.000. Employer 948.600.
test("mid salary with one allowance", () => {
  const result = computePayslip(
    {
      baseSalary: 8000000,
      allowances: [{ name: "Transport", amount: 1000000 }],
    },
    settings,
  );
  expect(result.earnings.gross).toBe(9000000);
  expect(result.deductions).toEqual({
    pph21: 189000,
    bpjsKesehatanEmployee: 90000,
    jhtEmployee: 180000,
    jpEmployee: 90000,
    totalEmployee: 549000,
  });
  expect(result.employer).toEqual({
    bpjsKesehatanEmployer: 360000,
    jhtEmployer: 333000,
    jkk: 48600,
    jkm: 27000,
    jpEmployer: 180000,
    totalEmployer: 948600,
  });
  expect(result.biayaJabatan).toBe(450000);
  expect(result.pensionDeduction).toBe(270000);
  expect(result.netMonthly).toBe(8280000);
  expect(result.pkp).toBe(45360000);
  expect(result.annualTax).toBe(2268000);
  expect(result.net).toBe(8451000);
});

// Base 20.000.000, no allowances. Kesehatan caps at 12.000.000
// (employee 120.000, employer 480.000). JP caps at 11.086.300
// (employee 110.863, employer 221.726). JHT 2% = 400.000
// (employer 740.000). JKK 108.000, JKM 60.000. Biaya jabatan
// caps at 500.000. Pension 510.863. Net monthly 18.989.137;
// annualised 227.869.644; PKP 173.869.644; annual tax
// 3.000.000 + 15% x 113.869.644 = 20.080.447 (rounded);
// monthly PPh 21 = 1.673.371. Net 17.695.766.
test("high salary hits the BPJS caps and the second tax bracket", () => {
  const result = computePayslip({ baseSalary: 20000000, allowances: [] }, settings);
  expect(result.deductions.bpjsKesehatanEmployee).toBe(120000);
  expect(result.deductions.jhtEmployee).toBe(400000);
  expect(result.deductions.jpEmployee).toBe(110863);
  expect(result.employer.bpjsKesehatanEmployer).toBe(480000);
  expect(result.employer.jpEmployer).toBe(221726);
  expect(result.employer.jkk).toBe(108000);
  expect(result.employer.jkm).toBe(60000);
  expect(result.biayaJabatan).toBe(500000);
  expect(result.pensionDeduction).toBe(510863);
  expect(result.netMonthly).toBe(18989137);
  expect(result.pkp).toBe(173869644);
  expect(result.annualTax).toBe(20080447);
  expect(result.deductions.pph21).toBe(1673371);
  expect(result.deductions.totalEmployee).toBe(2304234);
  expect(result.net).toBe(17695766);
});

// Base 5.000.000. BPJS employee 50.000+100.000+50.000 = 200.000.
// Biaya jabatan 250.000, pension 150.000, net monthly 4.600.000,
// annualised 55.200.000, PKP 1.200.000, annual tax 60.000,
// monthly PPh 21 = 5.000. Net 4.795.000.
test("low salary in the first tax bracket", () => {
  const result = computePayslip({ baseSalary: 5000000, allowances: [] }, settings);
  expect(result.deductions.pph21).toBe(5000);
  expect(result.deductions.totalEmployee).toBe(205000);
  expect(result.net).toBe(4795000);
});

// Base 4.000.000. Annualised net 44.160.000 is below the PTKP,
// so PPh 21 is zero. Net is gross minus the BPJS shares only.
test("salary below PTKP pays no PPh 21", () => {
  const result = computePayslip({ baseSalary: 4000000, allowances: [] }, settings);
  expect(result.pkp).toBe(0);
  expect(result.annualTax).toBe(0);
  expect(result.deductions.pph21).toBe(0);
  expect(result.net).toBe(3840000);
});

// Same 8.000.000 salary, but a company that set PTKP to zero,
// dropped the employee health share and taxes everything flat
// at 10%: pension 240.000, biaya jabatan 400.000, net monthly
// 7.360.000, annualised 88.320.000, annual tax 8.832.000,
// monthly PPh 21 = 736.000, net 7.024.000.
test("overridden settings change the result", () => {
  const custom: PayrollSettings = {
    ...settings,
    ptkp: 0,
    kesehatanEmployeePct: 0,
    taxBrackets: [{ upTo: null, rate: 10 }],
  };
  const result = computePayslip({ baseSalary: 8000000, allowances: [] }, custom);
  expect(result.deductions.bpjsKesehatanEmployee).toBe(0);
  expect(result.deductions.pph21).toBe(736000);
  expect(result.net).toBe(7024000);
});

test("period helpers", () => {
  expect(periodString(2026, 12)).toBe("2026-12");
  expect(periodString(2026, 1)).toBe("2026-01");
  expect(parsePeriod("2026-12")).toEqual({ year: 2026, month: 12 });
  expect(parsePeriod("2026-13")).toBeNull();
  expect(parsePeriod("26-12")).toBeNull();
  expect(formatPeriod("2026-12", "en")).toBe("December 2026");
  expect(formatPeriod("2026-12", "id")).toBe("Desember 2026");
  expect(formatPeriod("junk", "en")).toBe("junk");
  expect(periodEnd("2026-12")).toEqual(new Date(Date.UTC(2026, 11, 31)));
  expect(periodEnd("2026-02")).toEqual(new Date(Date.UTC(2026, 1, 28)));
  expect(periodEnd("junk")).toBeNull();
});

test("rupiah formatting follows the locale", () => {
  expect(formatIDR(8451000, "en")).toBe("Rp8,451,000");
  expect(formatIDR(8451000, "id")).toBe("Rp8.451.000");
  expect(formatIDR(0, "en")).toBe("Rp0");
});

test("settings resolve over the defaults", () => {
  expect(resolvePayrollSettings(null)).toEqual(DEFAULT_PAYROLL_SETTINGS);
  expect(resolvePayrollSettings("junk")).toEqual(DEFAULT_PAYROLL_SETTINGS);
  const partial = resolvePayrollSettings({ ptkp: 60000000, jkkPct: 1.74 });
  expect(partial.ptkp).toBe(60000000);
  expect(partial.jkkPct).toBe(1.74);
  expect(partial.jpCap).toBe(DEFAULT_PAYROLL_SETTINGS.jpCap);
});

test("invalid stored values fall back to the defaults", () => {
  const resolved = resolvePayrollSettings({
    ptkp: -5,
    jkkPct: 150,
    kesehatanCap: "12000000",
    taxBrackets: [
      { upTo: 250000000, rate: 15 },
      { upTo: 60000000, rate: 5 },
      { upTo: null, rate: 35 },
    ],
  });
  expect(resolved.ptkp).toBe(DEFAULT_PAYROLL_SETTINGS.ptkp);
  expect(resolved.jkkPct).toBe(DEFAULT_PAYROLL_SETTINGS.jkkPct);
  expect(resolved.kesehatanCap).toBe(DEFAULT_PAYROLL_SETTINGS.kesehatanCap);
  expect(resolved.taxBrackets).toEqual(DEFAULT_PAYROLL_SETTINGS.taxBrackets);
});

test("a valid custom bracket table is kept", () => {
  const resolved = resolvePayrollSettings({
    taxBrackets: [
      { upTo: 100000000, rate: 5 },
      { upTo: null, rate: 20 },
    ],
  });
  expect(resolved.taxBrackets).toEqual([
    { upTo: 100000000, rate: 5 },
    { upTo: null, rate: 20 },
  ]);
});

test("a bracket table without a top bracket is rejected", () => {
  const resolved = resolvePayrollSettings({
    taxBrackets: [{ upTo: 100000000, rate: 5 }],
  });
  expect(resolved.taxBrackets).toEqual(DEFAULT_PAYROLL_SETTINGS.taxBrackets);
});
