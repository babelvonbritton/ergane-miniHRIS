"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth-helpers";
import { parseUtcDate } from "@/lib/leave";
import {
  computePayslip,
  periodEnd,
  periodString,
  type PayrollSettings,
} from "@/lib/payroll";
import {
  validatePayrollSettingsForm,
  validateRunForm,
  validateSalaryForm,
  type RunFormValues,
  type SalaryFormValues,
  type SettingsFormValues,
} from "@/lib/payroll-validation";
import { logError } from "@/lib/error-log";
import { createPrismaClient } from "@/lib/prisma";
import { isUniqueConstraintError } from "@/lib/prisma-errors";
import {
  PrismaAuditLogRepository,
  PrismaCompanyRepository,
  PrismaErrorLogRepository,
  PrismaEmployeeRepository,
  PrismaPayrollRepository,
  PrismaSalaryRepository,
} from "@/lib/prisma-repositories";
import { RecordNotFoundError } from "@/lib/repositories";
import type { NewPayslip, SalaryRecord } from "@/lib/repositories";

export type {
  RunFormValues,
  SalaryFormValues,
  SettingsFormValues,
} from "@/lib/payroll-validation";
import { enterTenantContext } from "@/lib/tenant-context";

function stores() {
  const client = createPrismaClient();
  return {
    client,
    company: new PrismaCompanyRepository(client),
    employees: new PrismaEmployeeRepository(client),
    salaries: new PrismaSalaryRepository(client),
    payroll: new PrismaPayrollRepository(client),
    audit: new PrismaAuditLogRepository(client),
    errorLog: new PrismaErrorLogRepository(client),
  };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export type RunFormState = {
  ok: boolean;
  errors: Partial<Record<keyof RunFormValues | "form", string>>;
  values: RunFormValues;
};

function readRunValues(formData: FormData): RunFormValues {
  return {
    year: text(formData, "year"),
    month: text(formData, "month"),
  };
}

export async function createPayrollRun(
  prevState: RunFormState,
  formData: FormData,
): Promise<RunFormState> {
  const { userId, companyId } = await requirePermission("payroll.runs.create");
  enterTenantContext({ userId, companyId });
  const values = readRunValues(formData);
  const errors = validateRunForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const period = periodString(
    Number(values.year.trim()),
    Number(values.month.trim()),
  );
  const end = periodEnd(period) as Date;
  const { client, company, employees, salaries, payroll, errorLog } = stores();
  if (await payroll.findRunByPeriod(companyId, period)) {
    return { ok: false, errors: { form: "duplicate" }, values };
  }
  const settings = await company.findPayrollSettings(companyId);
  const { items: active } = await employees.listByCompany(companyId, {
    status: "ACTIVE",
  });
  const salaryRows = await salaries.listByCompany(companyId);
  const byEmployee = new Map(
    salaryRows.map((row) => [row.employeeId, row]),
  );
  const payslips: NewPayslip[] = [];
  const skipped: string[] = [];
  for (const employee of active) {
    const salary = byEmployee.get(employee.id);
    if (!salary || salary.effectiveFrom > end) {
      skipped.push(employee.fullName);
      continue;
    }
    const result = computePayslip(
      { baseSalary: salary.baseSalary, allowances: salary.allowances },
      settings,
    );
    payslips.push({
      employeeId: employee.id,
      gross: result.earnings.gross,
      pph21: result.deductions.pph21,
      bpjsKesehatan: result.deductions.bpjsKesehatanEmployee,
      bpjsKetenagakerjaan:
        result.deductions.jhtEmployee + result.deductions.jpEmployee,
      net: result.net,
      breakdown: result,
    });
  }
  if (payslips.length === 0) {
    return { ok: false, errors: { form: "noSalaries" }, values };
  }
  // The run and its audit row land in one transaction, so a
  // failed audit never leaves a run with no trail. The unique
  // index on (companyId, period) is the enforcement when two
  // creates for the same period race: the loser gets the
  // friendly duplicate error instead of a crash.
  let run;
  try {
    run = await client.$transaction(async (tx) => {
      const txPayroll = new PrismaPayrollRepository(tx);
      const txAudit = new PrismaAuditLogRepository(tx);
      const created = await txPayroll.createRun(
        companyId,
        period,
        userId,
        payslips,
      );
      await txAudit.write({
        actorId: userId,
        companyId,
        action: "payrollRun.create",
        entity: "PayrollRun",
        entityId: created.id,
        after: {
          period: created.period,
          payslipCount: created.payslipCount,
          totalGross: created.totalGross,
          totalNet: created.totalNet,
          skipped,
        },
      });
      return created;
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) {
      await logError(errorLog, { context: "payroll.createRun", error });
      throw error;
    }
    return { ok: false, errors: { form: "duplicate" }, values };
  }
  redirect(`/app/payroll/${run.id}`);
}

export async function finalizePayrollRun(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const { userId, companyId } = await requirePermission("payroll.runs.finalize");
  enterTenantContext({ userId, companyId });
  const { payroll, audit } = stores();
  const before = await payroll.findRunById(id, companyId);
  if (!before) return { ok: false, error: "notFound" };
  if (before.status !== "DRAFT") return { ok: false, error: "notDraft" };
  if (before.payslipCount === 0) return { ok: false, error: "empty" };
  const updated = await payroll.finalizeRun(id, companyId, userId);
  await audit.write({
    actorId: userId,
    companyId,
    action: "payrollRun.finalize",
    entity: "PayrollRun",
    entityId: updated.id,
    before: { period: before.period, status: before.status },
    after: { period: updated.period, status: updated.status },
  });
  revalidatePath(`/app/payroll/${id}`);
  revalidatePath("/app/payroll");
  return { ok: true };
}

export type SalaryFormState = {
  ok: boolean;
  errors: Partial<
    Record<"baseSalary" | "effectiveFrom" | "allowances" | "form", string>
  >;
  values: SalaryFormValues;
};

function readSalaryValues(formData: FormData): SalaryFormValues {
  const allowances: { name: string; amount: string }[] = [];
  const indices = new Set<number>();
  for (const key of formData.keys()) {
    const match = /^allowanceName_(\d+)$/.exec(key);
    if (match) indices.add(Number(match[1]));
  }
  for (const index of [...indices].sort((a, b) => a - b)) {
    allowances.push({
      name: text(formData, `allowanceName_${index}`),
      amount: text(formData, `allowanceAmount_${index}`),
    });
  }
  return {
    baseSalary: text(formData, "baseSalary"),
    effectiveFrom: text(formData, "effectiveFrom"),
    allowances,
  };
}

function auditSalary(record: SalaryRecord | null) {
  if (!record) return null;
  return {
    employeeCode: record.employeeCode,
    employeeName: record.employeeName,
    baseSalary: record.baseSalary,
    allowances: record.allowances,
    effectiveFrom: record.effectiveFrom.toISOString(),
  };
}

export async function saveSalary(
  employeeId: string,
  prevState: SalaryFormState,
  formData: FormData,
): Promise<SalaryFormState> {
  const { userId, companyId } = await requirePermission("payroll.salaries.edit");
  enterTenantContext({ userId, companyId });
  const values = readSalaryValues(formData);
  const errors = validateSalaryForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { salaries, audit, errorLog } = stores();
  const before = await salaries.findByEmployee(employeeId, companyId);
  const allowances = values.allowances
    .filter((item) => item.name.trim() || item.amount.trim())
    .map((item) => ({
      name: item.name.trim(),
      amount: Number(item.amount.trim()),
    }));
  try {
    const saved = await salaries.upsert(employeeId, companyId, {
      baseSalary: Number(values.baseSalary.trim()),
      allowances,
      effectiveFrom: parseUtcDate(values.effectiveFrom) as Date,
    });
    await audit.write({
      actorId: userId,
      companyId,
      action: "salary.upsert",
      entity: "EmployeeSalary",
      entityId: employeeId,
      before: auditSalary(before),
      after: auditSalary(saved),
    });
    revalidatePath("/app/payroll/salaries");
    return {
      ok: true,
      errors: {},
      values: {
        baseSalary: String(saved.baseSalary),
        effectiveFrom: values.effectiveFrom,
        allowances: saved.allowances.map((item) => ({
          name: item.name,
          amount: String(item.amount),
        })),
      },
    };
  } catch (error) {
    if (error instanceof RecordNotFoundError) {
      return { ok: false, errors: { form: "notFound" }, values };
    }
    await logError(errorLog, { context: "payroll.saveSalary", error });
    throw error;
  }
}

export type SettingsFormState = {
  ok: boolean;
  errors: Partial<
    Record<
      keyof Omit<SettingsFormValues, "brackets"> | "brackets" | "form",
      string
    >
  >;
  values: SettingsFormValues;
};

function readSettingsValues(formData: FormData): SettingsFormValues {
  const brackets: { upTo: string; rate: string }[] = [];
  for (let index = 0; index < 5; index++) {
    brackets.push({
      upTo: text(formData, `bracketUpTo_${index}`),
      rate: text(formData, `bracketRate_${index}`),
    });
  }
  return {
    ptkp: text(formData, "ptkp"),
    biayaJabatanPct: text(formData, "biayaJabatanPct"),
    biayaJabatanCap: text(formData, "biayaJabatanCap"),
    kesehatanCap: text(formData, "kesehatanCap"),
    kesehatanEmployeePct: text(formData, "kesehatanEmployeePct"),
    kesehatanEmployerPct: text(formData, "kesehatanEmployerPct"),
    jhtEmployeePct: text(formData, "jhtEmployeePct"),
    jhtEmployerPct: text(formData, "jhtEmployerPct"),
    jkkPct: text(formData, "jkkPct"),
    jkmPct: text(formData, "jkmPct"),
    jpCap: text(formData, "jpCap"),
    jpEmployeePct: text(formData, "jpEmployeePct"),
    jpEmployerPct: text(formData, "jpEmployerPct"),
    brackets,
  };
}

export async function savePayrollSettings(
  prevState: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const { userId, companyId } = await requirePermission("payroll.settings.edit");
  enterTenantContext({ userId, companyId });
  const values = readSettingsValues(formData);
  const errors = validatePayrollSettingsForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { company, audit } = stores();
  const before = await company.findPayrollSettings(companyId);
  const settings: PayrollSettings = {
    ptkp: Number(values.ptkp.trim()),
    biayaJabatanPct: Number(values.biayaJabatanPct.trim()),
    biayaJabatanCap: Number(values.biayaJabatanCap.trim()),
    kesehatanCap: Number(values.kesehatanCap.trim()),
    kesehatanEmployeePct: Number(values.kesehatanEmployeePct.trim()),
    kesehatanEmployerPct: Number(values.kesehatanEmployerPct.trim()),
    jhtEmployeePct: Number(values.jhtEmployeePct.trim()),
    jhtEmployerPct: Number(values.jhtEmployerPct.trim()),
    jkkPct: Number(values.jkkPct.trim()),
    jkmPct: Number(values.jkmPct.trim()),
    jpCap: Number(values.jpCap.trim()),
    jpEmployeePct: Number(values.jpEmployeePct.trim()),
    jpEmployerPct: Number(values.jpEmployerPct.trim()),
    taxBrackets: values.brackets.map((row, index) => ({
      upTo:
        index === values.brackets.length - 1
          ? null
          : Number(row.upTo.trim()),
      rate: Number(row.rate.trim()),
    })),
  };
  await company.updatePayrollSettings(companyId, settings);
  await audit.write({
    actorId: userId,
    companyId,
    action: "payrollSettings.update",
    entity: "Company",
    entityId: companyId,
    before: before as unknown as import("@/generated/client").Prisma.InputJsonValue,
    after: settings as unknown as import("@/generated/client").Prisma.InputJsonValue,
  });
  revalidatePath("/app/payroll/settings");
  return { ok: true, errors: {}, values };
}
