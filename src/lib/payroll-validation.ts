// Pure validation for the payroll forms. Errors are codes
// ("required", "invalid", "duplicate"); the form translates
// them, so this module stays free of any locale.
import { parseUtcDate } from "./leave";
import { parsePeriod } from "./payroll";

export type RunFormValues = {
  year: string;
  month: string;
};

export type RunFormErrors = Partial<Record<keyof RunFormValues | "form", string>>;

export function validateRunForm(values: RunFormValues): RunFormErrors {
  const errors: RunFormErrors = {};
  if (!values.year.trim()) errors.year = "required";
  else if (!/^\d{4}$/.test(values.year.trim())) errors.year = "invalid";
  else {
    const year = Number(values.year.trim());
    if (year < 2020 || year > 2100) errors.year = "invalid";
  }
  if (!values.month.trim()) errors.month = "required";
  else if (!/^\d{2}$/.test(values.month.trim())) errors.month = "invalid";
  else if (!parsePeriod(`${values.year.trim()}-${values.month.trim()}`))
    errors.month = "invalid";
  return errors;
}

export type SalaryFormValues = {
  baseSalary: string;
  effectiveFrom: string;
  allowances: { name: string; amount: string }[];
};

export type SalaryFormErrors = Partial<
  Record<"baseSalary" | "effectiveFrom" | "allowances" | "form", string>
>;

export const MAX_SALARY_AMOUNT = 1000000000;

function amountError(value: string): string | null {
  if (!value.trim()) return "required";
  if (!/^\d+$/.test(value.trim())) return "invalid";
  if (Number(value.trim()) > MAX_SALARY_AMOUNT) return "tooLarge";
  return null;
}

export function validateSalaryForm(
  values: SalaryFormValues,
): SalaryFormErrors {
  const errors: SalaryFormErrors = {};
  const base = amountError(values.baseSalary);
  if (base) errors.baseSalary = base;
  else if (Number(values.baseSalary.trim()) <= 0) errors.baseSalary = "invalid";
  if (!values.effectiveFrom) errors.effectiveFrom = "required";
  else if (!parseUtcDate(values.effectiveFrom)) errors.effectiveFrom = "invalid";
  const names = new Set<string>();
  for (const item of values.allowances) {
    const name = item.name.trim();
    if (!name && !item.amount.trim()) continue;
    if (!name) {
      errors.allowances = "nameRequired";
      break;
    }
    if (name.length > 50) {
      errors.allowances = "tooLong";
      break;
    }
    if (names.has(name.toLowerCase())) {
      errors.allowances = "duplicate";
      break;
    }
    names.add(name.toLowerCase());
    const amount = amountError(item.amount);
    if (amount) {
      errors.allowances = amount;
      break;
    }
  }
  return errors;
}

export type SettingsFormValues = {
  ptkp: string;
  biayaJabatanPct: string;
  biayaJabatanCap: string;
  kesehatanCap: string;
  kesehatanEmployeePct: string;
  kesehatanEmployerPct: string;
  jhtEmployeePct: string;
  jhtEmployerPct: string;
  jkkPct: string;
  jkmPct: string;
  jpCap: string;
  jpEmployeePct: string;
  jpEmployerPct: string;
  brackets: { upTo: string; rate: string }[];
};

export type SettingsFormErrors = Partial<
  Record<keyof Omit<SettingsFormValues, "brackets"> | "brackets" | "form", string>
>;

function integerError(value: string, max: number): string | null {
  if (!value.trim()) return "required";
  if (!/^\d+$/.test(value.trim())) return "invalid";
  if (Number(value.trim()) > max) return "tooLarge";
  return null;
}

function rateError(value: string): string | null {
  if (!value.trim()) return "required";
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return "invalid";
  if (Number(value.trim()) > 100) return "tooLarge";
  return null;
}

export function validatePayrollSettingsForm(
  values: SettingsFormValues,
): SettingsFormErrors {
  const errors: SettingsFormErrors = {};
  const integerFields: {
    key: keyof Omit<SettingsFormValues, "brackets">;
    max: number;
  }[] = [
    { key: "ptkp", max: 1000000000 },
    { key: "biayaJabatanCap", max: 100000000 },
    { key: "kesehatanCap", max: 1000000000 },
    { key: "jpCap", max: 1000000000 },
  ];
  for (const field of integerFields) {
    const error = integerError(values[field.key], field.max);
    if (error) errors[field.key] = error;
  }
  const rateFields: (keyof Omit<SettingsFormValues, "brackets">)[] = [
    "biayaJabatanPct",
    "kesehatanEmployeePct",
    "kesehatanEmployerPct",
    "jhtEmployeePct",
    "jhtEmployerPct",
    "jkkPct",
    "jkmPct",
    "jpEmployeePct",
    "jpEmployerPct",
  ];
  for (const key of rateFields) {
    const error = rateError(values[key]);
    if (error) errors[key] = error;
  }
  let lastUpTo = 0;
  values.brackets.forEach((row, index) => {
    const isTop = index === values.brackets.length - 1;
    if (!isTop) {
      const upTo = integerError(row.upTo, 100000000000);
      if (upTo) {
        errors.brackets = upTo;
        return;
      }
      const value = Number(row.upTo.trim());
      if (value <= lastUpTo) {
        errors.brackets = "notIncreasing";
        return;
      }
      lastUpTo = value;
    } else if (row.upTo.trim() !== "") {
      errors.brackets = "topMustBeOpen";
      return;
    }
    const rate = rateError(row.rate);
    if (rate) errors.brackets = rate;
  });
  return errors;
}
