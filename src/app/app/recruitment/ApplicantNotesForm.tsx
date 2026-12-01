"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateApplicantNotes, type NotesFormState } from "./actions";

export default function ApplicantNotesForm({
  applicantId,
  initialNotes,
}: {
  applicantId: string;
  initialNotes: string;
}) {
  const t = useTranslations("recruitment");
  const [state, formAction, isPending] = useActionState<
    NotesFormState,
    FormData
  >(updateApplicantNotes.bind(null, applicantId), {
    ok: false,
    notes: initialNotes,
  });
  return (
    <form action={formAction} className="mt-2 flex max-w-xl flex-col gap-2">
      <label htmlFor="notes" className="text-sm font-medium">
        {t("notes")}
      </label>
      <textarea
        id="notes"
        name="notes"
        rows={4}
        defaultValue={state.notes}
        aria-invalid={!!state.error}
        aria-describedby={state.error ? "notes-error" : undefined}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger"
      />
      {state.error && (
        <p id="notes-error" role="alert" className="text-sm text-danger">
          {t(`errors.${state.error}`)}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {isPending ? t("saving") : t("saveNotes")}
        </button>
      </div>
    </form>
  );
}
