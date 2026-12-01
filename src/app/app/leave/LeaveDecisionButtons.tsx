"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { cancelLeave, decideLeave } from "./actions";

export default function LeaveDecisionButtons({
  id,
  canDecide,
  canCancel,
}: {
  id: string;
  canDecide: boolean;
  canCancel: boolean;
}) {
  const t = useTranslations("leave");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  if (!canDecide && !canCancel) return null;
  return (
    <div className="mt-6 flex flex-wrap gap-2">
      {canDecide && (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await decideLeave(id, "approve");
                if (!result.ok) setError(result.error);
              });
            }}
            className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("approve")}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await decideLeave(id, "reject");
                if (!result.ok) setError(result.error);
              });
            }}
            className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("reject")}
          </button>
        </>
      )}
      {canCancel && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            startTransition(async () => {
              const result = await cancelLeave(id);
              if (!result.ok) setError(result.error);
            });
          }}
          className="rounded-full border border-danger px-5 py-2.5 text-sm text-danger hover:bg-danger/10 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("cancel")}
        </button>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {t(`errors.${error}`)}
        </p>
      )}
    </div>
  );
}
