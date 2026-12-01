import { test, expect } from "vitest";
import {
  validatePayrollSettingsForm,
  validateRunForm,
  validateSalaryForm,
} from "../src/lib/payroll-validation";

test("run form requires a valid month and year", () => {
  expect(validateRunForm({ year: "", month: "" })).toEqual({
    year: "required",
    month: "required",
  });
  expect(validateRunForm({ year: "26", month: "12" })).toEqual({
    year: "invalid",
    month: "invalid",
  });
  expect(validateRunForm({ year: "1999", month: "12" })).toEqual({
    year: "invalid",
  });
  expect(validateRunForm({ year: "2026", month: "13" })).toEqual({
    month: "invalid",
  });
  expect(validateRunForm({ year: "2026", month: "12" })).toEqual({});
});

test("salary form requires a positive base salary and a valid date", () => {
  expect(
    validateSalaryForm({ baseSalary: "", effectiveFrom: "", allowances: [] }),
  ).toEqual({ baseSalary: "required", effectiveFrom: "required" });
  expect(
    validateSalaryForm({
      baseSalary: "abc",
      effectiveFrom: "2026-02-30",
      allowances: [],
    }),
  ).toEqual({ baseSalary: "invalid", effectiveFrom: "invalid" });
  expect(
    validateSalaryForm({
      baseSalary: "0",
      effectiveFrom: "2026-01-01",
      allowances: [],
    }),
  ).toEqual({ baseSalary: "invalid" });
  expect(
    validateSalaryForm({
      baseSalary: "1000000001",
      effectiveFrom: "2026-01-01",
      allowances: [],
    }),
  ).toEqual({ baseSalary: "tooLarge" });
  expect(
    validateSalaryForm({
      baseSalary: "8000000",
      effectiveFrom: "2026-01-01",
      allowances: [],
    }),
  ).toEqual({});
});

test("allowance rows need names, amounts and no duplicates", () => {
  const base = { baseSalary: "8000000", effectiveFrom: "2026-01-01" };
  expect(
    validateSalaryForm({
      ...base,
      allowances: [{ name: "", amount: "1000000" }],
    }),
  ).toEqual({ allowances: "nameRequired" });
  expect(
    validateSalaryForm({
      ...base,
      allowances: [{ name: "Transport", amount: "" }],
    }),
  ).toEqual({ allowances: "required" });
  expect(
    validateSalaryForm({
      ...base,
      allowances: [
        { name: "Transport", amount: "1000000" },
        { name: "transport", amount: "500000" },
      ],
    }),
  ).toEqual({ allowances: "duplicate" });
  expect(
    validateSalaryForm({
      ...base,
      allowances: [{ name: "x".repeat(51), amount: "1000000" }],
    }),
  ).toEqual({ allowances: "tooLong" });
  expect(
    validateSalaryForm({
      ...base,
      allowances: [
        { name: "Transport", amount: "1000000" },
        { name: "", amount: "" },
      ],
    }),
  ).toEqual({});
});

function validSettings() {
  return {
    ptkp: "54000000",
    biayaJabatanPct: "5",
    biayaJabatanCap: "500000",
    kesehatanCap: "12000000",
    kesehatanEmployeePct: "1",
    kesehatanEmployerPct: "4",
    jhtEmployeePct: "2",
    jhtEmployerPct: "3.7",
    jkkPct: "0.54",
    jkmPct: "0.3",
    jpCap: "11086300",
    jpEmployeePct: "1",
    jpEmployerPct: "2",
    brackets: [
      { upTo: "60000000", rate: "5" },
      { upTo: "250000000", rate: "15" },
      { upTo: "500000000", rate: "25" },
      { upTo: "5000000000", rate: "30" },
      { upTo: "", rate: "35" },
    ],
  };
}

test("settings form accepts the defaults", () => {
  expect(validatePayrollSettingsForm(validSettings())).toEqual({});
});

test("settings form rejects bad amounts and rates", () => {
  const values = validSettings();
  values.ptkp = "";
  values.jkkPct = "101";
  values.jhtEmployerPct = "3.755";
  expect(validatePayrollSettingsForm(values)).toEqual({
    ptkp: "required",
    jkkPct: "tooLarge",
    jhtEmployerPct: "invalid",
  });
});

test("settings form rejects a bracket table that does not increase", () => {
  const values = validSettings();
  values.brackets[1].upTo = "50000000";
  expect(validatePayrollSettingsForm(values)).toEqual({
    brackets: "notIncreasing",
  });
});

test("settings form rejects a closed top bracket", () => {
  const values = validSettings();
  values.brackets[4].upTo = "9999999999";
  expect(validatePayrollSettingsForm(values)).toEqual({
    brackets: "topMustBeOpen",
  });
});
