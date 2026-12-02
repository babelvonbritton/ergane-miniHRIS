// The company creation form: name, timezone, and employee-code
// prefix, following the same shapes as the Settings profile
// form. Validation errors are shown after submit, and the
// submit button is disabled while the action runs, so a double
// submit cannot create the company twice.
"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { TIMEZONE_SUGGESTIONS } from "@/lib/settings";
import type { CompanyCreateFormValues } from "@/lib/company-validation";
import {
  createCompanyAction,
  type CompanyCreateFormState,
} from "@/app/app/companies/actions";

function FieldError({ code }: { code: string | undefined }) {
  const t = useTranslations("companies");
  if (!code) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {t(`errors.${code}`)}
    </p>
  );
}

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";

export default function CompanyCreateForm({
  token,
  initialValues,
}: {
  token: string;
  initialValues: CompanyCreateFormValues;
}) {
  const t = useTranslations("companies");
  const [state, formAction, isPending] = useActionState<
    CompanyCreateFormState,
    FormData
  >(createCompanyAction, { ok: false, errors: {}, values: initialValues });
  const values = state.values;
  const errors = state.errors;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-4">
      <p className="text-sm text-muted">{t("createIntro")}</p>
      {errors.form && (
        <p role="alert" className="text-sm text-danger">
          {t(`errors.${errors.form}`)}
        </p>
      )}
      <input type="hidden" name="token" value={token} />
      <div className="flex flex-col gap-1">
        <label htmlFor="name">{t("companyName")}</label>
        <input
          id="name"
          name="name"
          defaultValue={values.name}
          aria-invalid={Boolean(errors.name)}
          className={inputClass}
        />
        <FieldError code={errors.name} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="timezone">{t("timezone")}</label>
        <input
          id="timezone"
          name="timezone"
          list="timezone-suggestions"
          defaultValue={values.timezone}
          aria-invalid={Boolean(errors.timezone)}
          aria-describedby="timezone-hint"
          className={inputClass}
        />
        <datalist id="timezone-suggestions">
          {TIMEZONE_SUGGESTIONS.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <p id="timezone-hint" className="text-sm text-muted">
          {t("timezoneHint")}
        </p>
        <FieldError code={errors.timezone} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="employeeCodePrefix">{t("employeeCodePrefix")}</label>
        <input
          id="employeeCodePrefix"
          name="employeeCodePrefix"
          defaultValue={values.employeeCodePrefix}
          aria-invalid={Boolean(errors.employeeCodePrefix)}
          aria-describedby="prefix-hint"
          className={inputClass}
        />
        <p id="prefix-hint" className="text-sm text-muted">
          {t("prefixHint")}
        </p>
        <FieldError code={errors.employeeCodePrefix} />
      </div>
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary/90 disabled:cursor-wait disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {isPending ? t("creating") : t("create")}
        </button>
      </div>
    </form>
  );
}
