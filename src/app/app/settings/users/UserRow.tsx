"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import RoleBadge from "@/components/RoleBadge";
import Select from "@/components/Select";
import type { Role } from "@/generated/client";
import {
  changeUserRoleAction,
  setUserActiveAction,
} from "../actions";
import type { CompanyUserRecord } from "@/lib/repositories";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";

function roleLabelKey(role: string): string {
  return role === "OWNER"
    ? "owner"
    : role === "C_LEVEL"
    ? "cLevel"
    : role === "DIRECTOR"
      ? "director"
      : role === "HR"
        ? "hr"
        : role === "MANAGER"
          ? "manager"
          : "employee";
}

export default function UserRow({
  user,
  roles,
  isSelf,
}: {
  user: CompanyUserRecord;
  roles: string[];
  isSelf: boolean;
}) {
  const t = useTranslations("settings");
  const tRoles = useTranslations("roles");
  const [state, formAction, isPending] = useActionState(
    changeUserRoleAction.bind(null, user.id),
    { ok: false, errors: {} },
  );
  const [role, setRole] = useState(user.role);
  const [prevRole, setPrevRole] = useState(user.role);
  if (user.role !== prevRole) {
    setPrevRole(user.role);
    setRole(user.role);
  }
  const [isActivePending, startTransition] = useTransition();
  const [activeError, setActiveError] = useState<string | undefined>();
  function toggleActive() {
    setActiveError(undefined);
    startTransition(async () => {
      const result = await setUserActiveAction(user.id, !user.active);
      if (!result.ok && result.error) setActiveError(result.error);
    });
  }
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-border py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{user.email}</p>
        <p className="text-sm text-muted">
          {user.employee
            ? `${user.employee.fullName} (${user.employee.employeeCode})${user.employee.positionName ? ` · ${user.employee.positionName}` : ""}`
            : "—"}
        </p>
      </div>
      <RoleBadge role={user.role} />
      <span className="text-sm text-muted">
        {user.active ? t("active") : t("deactivated")}
      </span>
      {!isSelf && (
        <>
          <form action={formAction} className="flex items-center gap-2">
            <label className="sr-only" htmlFor={`role-${user.id}`}>
              {t("changeRole")}
            </label>
            <Select
              id={`role-${user.id}`}
              name="role"
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
              aria-invalid={Boolean(state.errors.role)}
              className={`${inputClass} w-36`}
            >
              {roles.map((roleKey) => (
                <option key={roleKey} value={roleKey}>
                  {tRoles(roleLabelKey(roleKey))}
                </option>
              ))}
            </Select>
            <button
              type="submit"
              disabled={isPending || role === user.role}
              className="rounded-full border border-border px-3 py-1.5 text-sm hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              {t("changeRole")}
            </button>
          </form>
          <button
            type="button"
            onClick={toggleActive}
            disabled={isActivePending}
            className="rounded-full border border-border px-3 py-1.5 text-sm hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {user.active ? t("deactivate") : t("reactivate")}
          </button>
        </>
      )}
      {(state.errors.form ?? activeError) && (
        <p role="alert" className="w-full text-sm text-danger">
          {t(`errors.${state.errors.form ?? activeError}`)}
        </p>
      )}
      {state.ok && (
        <p role="status" className="w-full text-sm text-muted">
          {t("saved")}
        </p>
      )}
    </li>
  );
}
