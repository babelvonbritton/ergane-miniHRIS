// Pure payroll math: Indonesian PPh 21 and BPJS, in integer
// rupiah. Nothing here touches the database or the UI, so every
// number is testable with a hand-worked payslip.
//
// Method, in full: the monthly PPh 21 is the progressive annual
// tax (UU HPP brackets) on the annualised net income, divided by
// 12. It is NOT the TER effective-average-rate method of PMK
// 168/2023: the progressive method shows its working on the
// payslip and matches the annual reconciliation, while TER needs
// a PTKP-category table the app does not track.
//   gross = base salary + all allowances (the BPJS wage base is
//   base salary + fixed allowances; every allowance here is
//   treated as fixed)
//   biaya jabatan = 5% of gross, capped at Rp500.000/month
//   pension deduction = employee JHT (2%) + employee JP (1%,
//   on the capped wage). The employee BPJS Kesehatan share is
//   NOT a PPh 21 deduction: only the pension contributions are.
//   net monthly = gross - biaya jabatan - pension deduction
//   annualised net = net monthly x 12
//   PKP = max(0, annualised net - PTKP); PTKP is a single
//   company-wide figure (TK/0, Rp54.000.000) because the app
//   does not track marital status or dependents.
//   annual tax = progressive brackets on PKP
//   monthly PPh 21 = annual tax / 12
// Every amount is rounded to the nearest rupiah where it is
// computed. Employer BPJS shares are a company cost: they are
// shown on the payslip for transparency but never deducted
// from the employee's net.

export type Allowance = {
  name: string;
  amount: number;
};

export type TaxBracket = {
  // Annual PKP ceiling for this bracket; null is the top bracket.
  upTo: number | null;
  rate: number;
};

export type PayrollSettings = {
  ptkp: number;
  biayaJabatanPct: number;
  biayaJabatanCap: number;
  kesehatanCap: number;
  kesehatanEmployeePct: number;
  kesehatanEmployerPct: number;
  jhtEmployeePct: number;
  jhtEmployerPct: number;
  jkkPct: number;
  jkmPct: number;
  jpCap: number;
  jpEmployeePct: number;
  jpEmployerPct: number;
  taxBrackets: TaxBracket[];
};

// Standard published defaults, December 2026. The JP cap moves
// every March (PP 45/2015 art. 29, by the previous year's GDP
// growth): Rp11.086.300 from 1 March 2026 (SE B/1226/022026),
// Rp10.547.400 before that. JKK is 0,24%-1,74% by risk level;
// 0,54% (level II) is the default until the company sets its own.
export const DEFAULT_PAYROLL_SETTINGS: PayrollSettings = {
  ptkp: 54000000,
  biayaJabatanPct: 5,
  biayaJabatanCap: 500000,
  kesehatanCap: 12000000,
  kesehatanEmployeePct: 1,
  kesehatanEmployerPct: 4,
  jhtEmployeePct: 2,
  jhtEmployerPct: 3.7,
  jkkPct: 0.54,
  jkmPct: 0.3,
  jpCap: 11086300,
  jpEmployeePct: 1,
  jpEmployerPct: 2,
  taxBrackets: [
    { upTo: 60000000, rate: 5 },
    { upTo: 250000000, rate: 15 },
    { upTo: 500000000, rate: 25 },
    { upTo: 5000000000, rate: 30 },
    { upTo: null, rate: 35 },
  ],
};

export type PayslipBreakdown = {
  earnings: {
    baseSalary: number;
    allowances: Allowance[];
    gross: number;
  };
  biayaJabatan: number;
  pensionDeduction: number;
  netMonthly: number;
  annualizedNet: number;
  ptkp: number;
  pkp: number;
  annualTax: number;
  deductions: {
    pph21: number;
    bpjsKesehatanEmployee: number;
    jhtEmployee: number;
    jpEmployee: number;
    totalEmployee: number;
  };
  employer: {
    bpjsKesehatanEmployer: number;
    jhtEmployer: number;
    jkk: number;
    jkm: number;
    jpEmployer: number;
    totalEmployer: number;
  };
  net: number;
};

