"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  savePayrollSettings,
  type SettingsFormState,
  type SettingsFormValues,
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

function Field({
  id,
  name,
  label,
  value,
  error,
  decimal,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  error: string | undefined;
  decimal?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        inputMode={decimal ? "decimal" : "numeric"}
        defaultValue={value}
        aria-invalid={Boolean(error)}
        className={inputClass}
      />
      <FieldError code={error} />
    </div>
  );
}

export default function SettingsForm({
  initialValues,
}: {
  initialValues: SettingsFormValues;
}) {
  const t = useTranslations("payroll");
  const [state, formAction, isPending] = useActionState<
    SettingsFormState,
    FormData
  >(savePayrollSettings, { ok: false, errors: {}, values: initialValues });
  const values = state.values;
  const errors = state.errors;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-4">
      <p className="text-sm text-muted">{t("settingsIntro")}</p>
      {state.ok && (
        <p role="status" className="text-sm text-muted">
          {t("saved")}
        </p>
      )}
      <Field
        id="ptkp"
        name="ptkp"
        label={t("ptkp")}
        value={values.ptkp}
        error={errors.ptkp}
      />
      <Field
        id="biayaJabatanPct"
        name="biayaJabatanPct"
        label={t("biayaJabatanPct")}
        value={values.biayaJabatanPct}
        error={errors.biayaJabatanPct}
        decimal
      />
      <Field
        id="biayaJabatanCap"
        name="biayaJabatanCap"
        label={t("biayaJabatanCap")}
        value={values.biayaJabatanCap}
        error={errors.biayaJabatanCap}
      />
      <Field
        id="kesehatanCap"
        name="kesehatanCap"
        label={t("kesehatanCap")}
        value={values.kesehatanCap}
        error={errors.kesehatanCap}
      />
      <Field
        id="kesehatanEmployeePct"
        name="kesehatanEmployeePct"
        label={t("kesehatanEmployeePct")}
        value={values.kesehatanEmployeePct}
        error={errors.kesehatanEmployeePct}
        decimal
      />
      <Field
        id="kesehatanEmployerPct"
        name="kesehatanEmployerPct"
        label={t("kesehatanEmployerPct")}
        value={values.kesehatanEmployerPct}
        error={errors.kesehatanEmployerPct}
        decimal
      />
      <Field
        id="jhtEmployeePct"
        name="jhtEmployeePct"
        label={t("jhtEmployeePct")}
        value={values.jhtEmployeePct}
        error={errors.jhtEmployeePct}
        decimal
      />
      <Field
        id="jhtEmployerPct"
        name="jhtEmployerPct"
        label={t("jhtEmployerPct")}
        value={values.jhtEmployerPct}
        error={errors.jhtEmployerPct}
        decimal
      />
      <Field
        id="jkkPct"
        name="jkkPct"
        label={t("jkkPct")}
        value={values.jkkPct}
        error={errors.jkkPct}
        decimal
      />
      <Field
        id="jkmPct"
        name="jkmPct"
        label={t("jkmPct")}
        value={values.jkmPct}
        error={errors.jkmPct}
        decimal
      />
      <Field
        id="jpCap"
        name="jpCap"
        label={t("jpCap")}
        value={values.jpCap}
        error={errors.jpCap}
      />
      <Field
        id="jpEmployeePct"
        name="jpEmployeePct"
        label={t("jpEmployeePct")}
        value={values.jpEmployeePct}
        error={errors.jpEmployeePct}
        decimal
      />
      <Field
        id="jpEmployerPct"
        name="jpEmployerPct"
        label={t("jpEmployerPct")}
        value={values.jpEmployerPct}
        error={errors.jpEmployerPct}
        decimal
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium">{t("taxBrackets")}</legend>
        {values.brackets.map((row, index) => {
          const isTop = index === values.brackets.length - 1;
          return (
            <div key={index} className="flex items-end gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <label
                  htmlFor={`bracketUpTo_${index}`}
                  className="text-sm text-muted"
                >
                  {t("bracketUpTo")}
                </label>
                {isTop ? (
                  <p className="rounded-lg border border-border bg-surface px-3 py-2 text-muted">
                    {t("bracketTop")}
                  </p>
                ) : (
                  <input
                    id={`bracketUpTo_${index}`}
                    name={`bracketUpTo_${index}`}
                    inputMode="numeric"
                    defaultValue={row.upTo}
                    aria-invalid={Boolean(errors.brackets)}
                    className={inputClass}
                  />
                )}
              </div>
              <div className="flex w-32 flex-col gap-1">
                <label
                  htmlFor={`bracketRate_${index}`}
                  className="text-sm text-muted"
                >
                  {t("bracketRate")}
                </label>
                <input
                  id={`bracketRate_${index}`}
                  name={`bracketRate_${index}`}
                  inputMode="decimal"
                  defaultValue={row.rate}
                  aria-invalid={Boolean(errors.brackets)}
                  className={inputClass}
                />
              </div>
            </div>
          );
        })}
        <FieldError code={errors.brackets} />
      </fieldset>
      {errors.form && <FieldError code={errors.form} />}
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {t("saveSettings")}
        </button>
      </div>
    </form>
  );
}
