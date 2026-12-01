"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { setEmployeeStatus, type StatusFormState } from "../actions";
import type { EmploymentStatus } from "@/generated/client";

export default function StatusForm({
  employeeId,
  currentStatus,
}: {
  employeeId: string;
  currentStatus: EmploymentStatus;
}) {
  const t = useTranslations("employees");
  const [state, formAction, isPending] = useActionState<StatusFormState, FormData>(
    setEmployeeStatus.bind(null, employeeId),
    { ok: false },
  );
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-3">
      <label htmlFor="status" className="text-sm font-medium">
        {t("changeStatus")}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <select
          id="status"
          name="status"
          defaultValue={currentStatus}
          className="rounded-lg border border-border bg-surface px-3 py-2"
        >
          <option value="ACTIVE">{t("status.active")}</option>
          <option value="ON_LEAVE">{t("status.onLeave")}</option>
          <option value="RESIGNED">{t("status.resigned")}</option>
        </select>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {isPending ? t("saving") : t("save")}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {t(`errors.${state.error}`)}
        </p>
      )}
      {state.ok && !state.error && (
        <p className="text-sm text-muted">{t("statusSaved")}</p>
      )}
    </form>
  );
}
