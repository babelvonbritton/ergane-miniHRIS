"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import Select from "@/components/Select";
import {
  grantEmployeeAccess,
  type GrantAccessFormState,
} from "../actions";

function FieldError({ code }: { code: string | undefined }) {
  const t = useTranslations("settings");
  if (!code) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {t(`errors.${code}`)}
    </p>
  );
}

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";

export default function GrantAccessForm({
  employees,
  roles,
}: {
  employees: { id: string; fullName: string; employeeCode: string }[];
  roles: string[];
}) {
  const t = useTranslations("settings");
  const tRoles = useTranslations("roles");
  const [state, formAction, isPending] = useActionState<
    GrantAccessFormState,
    FormData
  >(grantEmployeeAccess, {
    ok: false,
    mode: null,
    errors: {},
    values: { employeeId: "", role: "" },
  });
  const [employeeId, setEmployeeId] = useState("");
  const [role, setRole] = useState("");
  // Clear the pickers after a successful grant.
  const [prevOk, setPrevOk] = useState(false);
  if (state.ok && !prevOk) {
    setPrevOk(true);
    setEmployeeId("");
    setRole("");
  } else if (!state.ok && prevOk) {
    setPrevOk(false);
  }
  if (employees.length === 0) {
    return (
      <p className="mt-3 text-sm text-muted">
        {t("noEmployeesWithoutAccess")}
      </p>
    );
  }
  return (
    <form action={formAction} className="mt-4 flex max-w-xl flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium">
          {t("employee")}
          <Select
            name="employeeId"
            value={employeeId}
            onChange={(event) => setEmployeeId(event.target.value)}
            aria-invalid={Boolean(state.errors.employeeId)}
            className={inputClass}
          >
            <option value="">{t("employee")}</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName} ({employee.employeeCode})
              </option>
            ))}
          </Select>
        </label>
        <label className="flex w-40 flex-col gap-1 text-sm font-medium">
          {t("role")}
          <Select
            name="role"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            aria-invalid={Boolean(state.errors.role)}
            className={inputClass}
          >
            <option value="">{t("role")}</option>
            {roles.map((roleKey) => (
              <option key={roleKey} value={roleKey}>
                {tRoles(
                  roleKey === "C_LEVEL"
                    ? "cLevel"
                    : roleKey === "DIRECTOR"
                      ? "director"
                      : roleKey === "HR"
                        ? "hr"
                        : roleKey === "MANAGER"
                          ? "manager"
                          : "employee",
                )}
              </option>
            ))}
          </Select>
        </label>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {isPending ? t("saving") : t("grantAccess")}
        </button>
      </div>
      <FieldError code={state.errors.employeeId} />
      <FieldError code={state.errors.role} />
      <FieldError code={state.errors.form} />
      {state.ok && (
        <p role="status" className="text-sm text-muted">
          {state.mode === "role" ? t("grantedRole") : t("grantedInvitation")}
        </p>
      )}
    </form>
  );
}
