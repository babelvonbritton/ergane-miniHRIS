"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import {
  createLeaveType,
  deleteLeaveType,
  renameLeaveType,
  type LeaveTypeFormState,
} from "./actions";

function initialTypeState(): LeaveTypeFormState {
  return { ok: false, errors: {}, values: { name: "", defaultDays: "" } };
}

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";
const errorClass = "mt-1 text-sm text-danger";
const pillClass =
  "rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95";

function RowError({ code }: { code?: string }) {
  const t = useTranslations("leave");
  if (!code) return null;
  return (
    <p role="alert" className={errorClass}>
      {t(`errors.${code}`)}
    </p>
  );
}

export function NewLeaveTypeForm() {
  const t = useTranslations("leave");
  const [state, formAction, isPending] = useActionState<
    LeaveTypeFormState,
    FormData
  >(createLeaveType, initialTypeState());
  const [name, setName] = useState("");
  const [defaultDays, setDefaultDays] = useState("");
  // Clear the fields after a successful save. Adjusting state
  // during render (guarded, so it runs once) is the pattern React
  // recommends here instead of an effect.
  if (state.ok && (name !== "" || defaultDays !== "")) {
    setName("");
    setDefaultDays("");
  }
  return (
    <form action={formAction} className="mt-4 flex max-w-xl flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium">
          {t("type")}
          <input
            name="name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={!!state.errors.name}
            aria-describedby={
              state.errors.name ? "new-type-name-error" : undefined
            }
            className={inputClass}
          />
        </label>
        <label className="flex w-32 flex-col gap-1 text-sm font-medium">
          {t("defaultDays")}
          <input
            name="defaultDays"
            type="number"
            min="0"
            step="1"
            value={defaultDays}
            onChange={(event) => setDefaultDays(event.target.value)}
            aria-invalid={!!state.errors.defaultDays}
            aria-describedby={
              state.errors.defaultDays ? "new-type-days-error" : undefined
            }
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={isPending} className={pillClass}>
          {isPending ? t("saving") : t("newType")}
        </button>
      </div>
      <RowError code={state.errors.name} />
      <RowError code={state.errors.defaultDays} />
      <RowError code={state.errors.form} />
      {state.ok && <p className="text-sm text-muted">{t("saved")}</p>}
    </form>
  );
}

export function LeaveTypeRow({
  id,
  name,
  defaultDays,
  requestCount,
}: {
  id: string;
  name: string;
  defaultDays: number;
  requestCount: number;
}) {
  const t = useTranslations("leave");
  const [renameState, renameAction, renamePending] = useActionState<
    LeaveTypeFormState,
    FormData
  >(renameLeaveType.bind(null, id), initialTypeState());
  const [deletePending, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | undefined>();
  function handleDelete() {
    startDelete(async () => {
      const result = await deleteLeaveType(id);
      if (!result.ok) setDeleteError(result.errors.form);
    });
  }
  const inUse = requestCount > 0;
  const counts =
    requestCount === 0
      ? t("noRequests")
      : requestCount === 1
        ? t("oneRequest")
        : t("manyRequests", { count: requestCount });
  return (
    <li className="rounded-xl border border-border bg-surface p-5">
      <form
        action={renameAction}
        key={`${name}-${defaultDays}`}
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium">
            {t("type")}
            <input
              name="name"
              type="text"
              defaultValue={name}
              aria-invalid={!!renameState.errors.name}
              className={inputClass}
            />
          </label>
          <label className="flex w-32 flex-col gap-1 text-sm font-medium">
            {t("defaultDays")}
            <input
              name="defaultDays"
              type="number"
              min="0"
              step="1"
              defaultValue={defaultDays}
              aria-invalid={!!renameState.errors.defaultDays}
              className={inputClass}
            />
          </label>
          <button type="submit" disabled={renamePending} className={pillClass}>
            {renamePending ? t("saving") : t("save")}
          </button>
        </div>
        <p className="text-sm text-muted">
          {counts}
          {inUse ? ` · ${t("inUse")}` : ""}
        </p>
        <RowError code={renameState.errors.name} />
        <RowError code={renameState.errors.defaultDays} />
        <RowError code={renameState.errors.form} />
      </form>
      {!inUse && (
        <div className="mt-3">
          <button
            type="button"
            onClick={handleDelete}
            disabled={deletePending}
            className="rounded-full border border-danger px-4 py-2 text-sm text-danger hover:bg-danger/10 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("delete")}
          </button>
          <RowError code={deleteError} />
        </div>
      )}
    </li>
  );
}