function round(value: number): number {
  return Math.round(value);
}

function annualTaxFor(pkp: number, brackets: TaxBracket[]): number {
  let remaining = pkp;
  let lower = 0;
  let tax = 0;
  for (const bracket of brackets) {
    if (remaining <= 0) break;
    const slice =
      bracket.upTo === null ? remaining : Math.min(remaining, bracket.upTo - lower);
    if (slice > 0) tax += (slice * bracket.rate) / 100;
    if (bracket.upTo !== null) lower = bracket.upTo;
    remaining -= slice;
  }
  return round(tax);
}

export function computePayslip(
  salary: { baseSalary: number; allowances: Allowance[] },
  settings: PayrollSettings,
): PayslipBreakdown {
  const gross =
    salary.baseSalary +
    salary.allowances.reduce((sum, item) => sum + item.amount, 0);
  const kesehatanBase = Math.min(gross, settings.kesehatanCap);
  const jpBase = Math.min(gross, settings.jpCap);
  const bpjsKesehatanEmployee = round(
    (kesehatanBase * settings.kesehatanEmployeePct) / 100,
  );
  const bpjsKesehatanEmployer = round(
    (kesehatanBase * settings.kesehatanEmployerPct) / 100,
  );
  const jhtEmployee = round((gross * settings.jhtEmployeePct) / 100);
  const jhtEmployer = round((gross * settings.jhtEmployerPct) / 100);
  const jpEmployee = round((jpBase * settings.jpEmployeePct) / 100);
  const jpEmployer = round((jpBase * settings.jpEmployerPct) / 100);
  const jkk = round((gross * settings.jkkPct) / 100);
  const jkm = round((gross * settings.jkmPct) / 100);
  const biayaJabatan = Math.min(
    round((gross * settings.biayaJabatanPct) / 100),
    settings.biayaJabatanCap,
  );
  const pensionDeduction = jhtEmployee + jpEmployee;
  const netMonthly = gross - biayaJabatan - pensionDeduction;
  const annualizedNet = netMonthly * 12;
  const pkp = Math.max(0, annualizedNet - settings.ptkp);
  const annualTax = annualTaxFor(pkp, settings.taxBrackets);
  const pph21 = round(annualTax / 12);
  const totalEmployee =
    pph21 + bpjsKesehatanEmployee + jhtEmployee + jpEmployee;
  const totalEmployer =
    bpjsKesehatanEmployer + jhtEmployer + jkk + jkm + jpEmployer;
  return {
    earnings: {
      baseSalary: salary.baseSalary,
      allowances: salary.allowances,
      gross,
    },
    biayaJabatan,
    pensionDeduction,
    netMonthly,
    annualizedNet,
    ptkp: settings.ptkp,
    pkp,
    annualTax,
    deductions: {
      pph21,
      bpjsKesehatanEmployee,
      jhtEmployee,
      jpEmployee,
      totalEmployee,
    },
    employer: {
      bpjsKesehatanEmployer,
      jhtEmployer,
      jkk,
      jkm,
      jpEmployer,
      totalEmployer,
    },
    net: gross - totalEmployee,
  };
}

// A period is a "YYYY-MM" string; it sorts correctly as text.
export function periodString(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parsePeriod(period: string): {
  year: number;
  month: number;
} | null {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

// "December 2026" in the page locale; falls back to the raw
// period when it does not parse.
export function formatPeriod(period: string, locale: string): string {
  const parsed = parsePeriod(period);
  if (!parsed) return period;
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(parsed.year, parsed.month - 1, 1)));
}

// The last day of the period month (UTC midnight): a salary whose
// effective date is on or before it applies to the run.
export function periodEnd(period: string): Date | null {
  const parsed = parsePeriod(period);
  if (!parsed) return null;
  return new Date(Date.UTC(parsed.year, parsed.month, 0));
}

export function formatIDR(amount: number, locale: string): string {
  return `Rp${new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).format(amount)}`;
}

