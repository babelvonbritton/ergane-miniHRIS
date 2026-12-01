"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import type { Role } from "@/generated/client";
import {
  hireApplicantAction,
  type HireFormState,
} from "../../../actions";
import type { HireFormValues } from "@/lib/recruitment-validation";
import DatePicker from "@/components/DatePicker";
import Select from "@/components/Select";

const labelClass = "mb-1 block text-sm font-medium";
const errorClass = "mt-1 text-sm text-danger";

const ROLE_KEYS: Record<Role, string> = {
  OWNER: "owner",
  C_LEVEL: "cLevel",
  DIRECTOR: "director",
  HR: "hr",
  MANAGER: "manager",
  EMPLOYEE: "employee",
};

function FieldError({ id, code }: { id: string; code?: string }) {
  const t = useTranslations("recruitment");
  if (!code) return null;
  return (
    <p id={id} className={errorClass}>
      {t(`errors.${code}`)}
    </p>
  );
}

export default function HireForm({
  applicantId,
  applicant,
  initialValues,
  departments,
  positions,
  assignableRoles,
  cancelHref,
}: {
  applicantId: string;
  applicant: { fullName: string; email: string };
  initialValues: HireFormValues;
  departments: { id: string; name: string }[];
  positions: { id: string; name: string; departmentId: string | null }[];
  assignableRoles: Role[];
  cancelHref: string;
}) {
  const t = useTranslations("recruitment");
  const rolesT = useTranslations("roles");
  const [state, formAction, isPending] = useActionState<HireFormState, FormData>(
    hireApplicantAction.bind(null, applicantId),
    { ok: false, errors: {}, values: initialValues },
  );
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
  const errors = state.errors;
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-5">
      {errors.form && (
        <p role="alert" className={errorClass}>
          {t(`errors.${errors.form}`)}
        </p>
      )}
      <div className="rounded-xl border border-border bg-surface p-4">
        <p className="font-medium">{applicant.fullName}</p>
        <p className="text-sm text-muted">{applicant.email}</p>
        <p className="mt-2 text-sm text-muted">{t("hireHint")}</p>
      </div>
      <div>
        <label htmlFor="departmentId" className={labelClass}>
          {t("fields.department")}
        </label>
        <Select
          id="departmentId"
          name="departmentId"
          value={departmentId}
          onChange={(event) => {
            setDepartmentId(event.target.value);
            const stillVisible = positions.some(
              (position) =>
                position.id === positionId &&
                (!event.target.value ||
                  position.departmentId === null ||
                  position.departmentId === event.target.value),
            );
            if (!stillVisible) setPositionId("");
          }}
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
          aria-describedby={
            errors.positionId ? "positionId-error" : undefined
          }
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
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {isPending ? t("saving") : t("hire")}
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
