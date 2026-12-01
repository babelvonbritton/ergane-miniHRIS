"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import DatePicker from "@/components/DatePicker";
import Select from "@/components/Select";
import { leaveDays, parseUtcDate } from "@/lib/leave";
import {
  requestLeave,
  type LeaveFormState,
  type LeaveFormValues,
} from "./actions";

function FieldError({
  code,
  params,
}: {
  code: string | undefined;
  params?: Record<string, number>;
}) {
  const t = useTranslations("leave");
  if (!code) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {t(`errors.${code}`, params)}
    </p>
  );
}

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";

export default function LeaveRequestForm({
  types,
  employees,
  canRecordForOthers,
  initialValues,
}: {
  types: { id: string; name: string; defaultDays: number }[];
  employees?: { id: string; fullName: string; employeeCode: string }[];
  canRecordForOthers: boolean;
  initialValues: LeaveFormValues;
}) {
  const t = useTranslations("leave");
  const [state, formAction, isPending] = useActionState<
    LeaveFormState,
    FormData
  >(requestLeave, { ok: false, errors: {}, values: initialValues });
  const values = state.values;
  // The range error names the limit and the requested length, so
  // the message is computed here from the selected type and dates.
  const selectedType = types.find((type) => type.id === values.leaveTypeId);
  const start = parseUtcDate(values.startDate);
  const end = parseUtcDate(values.endDate);
  const requestedDays = start && end ? leaveDays(start, end) : 0;

  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-4">
      {canRecordForOthers && (
        <div className="flex flex-col gap-1">
          <label htmlFor="employeeId" className="text-sm font-medium">
            {t("employee")}
          </label>
          <Select
            id="employeeId"
            name="employeeId"
            defaultValue={values.employeeId}
            aria-invalid={state.errors.employeeId ? true : undefined}
            aria-describedby={
              state.errors.employeeId ? "employeeId-error" : undefined
            }
          >
            <option value="">{t("forSelf")}</option>
            {(employees ?? []).map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName} ({employee.employeeCode})
              </option>
            ))}
          </Select>
          <span id="employeeId-error">
            <FieldError code={state.errors.employeeId} />
          </span>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="leaveTypeId" className="text-sm font-medium">
          {t("type")}
        </label>
        <Select
          id="leaveTypeId"
          name="leaveTypeId"
          defaultValue={values.leaveTypeId}
          aria-invalid={state.errors.leaveTypeId ? true : undefined}
          aria-describedby={
            state.errors.leaveTypeId ? "leaveTypeId-error" : undefined
          }
        >
          <option value="">{t("type")}</option>
          {types.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </Select>
        <span id="leaveTypeId-error">
          <FieldError code={state.errors.leaveTypeId} />
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="startDate" className="text-sm font-medium">
            {t("startDate")}
          </label>
          <DatePicker
            id="startDate"
            name="startDate"
            defaultValue={values.startDate}
            ariaInvalid={state.errors.startDate ? true : undefined}
            describedBy={state.errors.startDate ? "startDate-error" : undefined}
          />
          <span id="startDate-error">
            <FieldError code={state.errors.startDate} />
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="endDate" className="text-sm font-medium">
            {t("endDate")}
          </label>
          <DatePicker
            id="endDate"
            name="endDate"
            defaultValue={values.endDate}
            ariaInvalid={state.errors.endDate ? true : undefined}
            describedBy={state.errors.endDate ? "endDate-error" : undefined}
          />
          <span id="endDate-error">
            <FieldError
              code={state.errors.endDate}
              params={{
                max: selectedType?.defaultDays ?? 0,
                count: requestedDays,
              }}
            />
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="reason" className="text-sm font-medium">
          {t("reasonOptional")}
        </label>
        <textarea
          id="reason"
          name="reason"
          rows={3}
          defaultValue={values.reason}
          aria-invalid={state.errors.reason ? true : undefined}
          aria-describedby={state.errors.reason ? "reason-error" : undefined}
          className={inputClass}
        />
        <span id="reason-error">
          <FieldError code={state.errors.reason} />
        </span>
      </div>

      <FieldError code={state.errors.form} />
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-ergane-navy px-5 py-2.5 text-sm font-medium text-white hover:bg-ergane-navy/90 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("request")}
        </button>
      </div>
    </form>
  );
}