// Stored settings are merged over the defaults, field by field,
// so a partial or damaged record still yields a usable formula.
// Anything that is not a finite number in range is ignored.
export function resolvePayrollSettings(raw: unknown): PayrollSettings {
  const settings: PayrollSettings = {
    ...DEFAULT_PAYROLL_SETTINGS,
    taxBrackets: DEFAULT_PAYROLL_SETTINGS.taxBrackets.map((bracket) => ({
      ...bracket,
    })),
  };
  if (typeof raw !== "object" || raw === null) return settings;
  const input = raw as Record<string, unknown>;
  const number = (key: string, min: number, max: number): number | null => {
    const value = input[key];
    return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max
      ? value
      : null;
  };
  const ptkp = number("ptkp", 0, 1000000000);
  if (ptkp !== null) settings.ptkp = Math.round(ptkp);
  const biayaJabatanPct = number("biayaJabatanPct", 0, 100);
  if (biayaJabatanPct !== null) settings.biayaJabatanPct = biayaJabatanPct;
  const biayaJabatanCap = number("biayaJabatanCap", 0, 100000000);
  if (biayaJabatanCap !== null)
    settings.biayaJabatanCap = Math.round(biayaJabatanCap);
  const kesehatanCap = number("kesehatanCap", 0, 1000000000);
  if (kesehatanCap !== null) settings.kesehatanCap = Math.round(kesehatanCap);
  const kesehatanEmployeePct = number("kesehatanEmployeePct", 0, 100);
  if (kesehatanEmployeePct !== null)
    settings.kesehatanEmployeePct = kesehatanEmployeePct;
  const kesehatanEmployerPct = number("kesehatanEmployerPct", 0, 100);
  if (kesehatanEmployerPct !== null)
    settings.kesehatanEmployerPct = kesehatanEmployerPct;
  const jhtEmployeePct = number("jhtEmployeePct", 0, 100);
  if (jhtEmployeePct !== null) settings.jhtEmployeePct = jhtEmployeePct;
  const jhtEmployerPct = number("jhtEmployerPct", 0, 100);
  if (jhtEmployerPct !== null) settings.jhtEmployerPct = jhtEmployerPct;
  const jkkPct = number("jkkPct", 0, 100);
  if (jkkPct !== null) settings.jkkPct = jkkPct;
  const jkmPct = number("jkmPct", 0, 100);
  if (jkmPct !== null) settings.jkmPct = jkmPct;
  const jpCap = number("jpCap", 0, 1000000000);
  if (jpCap !== null) settings.jpCap = Math.round(jpCap);
  const jpEmployeePct = number("jpEmployeePct", 0, 100);
  if (jpEmployeePct !== null) settings.jpEmployeePct = jpEmployeePct;
  const jpEmployerPct = number("jpEmployerPct", 0, 100);
  if (jpEmployerPct !== null) settings.jpEmployerPct = jpEmployerPct;
  if (Array.isArray(input.taxBrackets)) {
    const brackets: TaxBracket[] = [];
    let lastUpTo = 0;
    let seenTop = false;
    let valid = true;
    for (const entry of input.taxBrackets) {
      if (typeof entry !== "object" || entry === null || seenTop) {
        valid = false;
        break;
      }
      const row = entry as Record<string, unknown>;
      const rate = row.rate;
      const upTo = row.upTo;
      if (
        typeof rate !== "number" ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        rate > 100
      ) {
        valid = false;
        break;
      }
      if (upTo === null) {
        brackets.push({ upTo: null, rate });
        seenTop = true;
      } else if (
        typeof upTo === "number" &&
        Number.isFinite(upTo) &&
        upTo > lastUpTo
      ) {
        brackets.push({ upTo: Math.round(upTo), rate });
        lastUpTo = upTo;
      } else {
        valid = false;
        break;
      }
    }
    if (valid && brackets.length > 0 && seenTop) {
      settings.taxBrackets = brackets;
    }
  }
  return settings;
}
