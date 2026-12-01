"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  createPosting,
  updatePosting,
  type PostingFormState,
} from "./actions";
import type { PostingFormValues } from "@/lib/recruitment-validation";
import { POSTING_STATUSES } from "@/lib/recruitment-validation";
import DatePicker from "@/components/DatePicker";
import Select from "@/components/Select";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";
const labelClass = "mb-1 block text-sm font-medium";
const errorClass = "mt-1 text-sm text-danger";

function FieldError({ id, code }: { id: string; code?: string }) {
  const t = useTranslations("recruitment");
  if (!code) return null;
  return (
    <p id={id} className={errorClass}>
      {t(`errors.${code}`)}
    </p>
  );
}

export default function PostingForm({
  mode,
  postingId,
  initialValues,
  cancelHref,
}: {
  mode: "create" | "edit";
  postingId?: string;
  initialValues: PostingFormValues;
  cancelHref: string;
}) {
  const t = useTranslations("recruitment");
  const action =
    mode === "create"
      ? createPosting
      : updatePosting.bind(null, postingId ?? "");
  const [state, formAction, isPending] = useActionState<
    PostingFormState,
    FormData
  >(action, { ok: false, errors: {}, values: initialValues });
  const errors = state.errors;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-5">
      {errors.form && (
        <p role="alert" className={errorClass}>
          {t(`errors.${errors.form}`)}
        </p>
      )}
      <div>
        <label htmlFor="title" className={labelClass}>
          {t("fields.title")}
        </label>
        <input
          id="title"
          name="title"
          type="text"
          defaultValue={state.values.title}
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? "title-error" : undefined}
          className={inputClass}
        />
        <FieldError id="title-error" code={errors.title} />
      </div>
      <div>
        <label htmlFor="description" className={labelClass}>
          {t("fields.description")}
        </label>
        <textarea
          id="description"
          name="description"
          rows={5}
          defaultValue={state.values.description}
          aria-invalid={!!errors.description}
          aria-describedby={
            errors.description ? "description-error" : undefined
          }
          className={inputClass}
        />
        <FieldError id="description-error" code={errors.description} />
      </div>
      <div>
        <label htmlFor="responsibilities" className={labelClass}>
          {t("fields.responsibilities")}
        </label>
        <textarea
          id="responsibilities"
          name="responsibilities"
          rows={5}
          defaultValue={state.values.responsibilities}
          aria-invalid={!!errors.responsibilities}
          aria-describedby={
            errors.responsibilities ? "responsibilities-error" : undefined
          }
          className={inputClass}
        />
        <FieldError
          id="responsibilities-error"
          code={errors.responsibilities}
        />
      </div>
      <div>
        <label htmlFor="requirements" className={labelClass}>
          {t("fields.requirements")}
        </label>
        <textarea
          id="requirements"
          name="requirements"
          rows={5}
          defaultValue={state.values.requirements}
          aria-invalid={!!errors.requirements}
          aria-describedby={
            errors.requirements ? "requirements-error" : undefined
          }
          className={inputClass}
        />
        <FieldError id="requirements-error" code={errors.requirements} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="salaryMin" className={labelClass}>
            {t("fields.salaryMin")}
          </label>
          <input
            id="salaryMin"
            name="salaryMin"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={state.values.salaryMin}
            aria-invalid={!!errors.salaryMin}
            aria-describedby={
              errors.salaryMin ? "salaryMin-error" : undefined
            }
            className={inputClass}
          />
          <FieldError id="salaryMin-error" code={errors.salaryMin} />
        </div>
        <div>
          <label htmlFor="salaryMax" className={labelClass}>
            {t("fields.salaryMax")}
          </label>
          <input
            id="salaryMax"
            name="salaryMax"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={state.values.salaryMax}
            aria-invalid={!!errors.salaryMax}
            aria-describedby={
              errors.salaryMax ? "salaryMax-error" : undefined
            }
            className={inputClass}
          />
          <FieldError id="salaryMax-error" code={errors.salaryMax} />
        </div>
      </div>
      <div>
        <label htmlFor="closesAt" className={labelClass}>
          {t("fields.closesAt")}
        </label>
        <DatePicker
          id="closesAt"
          name="closesAt"
          defaultValue={state.values.closesAt}
          ariaInvalid={!!errors.closesAt}
          describedBy={errors.closesAt ? "closesAt-error" : "closesAt-hint"}
        />
        <p id="closesAt-hint" className="mt-1 text-sm text-muted">
          {t("fields.closesAtHint")}
        </p>
        <FieldError id="closesAt-error" code={errors.closesAt} />
      </div>
      <div>
        <label htmlFor="status" className={labelClass}>
          {t("fields.status")}
        </label>
        <Select
          id="status"
          name="status"
          defaultValue={state.values.status}
          aria-invalid={!!errors.status}
          aria-describedby={errors.status ? "status-error" : undefined}
        >
          {POSTING_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(
                `status${value === "DRAFT" ? "Draft" : value === "PUBLISHED" ? "Published" : "Closed"}`,
              )}
            </option>
          ))}
        </Select>
        <FieldError id="status-error" code={errors.status} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {isPending ? t("saving") : t("save")}
        </button>
        <Link
          href={cancelHref}
          className="rounded-full border border-border px-4 py-2.5 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
