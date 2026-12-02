import type { PayslipBreakdown } from "./payroll";

// One line of the paycheck: a label and its formatted amount.
// Strong lines (gross, totals, net) render bold in the PDF.
export type PaycheckLine = {
  label: string;
  value: string;
  strong?: boolean;
};

export type PaycheckSection = {
  title: string;
  lines: PaycheckLine[];
};

// Everything the PDF renderer needs, already translated and
// formatted. The header carries the company name only, never a
// person's name; the employee appears as the payslip's subject.
export type PaycheckDocument = {
  fileName: string;
  companyName: string;
  title: string;
  periodLabel: string;
  employeeLine: string;
  sections: PaycheckSection[];
};

// Labels come from the caller (next-intl "payroll" messages), so
// this builder stays locale-free and unit-testable. Server pages
// build the record with this helper from their translator.
export type PaycheckLabels = {
  paycheck: string;
  earnings: string;
  baseSalary: string;
  gross: string;
  pph21: string;
  biayaJabatan: string;
  pensionDeduction: string;
  netMonthly: string;
  annualizedNet: string;
  ptkp: string;
  pkp: string;
  annualTax: string;
  deductions: string;
  kesehatanEmployee: string;
  jhtEmployee: string;
  jpEmployee: string;
  totalEmployee: string;
  net: string;
  employerContributions: string;
  kesehatanEmployer: string;
  jhtEmployer: string;
  jkk: string;
  jkm: string;
  jpEmployer: string;
  totalEmployer: string;
};

export function paycheckLabels(
  t: (key: string) => string,
): PaycheckLabels {
  return {
    paycheck: t("paycheck"),
    earnings: t("earnings"),
    baseSalary: t("baseSalary"),
    gross: t("gross"),
    pph21: t("pph21"),
    biayaJabatan: t("biayaJabatan"),
    pensionDeduction: t("pensionDeduction"),
    netMonthly: t("netMonthly"),
    annualizedNet: t("annualizedNet"),
    ptkp: t("ptkp"),
    pkp: t("pkp"),
    annualTax: t("annualTax"),
    deductions: t("deductions"),
    kesehatanEmployee: t("kesehatanEmployee"),
    jhtEmployee: t("jhtEmployee"),
    jpEmployee: t("jpEmployee"),
    totalEmployee: t("totalEmployee"),
    net: t("net"),
    employerContributions: t("employerContributions"),
    kesehatanEmployer: t("kesehatanEmployer"),
    jhtEmployer: t("jhtEmployer"),
    jkk: t("jkk"),
    jkm: t("jkm"),
    jpEmployer: t("jpEmployer"),
    totalEmployer: t("totalEmployer"),
  };
}

// Maps a stored payslip breakdown onto the sections the payslip
// detail page shows, in the same order.
export function buildPaycheckDocument(args: {
  companyName: string;
  employeeName: string;
  employeeCode: string;
  period: string;
  periodLabel: string;
  breakdown: PayslipBreakdown;
  labels: PaycheckLabels;
  formatAmount: (amount: number) => string;
}): PaycheckDocument {
  const { breakdown: b, labels: l, formatAmount: money } = args;
  return {
    fileName: `paycheck-${args.period}-${args.employeeCode}.pdf`,
    companyName: args.companyName,
    title: l.paycheck,
    periodLabel: args.periodLabel,
    employeeLine: `${args.employeeName} (${args.employeeCode})`,
    sections: [
      {
        title: l.earnings,
        lines: [
          { label: l.baseSalary, value: money(b.earnings.baseSalary) },
          ...b.earnings.allowances.map((item) => ({
            label: item.name,
            value: money(item.amount),
          })),
          { label: l.gross, value: money(b.earnings.gross), strong: true },
        ],
      },
      {
        title: l.pph21,
        lines: [
          { label: l.biayaJabatan, value: money(b.biayaJabatan) },
          { label: l.pensionDeduction, value: money(b.pensionDeduction) },
          { label: l.netMonthly, value: money(b.netMonthly) },
          { label: l.annualizedNet, value: money(b.annualizedNet) },
          { label: l.ptkp, value: money(b.ptkp) },
          { label: l.pkp, value: money(b.pkp) },
          { label: l.annualTax, value: money(b.annualTax) },
          {
            label: l.pph21,
            value: money(b.deductions.pph21),
            strong: true,
          },
        ],
      },
      {
        title: l.deductions,
        lines: [
          { label: l.pph21, value: money(b.deductions.pph21) },
          {
            label: l.kesehatanEmployee,
            value: money(b.deductions.bpjsKesehatanEmployee),
          },
          { label: l.jhtEmployee, value: money(b.deductions.jhtEmployee) },
          { label: l.jpEmployee, value: money(b.deductions.jpEmployee) },
          {
            label: l.totalEmployee,
            value: money(b.deductions.totalEmployee),
            strong: true,
          },
          { label: l.net, value: money(b.net), strong: true },
        ],
      },
      {
        title: l.employerContributions,
        lines: [
          {
            label: l.kesehatanEmployer,
            value: money(b.employer.bpjsKesehatanEmployer),
          },
          { label: l.jhtEmployer, value: money(b.employer.jhtEmployer) },
          { label: l.jkk, value: money(b.employer.jkk) },
          { label: l.jkm, value: money(b.employer.jkm) },
          { label: l.jpEmployer, value: money(b.employer.jpEmployer) },
          {
            label: l.totalEmployer,
            value: money(b.employer.totalEmployer),
            strong: true,
          },
        ],
      },
    ],
  };
}
