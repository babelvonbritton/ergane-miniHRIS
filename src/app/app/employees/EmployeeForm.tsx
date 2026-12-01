"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import type { Role } from "@/generated/client";
import {
  createEmployee,
  updateEmployee,
  type EmployeeFormState,
} from "./actions";
import type { EmployeeFormValues } from "@/lib/employee-validation";
import DatePicker from "@/components/DatePicker";
import Select from "@/components/Select";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";
const labelClass = "mb-1 block text-sm font-medium";
const errorClass = "mt-1 text-sm text-danger";

function FieldError({ id, code }: { id: string; code?: string }) {
  const t = useTranslations("employees");
  if (!code) return null;
  return (
    <p id={id} className={errorClass}>
      {t(`errors.${code}`)}
    </p>
  );
}

const ROLE_KEYS: Record<Role, string> = {
  OWNER: "owner",
  C_LEVEL: "cLevel",
  DIRECTOR: "director",
  HR: "hr",
  MANAGER: "manager",
  EMPLOYEE: "employee",
};

export default function EmployeeForm({
  mode,
  employeeId,
  assignedCode,
  initialValues,
  departments,
  positions,
  assignableRoles,
  cancelHref,
}: {
  mode: "create" | "edit";
  employeeId?: string;
  assignedCode: string;
  initialValues: EmployeeFormValues;
  departments: { id: string; name: string }[];
  positions: { id: string; name: string; departmentId: string | null }[];
  assignableRoles: Role[];
  cancelHref: string;
}) {
  const t = useTranslations("employees");
  const rolesT = useTranslations("roles");
  const action =
    mode === "create"
      ? createEmployee
      : updateEmployee.bind(null, employeeId ?? "");
  const [state, formAction, isPending] = useActionState<
    EmployeeFormState,
    FormData
  >(action, { ok: false, errors: {}, values: initialValues });
  const [departmentId, setDepartmentId] = useState(
    state.values.departmentId,
  );
  const [positionId, setPositionId] = useState(state.values.positionId);
  const visiblePositions = positions.filter(
    (position) =>
      !departmentId ||
      position.departmentId === null ||
      position.departmentId === departmentId,
  );

  function handleDepartmentChange(value: string) {
    setDepartmentId(value);
    const stillVisible = positions.some(
      (position) =>
        position.id === positionId &&
        (!value ||
          position.departmentId === null ||
          position.departmentId === value),
    );
    if (!stillVisible) setPositionId("");
  }

  const errors = state.errors;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-5">
      {errors.form && (
        <p role="alert" className={errorClass}>
          {t(`errors.${errors.form}`)}
        </p>
      )}
      <div>
        <label htmlFor="fullName" className={labelClass}>
          {t("fields.fullName")}
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          defaultValue={state.values.fullName}
          aria-invalid={!!errors.fullName}
          aria-describedby={errors.fullName ? "fullName-error" : undefined}
          className={inputClass}
        />
        <FieldError id="fullName-error" code={errors.fullName} />
      </div>
      <div>
        <label htmlFor="email" className={labelClass}>
          {t("fields.email")}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values.email}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          className={inputClass}
        />
        <FieldError id="email-error" code={errors.email} />
      </div>
      <div>
        <p className={labelClass}>{t("fields.employeeCode")}</p>
        <p className="font-medium">{assignedCode}</p>
        <p className="mt-1 text-sm text-muted">{t("fields.codeHint")}</p>
      </div>
      <div>
        <label htmlFor="departmentId" className={labelClass}>
          {t("fields.department")}
        </label>
        <Select
          id="departmentId"
          name="departmentId"
          value={departmentId}
          onChange={(event) => handleDepartmentChange(event.target.value)}
          aria-invalid={!!errors.departmentId}
          aria-describedby={
            errors.departmentId ? "departmentId-error" : undefined
          }
        >
          <option value="">{t("fields.noDepartment")}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </Select>
        <FieldError id="departmentId-error" code={errors.departmentId} />
      </div>
      <div>
        <label htmlFor="positionId" className={labelClass}>
          {t("fields.position")}
        </label>
        <Select
          id="positionId"
          name="positionId"
          value={positionId}
          onChange={(event) => setPositionId(event.target.value)}
          aria-invalid={!!errors.positionId}
          aria-describedby={errors.positionId ? "positionId-error" : undefined}
        >
          <option value="">{t("fields.noPosition")}</option>
          {visiblePositions.map((position) => (
            <option key={position.id} value={position.id}>
              {position.name}
            </option>
          ))}
        </Select>
        <FieldError id="positionId-error" code={errors.positionId} />
      </div>
      <div>
        <label htmlFor="joinDate" className={labelClass}>
          {t("fields.joinDate")}
        </label>
        <DatePicker
          id="joinDate"
          name="joinDate"
          defaultValue={state.values.joinDate}
          ariaInvalid={!!errors.joinDate}
          describedBy={errors.joinDate ? "joinDate-error" : undefined}
        />
        <FieldError id="joinDate-error" code={errors.joinDate} />
      </div>
      {mode === "create" && (
        <div>
          <label htmlFor="role" className={labelClass}>
            {t("fields.role")}
          </label>
          <Select
            id="role"
            name="role"
            defaultValue={state.values.role}
            aria-invalid={!!errors.role}
            aria-describedby={errors.role ? "role-error" : undefined}
          >
            <option value="">{t("fields.roleNoAccess")}</option>
            {assignableRoles.map((role) => (
              <option key={role} value={role}>
                {rolesT(ROLE_KEYS[role])}
              </option>
            ))}
          </Select>
          <FieldError id="role-error" code={errors.role} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {isPending ? t("saving") : t("save")}
        </button>
        <Link
          href={cancelHref}
          className="rounded-full border border-border px-4 py-2.5 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
