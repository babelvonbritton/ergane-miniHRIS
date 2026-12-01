"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import Select from "@/components/Select";
import {
  createPayrollRun,
  type RunFormState,
  type RunFormValues,
} from "./actions";

function FieldError({ code }: { code: string | undefined }) {
  const t = useTranslations("payroll");
  if (!code) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {t(`errors.${code}`)}
    </p>
  );
}

export default function RunForm({
  months,
  years,
  withSalary,
  withoutSalary,
  initialValues,
}: {
  months: { value: string; label: string }[];
  years: string[];
  withSalary: number;
  withoutSalary: number;
  initialValues: RunFormValues;
}) {
  const t = useTranslations("payroll");
  const [state, formAction, isPending] = useActionState<RunFormState, FormData>(
    createPayrollRun,
    { ok: false, errors: {}, values: initialValues },
  );
  const values = state.values;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-4">
      <p className="text-sm text-muted">{t("createRunHint")}</p>
      {withoutSalary > 0 && (
        <p className="text-sm text-muted">
          {t("skipped", { count: withoutSalary })}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="month">{t("month")}</label>
        <Select
          id="month"
          name="month"
          defaultValue={values.month}
          aria-invalid={Boolean(state.errors.month)}
          className={state.errors.month ? "border-danger" : ""}
        >
          <option value="">{t("month")}</option>
          {months.map((month) => (
            <option key={month.value} value={month.value}>
              {month.label}
            </option>
          ))}
        </Select>
        <FieldError code={state.errors.month} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="year">{t("year")}</label>
        <Select
          id="year"
          name="year"
          defaultValue={values.year}
          aria-invalid={Boolean(state.errors.year)}
          className={state.errors.year ? "border-danger" : ""}
        >
          <option value="">{t("year")}</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </Select>
        <FieldError code={state.errors.year} />
      </div>
      {state.errors.form && <FieldError code={state.errors.form} />}
      <div>
        <button
          type="submit"
          disabled={isPending || withSalary === 0}
          className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {t("createRun")}
        </button>
      </div>
    </form>
  );
}
