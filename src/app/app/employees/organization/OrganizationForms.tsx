"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import {
  createDepartment,
  createPosition,
  deleteDepartment,
  deletePosition,
  renameDepartment,
  renamePosition,
  type OrgFormState,
} from "../actions";

function initialOrgState(): OrgFormState {
  return { ok: false, errors: {}, values: { name: "", departmentId: "" } };
}

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";
const errorClass = "mt-1 text-sm text-danger";
const pillClass =
  "rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95";

function RowError({ code }: { code?: string }) {
  const t = useTranslations("employees");
  if (!code) return null;
  return (
    <p role="alert" className={errorClass}>
      {t(`errors.${code}`)}
    </p>
  );
}

export function NewDepartmentForm() {
  const t = useTranslations("employees");
  const [state, formAction, isPending] = useActionState<OrgFormState, FormData>(
    createDepartment,
    initialOrgState(),
  );
  const [name, setName] = useState("");
  // Clear the field after a successful save. Adjusting state during
  // render (guarded, so it runs once) is the pattern React
  // recommends here instead of an effect.
  if (state.ok && name !== "") {
    setName("");
  }
  return (
    <form action={formAction} className="mt-4 flex max-w-xl flex-col gap-2">
      <label htmlFor="new-department-name" className="text-sm font-medium">
        {t("departmentName")}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          id="new-department-name"
          name="name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={!!state.errors.name}
          aria-describedby={
            state.errors.name ? "new-department-error" : undefined
          }
          className={`${inputClass} flex-1`}
        />
        <button type="submit" disabled={isPending} className={pillClass}>
          {isPending ? t("saving") : t("addDepartment")}
        </button>
      </div>
      <RowError code={state.errors.name} />
      <RowError code={state.errors.form} />
      {state.ok && <p className="text-sm text-muted">{t("saved")}</p>}
    </form>
  );
}

export function DepartmentRow({
  id,
  name,
  employeeCount,
  positionCount,
}: {
  id: string;
  name: string;
  employeeCount: number;
  positionCount: number;
}) {
  const t = useTranslations("employees");
  const [renameState, renameAction, renamePending] = useActionState<
    OrgFormState,
    FormData
  >(renameDepartment.bind(null, id), initialOrgState());
  const [deletePending, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | undefined>();
  function handleDelete() {
    startDelete(async () => {
      const result = await deleteDepartment(id);
      if (!result.ok) setDeleteError(result.errors.form);
    });
  }
  const inUse = employeeCount > 0 || positionCount > 0;
  const counts =
    employeeCount === 1
      ? t("oneEmployee")
      : t("manyEmployees", { count: employeeCount });
  const positions =
    positionCount === 1
      ? t("onePosition")
      : t("manyPositions", { count: positionCount });
  return (
    <li className="rounded-xl border border-border bg-surface p-5">
      <form action={renameAction} key={name} className="flex flex-col gap-2">
        <label htmlFor={`department-${id}`} className="sr-only">
          {t("departmentName")}
        </label>
        <input
          id={`department-${id}`}
          name="name"
          type="text"
          defaultValue={name}
          aria-invalid={!!renameState.errors.name}
          className={inputClass}
        />
        <p className="text-sm text-muted">
          {counts} · {positions}
          {inUse ? ` · ${t("inUse")}` : ""}
        </p>
        <RowError code={renameState.errors.name} />
        <RowError code={renameState.errors.form} />
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={renamePending} className={pillClass}>
            {renamePending ? t("saving") : t("rename")}
          </button>
        </div>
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

export function NewPositionForm({
  departments,
}: {
  departments: { id: string; name: string }[];
}) {
  const t = useTranslations("employees");
  const [state, formAction, isPending] = useActionState<OrgFormState, FormData>(
    createPosition,
    initialOrgState(),
  );
  const [name, setName] = useState("");
  if (state.ok && name !== "") {
    setName("");
  }
  return (
    <form action={formAction} className="mt-4 flex max-w-xl flex-col gap-2">
      <label htmlFor="new-position-name" className="text-sm font-medium">
        {t("positionName")}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          id="new-position-name"
          name="name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={!!state.errors.name}
          aria-describedby={
            state.errors.name ? "new-position-error" : undefined
          }
          className={`${inputClass} flex-1`}
        />
        <select
          name="departmentId"
          aria-label={t("fields.department")}
          defaultValue=""
          className="rounded-lg border border-border bg-surface px-3 py-2"
        >
          <option value="">{t("fields.noDepartmentOption")}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
        <button type="submit" disabled={isPending} className={pillClass}>
          {isPending ? t("saving") : t("addPosition")}
        </button>
      </div>
      <RowError code={state.errors.name} />
      <RowError code={state.errors.departmentId} />
      <RowError code={state.errors.form} />
      {state.ok && <p className="text-sm text-muted">{t("saved")}</p>}
    </form>
  );
}

export function PositionRow({
  id,
  name,
  departmentId,
  employeeCount,
  departments,
}: {
  id: string;
  name: string;
  departmentId: string | null;
  employeeCount: number;
  departments: { id: string; name: string }[];
}) {
  const t = useTranslations("employees");
  const [renameState, renameAction, renamePending] = useActionState<
    OrgFormState,
    FormData
  >(renamePosition.bind(null, id), initialOrgState());
  const [deletePending, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | undefined>();
  function handleDelete() {
    startDelete(async () => {
      const result = await deletePosition(id);
      if (!result.ok) setDeleteError(result.errors.form);
    });
  }
  const inUse = employeeCount > 0;
  const counts =
    employeeCount === 1
      ? t("oneEmployee")
      : t("manyEmployees", { count: employeeCount });
  return (
    <li className="rounded-xl border border-border bg-surface p-5">
      <form
        action={renameAction}
        key={`${name}-${departmentId ?? ""}`}
        className="flex flex-col gap-2"
      >
        <label htmlFor={`position-${id}`} className="sr-only">
          {t("positionName")}
        </label>
        <input
          id={`position-${id}`}
          name="name"
          type="text"
          defaultValue={name}
          aria-invalid={!!renameState.errors.name}
          className={inputClass}
        />
        <select
          name="departmentId"
          aria-label={t("fields.department")}
          defaultValue={departmentId ?? ""}
          className="rounded-lg border border-border bg-surface px-3 py-2"
        >
          <option value="">{t("fields.noDepartmentOption")}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted">
          {counts}
          {inUse ? ` · ${t("inUse")}` : ""}
        </p>
        <RowError code={renameState.errors.name} />
        <RowError code={renameState.errors.departmentId} />
        <RowError code={renameState.errors.form} />
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={renamePending} className={pillClass}>
            {renamePending ? t("saving") : t("rename")}
          </button>
        </div>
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
