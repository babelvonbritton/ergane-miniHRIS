"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import DatePicker from "@/components/DatePicker";
import {
  saveSalary,
  type SalaryFormState,
  type SalaryFormValues,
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

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";

export default function SalaryForm({
  employeeId,
  initialValues,
}: {
  employeeId: string;
  initialValues: SalaryFormValues;
}) {
  const t = useTranslations("payroll");
  const [rows, setRows] = useState(
    initialValues.allowances.length > 0
      ? initialValues.allowances
      : [{ name: "", amount: "" }],
  );
  const save = saveSalary.bind(null, employeeId);
  const [state, formAction, isPending] = useActionState<
    SalaryFormState,
    FormData
  >(save, { ok: false, errors: {}, values: initialValues });
  // The allowance rows are local editing state, so they do not follow
  // the saved values on their own: after a save, show what the server
  // accepted instead of the stale rows.
  const [prevAllowances, setPrevAllowances] = useState(
    state.values.allowances,
  );
  if (state.values.allowances !== prevAllowances) {
    setPrevAllowances(state.values.allowances);
    setRows(
      state.values.allowances.length > 0
        ? state.values.allowances
        : [{ name: "", amount: "" }],
    );
  }
  const values = state.values;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-4">
      {state.ok && (
        <p role="status" className="text-sm text-muted">
          {t("saved")}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="baseSalary">{t("baseSalary")}</label>
        <input
          id="baseSalary"
          name="baseSalary"
          inputMode="numeric"
          defaultValue={values.baseSalary}
          aria-invalid={Boolean(state.errors.baseSalary)}
          className={inputClass}
        />
        <FieldError code={state.errors.baseSalary} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="effectiveFrom">{t("effectiveFrom")}</label>
        <DatePicker
          id="effectiveFrom"
          name="effectiveFrom"
          defaultValue={values.effectiveFrom}
          ariaInvalid={state.errors.effectiveFrom ? true : undefined}
          describedBy={
            state.errors.effectiveFrom ? "effectiveFrom-error" : undefined
          }
        />
        <span id="effectiveFrom-error">
          <FieldError code={state.errors.effectiveFrom} />
        </span>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium">{t("allowances")}</legend>
        {rows.map((row, index) => (
          <div key={index} className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <label
                htmlFor={`allowanceName_${index}`}
                className="text-sm text-muted"
              >
                {t("allowanceName")}
              </label>
              <input
                id={`allowanceName_${index}`}
                name={`allowanceName_${index}`}
                value={row.name}
                onChange={(event) =>
                  setRows(
                    rows.map((candidate, candidateIndex) =>
                      candidateIndex === index
                        ? { ...candidate, name: event.target.value }
                        : candidate,
                    ),
                  )
                }
                aria-invalid={Boolean(state.errors.allowances)}
                className={inputClass}
              />
            </div>
            <div className="flex w-32 flex-col gap-1">
              <label
                htmlFor={`allowanceAmount_${index}`}
                className="text-sm text-muted"
              >
                {t("allowanceAmount")}
              </label>
              <input
                id={`allowanceAmount_${index}`}
                name={`allowanceAmount_${index}`}
                inputMode="numeric"
                value={row.amount}
                onChange={(event) =>
                  setRows(
                    rows.map((candidate, candidateIndex) =>
                      candidateIndex === index
                        ? { ...candidate, amount: event.target.value }
                        : candidate,
                    ),
                  )
                }
                aria-invalid={Boolean(state.errors.allowances)}
                className={inputClass}
              />
            </div>
            <button
              type="button"
              disabled={rows.length <= 1}
              onClick={() =>
                setRows(rows.filter((_, candidate) => candidate !== index))
              }
              className="shrink-0 rounded-full border border-border px-3 py-2 text-sm hover:bg-border/50 disabled:opacity-40 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              {t("removeAllowance")}
            </button>
          </div>
        ))}
        <FieldError code={state.errors.allowances} />
        <div>
          <button
            type="button"
            onClick={() => setRows([...rows, { name: "", amount: "" }])}
            className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("addAllowance")}
          </button>
        </div>
      </fieldset>
      {state.errors.form && <FieldError code={state.errors.form} />}
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {t("saveSalary")}
        </button>
      </div>
    </form>
  );
}
