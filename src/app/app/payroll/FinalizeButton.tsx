"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { finalizePayrollRun } from "./actions";

export default function FinalizeButton({ id }: { id: string }) {
  const t = useTranslations("payroll");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          startTransition(async () => {
            const result = await finalizePayrollRun(id);
            if (!result.ok) setError(result.error);
          });
        }}
        className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
      >
        {t("finalize")}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(`errors.${error}`)}
        </p>
      )}
    </div>
  );
}
