"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteAttendance } from "../actions";

export default function HistoryDeleteButton({ id }: { id: string }) {
  const t = useTranslations("attendance");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          startTransition(async () => {
            const result = await deleteAttendance(id);
            if (!result.ok) setError(result.error);
          });
        }}
        className="rounded-full border border-danger px-3 py-1.5 text-sm text-danger hover:bg-danger/10 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
      >
        {t("delete")}
      </button>
      {error && (
        <span role="alert" className="mt-1 text-xs text-danger">
          {t(`errors.${error}`)}
        </span>
      )}
    </span>
  );
}
