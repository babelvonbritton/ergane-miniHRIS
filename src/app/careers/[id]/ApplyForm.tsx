"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { put } from "@vercel/blob/client";
import { confirmApplication, requestCvUpload } from "./actions";
import {
  validateApplyForm,
  validateCvFile,
  type ApplyFormValues,
} from "@/lib/recruitment-validation";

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

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function ApplyForm({
  postingId,
  cvStorageConfigured,
}: {
  postingId: string;
  cvStorageConfigured: boolean;
}) {
  const t = useTranslations("careers");
  const [values, setValues] = useState<ApplyFormValues>({
    fullName: "",
    email: "",
    message: "",
  });
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof ApplyFormValues, string>>
  >({});
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!cvStorageConfigured) {
    return (
      <p role="status" className="mt-6 rounded-xl border border-border bg-surface p-5">
        {t("cvUnavailable")}
      </p>
    );
  }

  if (done) {
    return (
      <p role="status" className="mt-6 rounded-xl border border-border bg-surface p-5">
        {t("applySuccess")}
      </p>
    );
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] ?? null;
    setFile(picked);
    // The file error is shown once the user has picked a file, and
    // clears as soon as they pick a valid one.
    setFileError(picked ? validateCvFile(picked) : undefined);
  }

  function focusFirstInvalid() {
    formRef.current
      ?.querySelector<HTMLElement>("[aria-invalid='true']")
      ?.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    const errors = validateApplyForm(values);
    if (!file) {
      setFileError("cvRequired");
    }
    if (Object.keys(errors).length > 0 || !file || fileError) {
      setFieldErrors(errors);
      if (!file) fileRef.current?.focus();
      else focusFirstInvalid();
      return;
    }
    setBusy(true);
    try {
      const requested = await requestCvUpload(postingId, values);
      if (!requested.ok) {
        setFormError(requested.error);
        return;
      }
      // The file goes straight to Blob with the client token —
      // never through the app server. The token only allows this
      // one pathname, a PDF, and at most 5 MB.
      const uploaded = await put(requested.key, file, {
        access: "private",
        token: requested.clientToken,
        contentType: "application/pdf",
      });
      if (uploaded.pathname !== requested.key) {
        setFormError("unknown");
        return;
      }
      const confirmed = await confirmApplication(
        postingId,
        values,
        requested.key,
      );
      if (!confirmed.ok) {
        setFormError(confirmed.error);
        return;
      }
      setDone(true);
    } catch {
      setFormError("unknown");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="mt-6 flex max-w-xl flex-col gap-5"
    >
      <h2 className="text-lg font-semibold">{t("applyTitle")}</h2>
      {formError && (
        <p role="alert" className={errorClass}>
          {t(`errors.${formError}`)}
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
          value={values.fullName}
          onChange={(event) =>
            setValues({ ...values, fullName: event.target.value })
          }
          aria-invalid={!!fieldErrors.fullName}
          aria-describedby={
            fieldErrors.fullName ? "fullName-error" : undefined
          }
          className={inputClass}
        />
        <FieldError id="fullName-error" code={fieldErrors.fullName} />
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
          value={values.email}
          onChange={(event) =>
            setValues({ ...values, email: event.target.value })
          }
          aria-invalid={!!fieldErrors.email}
          aria-describedby={fieldErrors.email ? "email-error" : undefined}
          className={inputClass}
        />
        <FieldError id="email-error" code={fieldErrors.email} />
      </div>
      <div>
        <label htmlFor="message" className={labelClass}>
          {t("applyMessage")}
        </label>
        <textarea
          id="message"
          name="message"
          rows={4}
          value={values.message}
          onChange={(event) =>
            setValues({ ...values, message: event.target.value })
          }
          aria-invalid={!!fieldErrors.message}
          aria-describedby={fieldErrors.message ? "message-error" : undefined}
          className={inputClass}
        />
        <FieldError id="message-error" code={fieldErrors.message} />
      </div>
      <div>
        <label htmlFor="cv" className={labelClass}>
          {t("cvLabel")}
        </label>
        <input
          ref={fileRef}
          id="cv"
          name="cv"
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFileChange}
          aria-invalid={!!fileError}
          aria-describedby={fileError ? "cv-error" : "cv-hint"}
          className={inputClass}
        />
        <p id="cv-hint" className="mt-1 text-sm text-muted">
          {t("cvHint")}
        </p>
        {file && !fileError && (
          <p className="mt-1 text-sm text-muted">
            {file.name} · {formatFileSize(file.size)}
          </p>
        )}
        <FieldError id="cv-error" code={fileError} />
      </div>
      <div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-button-primary px-5 py-2.5 font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {busy ? t("uploading") : t("applySubmit")}
        </button>
      </div>
    </form>
  );
}
