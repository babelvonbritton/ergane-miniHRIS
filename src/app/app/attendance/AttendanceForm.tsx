"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  recordAttendance,
  updateAttendance,
  type AttendanceFormState,
  type AttendanceFormValues,
} from "./actions";

function FieldError({ code }: { code: string | undefined }) {
  const t = useTranslations("attendance");
  if (!code) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {t(`errors.${code}`)}
    </p>
  );
}

export default function AttendanceForm({
  mode,
  recordId,
  employees,
  employeeName,
  initialValues,
}: {
  mode: "record" | "update";
  recordId?: string;
  employees?: { id: string; fullName: string; employeeCode: string }[];
  employeeName?: string;
  initialValues: AttendanceFormValues;
}) {
  const t = useTranslations("attendance");
  const action =
    mode === "update" && recordId
      ? updateAttendance.bind(null, recordId)
      : recordAttendance;
  const [state, formAction, isPending] = useActionState<
    AttendanceFormState,
    FormData
  >(action, { ok: false, errors: {}, values: initialValues });
  const values = state.values;

  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-4">
      {mode === "record" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="employeeId" className="text-sm font-medium">
            {t("employee")}
          </label>
          <select
            id="employeeId"
            name="employeeId"
            defaultValue={values.employeeId}
            aria-invalid={state.errors.employeeId ? true : undefined}
            aria-describedby={
              state.errors.employeeId ? "employeeId-error" : undefined
            }
            className="rounded-xl border border-border bg-surface px-3 py-2"
          >
            <option value="">{t("employee")}</option>
            {(employees ?? []).map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName} ({employee.employeeCode})
              </option>
            ))}
          </select>
          <span id="employeeId-error">
            <FieldError code={state.errors.employeeId} />
          </span>
        </div>
      ) : (
        <p className="text-sm">
          <span className="text-muted">{t("employee")}: </span>
          <span className="font-medium">{employeeName}</span>
        </p>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="date" className="text-sm font-medium">
          {t("date")}
        </label>
        <input
          id="date"
          name="date"
          type="date"
          defaultValue={values.date}
          aria-invalid={state.errors.date ? true : undefined}
          aria-describedby={state.errors.date ? "date-error" : undefined}
          className="rounded-xl border border-border bg-surface px-3 py-2"
        />
        <span id="date-error">
          <FieldError code={state.errors.date} />
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="inTime" className="text-sm font-medium">
            {t("inTime")}
          </label>
          <input
            id="inTime"
            name="inTime"
            type="time"
            defaultValue={values.inTime}
            aria-invalid={state.errors.inTime ? true : undefined}
            aria-describedby={state.errors.inTime ? "inTime-error" : undefined}
            className="rounded-xl border border-border bg-surface px-3 py-2"
          />
          <span id="inTime-error">
            <FieldError code={state.errors.inTime} />
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="outTime" className="text-sm font-medium">
            {t("outTimeOptional")}
          </label>
          <input
            id="outTime"
            name="outTime"
            type="time"
            defaultValue={values.outTime}
            aria-invalid={state.errors.outTime ? true : undefined}
            aria-describedby={
              state.errors.outTime ? "outTime-error" : undefined
            }
            className="rounded-xl border border-border bg-surface px-3 py-2"
          />
          <span id="outTime-error">
            <FieldError code={state.errors.outTime} />
          </span>
        </div>
      </div>

      <FieldError code={state.errors.form} />
      {state.ok && (
        <p role="status" className="text-sm text-status-active">
          {t("saved")}{" "}
          <Link href="/app/attendance/history" className="underline">
            {t("backHistory")}
          </Link>
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-ergane-navy px-5 py-2.5 text-sm font-medium text-white hover:bg-ergane-navy/90 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("save")}
        </button>
      </div>
    </form>
  );
}
