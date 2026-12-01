"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { submitApplication, type ApplyFormState } from "./actions";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";
const labelClass = "mb-1 block text-sm font-medium";
const errorClass = "mt-1 text-sm text-danger";

function FieldError({ id, code }: { id: string; code?: string }) {
  const t = useTranslations("careers");
  if (!code) return null;
  return (
    <p id={id} className={errorClass}>
      {t(`errors.${code}`)}
    </p>
  );
}

export default function ApplyForm({ postingId }: { postingId: string }) {
  const t = useTranslations("careers");
  const [state, formAction, isPending] = useActionState<
    ApplyFormState,
    FormData
  >(submitApplication.bind(null, postingId), {
    ok: false,
    errors: {},
    values: { fullName: "", email: "", message: "" },
  });
  if (state.ok) {
    return (
      <p role="status" className="mt-6 rounded-xl border border-border bg-surface p-5">
        {t("applySuccess")}
      </p>
    );
  }
  const errors = state.errors;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-5">
      <h2 className="text-lg font-semibold">{t("applyTitle")}</h2>
      {errors.form && (
        <p role="alert" className={errorClass}>
          {t(`errors.${errors.form}`)}
        </p>
      )}
      <div>
        <label htmlFor="fullName" className={labelClass}>
          {t("applyName")}
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          defaultValue={state.values.fullName}
          aria-invalid={!!errors.fullName}
          aria-describedby={errors.fullName ? "fullName-error" : undefined}
          className={inputClass}
        />
        <FieldError id="fullName-error" code={errors.fullName} />
      </div>
      <div>
        <label htmlFor="email" className={labelClass}>
          {t("applyEmail")}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values.email}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          className={inputClass}
        />
        <FieldError id="email-error" code={errors.email} />
      </div>
      <div>
        <label htmlFor="message" className={labelClass}>
          {t("applyMessage")}
        </label>
        <textarea
          id="message"
          name="message"
          rows={4}
          defaultValue={state.values.message}
          aria-invalid={!!errors.message}
          aria-describedby={errors.message ? "message-error" : undefined}
          className={inputClass}
        />
        <FieldError id="message-error" code={errors.message} />
      </div>
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {isPending ? t("saving") : t("applySubmit")}
        </button>
      </div>
    </form>
  );
}
