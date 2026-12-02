import { describe, expect, it } from "vitest";
import {
  buildPaycheckDocument,
  type PaycheckLabels,
} from "../src/lib/paycheck";
import type { PayslipBreakdown } from "../src/lib/payroll";

const labels: PaycheckLabels = {
  paycheck: "Paycheck",
  earnings: "Earnings",
  baseSalary: "Base salary",
  gross: "Gross",
  pph21: "PPh 21",
  biayaJabatan: "Biaya jabatan",
  pensionDeduction: "Pension deduction",
  netMonthly: "Net monthly",
  annualizedNet: "Annualized net",
  ptkp: "PTKP",
  pkp: "PKP",
  annualTax: "Annual tax",
  deductions: "Deductions",
  kesehatanEmployee: "BPJS Kesehatan (employee)",
  jhtEmployee: "JHT (employee)",
  jpEmployee: "JP (employee)",
  totalEmployee: "Total deductions",
  net: "Net pay",
  employerContributions: "Employer contributions",
  kesehatanEmployer: "BPJS Kesehatan (employer)",
  jhtEmployer: "JHT (employer)",
  jkk: "JKK",
  jkm: "JKM",
  jpEmployer: "JP (employer)",
  totalEmployer: "Total employer",
};

const breakdown: PayslipBreakdown = {
  earnings: {
    baseSalary: 8000000,
    allowances: [
      { name: "Transport", amount: 1000000 },
      { name: "Meal", amount: 500000 },
    ],
    gross: 9500000,
  },
  biayaJabatan: 475000,
  pensionDeduction: 285000,
  netMonthly: 8740000,
  annualizedNet: 104880000,
  ptkp: 54000000,
  pkp: 50880000,
  annualTax: 2944000,
  deductions: {
    pph21: 245333,
    bpjsKesehatanEmployee: 95000,
    jhtEmployee: 190000,
    jpEmployee: 95000,
    totalEmployee: 625333,
  },
  employer: {
    bpjsKesehatanEmployer: 380000,
    jhtEmployer: 351500,
    jkk: 51300,
    jkm: 28500,
    jpEmployer: 190000,
    totalEmployer: 1001300,
  },
  net: 8874667,
};

function build() {
  return buildPaycheckDocument({
    companyName: "PT Contoh Sejahtera",
    employeeName: "Andi Pratama",
    employeeCode: "EMP-001",
    period: "2026-12",
    periodLabel: "December 2026",
    breakdown,
    labels,
    formatAmount: (amount) => `Rp${amount}`,
  });
}

describe("buildPaycheckDocument", () => {
  it("names the file paycheck-<period>-<code>.pdf", () => {
    expect(build().fileName).toBe("paycheck-2026-12-EMP-001.pdf");
  });

  it("puts the company in the header and the employee as the subject", () => {
    const doc = build();
    expect(doc.companyName).toBe("PT Contoh Sejahtera");
    expect(doc.title).toBe("Paycheck");
    expect(doc.periodLabel).toBe("December 2026");
    expect(doc.employeeLine).toBe("Andi Pratama (EMP-001)");
  });

  it("lists earnings with itemized allowances and a strong gross", () => {
    const [earnings] = build().sections;
    expect(earnings.title).toBe("Earnings");
    expect(earnings.lines).toEqual([
      { label: "Base salary", value: "Rp8000000" },
      { label: "Transport", value: "Rp1000000" },
      { label: "Meal", value: "Rp500000" },
      { label: "Gross", value: "Rp9500000", strong: true },
    ]);
  });

  it("covers the PPh 21, deductions, and employer sections in order", () => {
    const doc = build();
    expect(doc.sections.map((section) => section.title)).toEqual([
      "Earnings",
      "PPh 21",
      "Deductions",
      "Employer contributions",
    ]);
    const deductions = doc.sections[2];
    expect(deductions.lines.at(-1)).toEqual({
      label: "Net pay",
      value: "Rp8874667",
      strong: true,
    });
    expect(deductions.lines).toContainEqual({
      label: "BPJS Kesehatan (employee)",
      value: "Rp95000",
    });
    const employer = doc.sections[3];
    expect(employer.lines.at(-1)).toEqual({
      label: "Total employer",
      value: "Rp1001300",
      strong: true,
    });
  });
});
