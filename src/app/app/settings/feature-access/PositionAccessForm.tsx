"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import RoleBadge from "@/components/RoleBadge";
import {
  PERMISSION_CATALOG,
  type Permission,
  type PermissionModule,
} from "@/lib/permissions";
import type { PositionHolderRecord } from "@/lib/repositories";
import { savePositionAccess } from "./actions";

// The module names come from the nav translations, so the card
// and the sidebar always call a module the same thing.
const MODULE_NAV_KEYS: Record<
  PermissionModule,
  "employees" | "attendance" | "leave" | "payroll" | "recruitment" | "settings"
> = {
  employees: "employees",
  attendance: "attendance",
  leave: "leave",
  payroll: "payroll",
  recruitment: "recruitment",
  settings: "settings",
};

export default function PositionAccessForm({
  positionId,
  positionName,
  holders,
  initialPermissions,
  storedPermissions,
  actorPermissions,
  editable,
}: {
  positionId: string;
  positionName: string;
  holders: PositionHolderRecord[];
  initialPermissions: Record<Permission, boolean>;
  storedPermissions: Permission[];
  actorPermissions: ReadonlySet<Permission>;
  editable: boolean;
}) {
  const t = useTranslations("featureAccess");
  const tNav = useTranslations("nav");
  const tSettings = useTranslations("settings");
  const [state, formAction, isPending] = useActionState(
    savePositionAccess.bind(null, positionId),
    { ok: false, mode: null, errors: {} },
  );
  const [permissions, setPermissions] = useState(initialPermissions);
  const [prevPermissions, setPrevPermissions] = useState(initialPermissions);
  if (initialPermissions !== prevPermissions) {
    setPrevPermissions(initialPermissions);
    setPermissions(initialPermissions);
  }
  const stored = new Set(storedPermissions);
  const headingId = `position-${positionId}`;
  return (
    <section
      aria-labelledby={headingId}
      className="mt-6 rounded-xl border border-border bg-surface p-4"
    >
      <h3 id={headingId} className="text-lg font-medium">
        {positionName}
      </h3>
      <p className="mt-1 text-sm font-medium text-muted">{t("holders")}</p>
      {holders.length === 0 ? (
        <p className="mt-1 text-sm text-muted">{t("noHolders")}</p>
      ) : (
        <ul className="mt-2">
          {holders.map((holder) => (
            <li
              key={holder.id}
              className="flex flex-wrap items-center gap-2 border-b border-border py-1.5 text-sm last:border-b-0"
            >
              <span>
                {holder.fullName} ({holder.employeeCode})
              </span>
              {holder.role ? (
                <RoleBadge role={holder.role} />
              ) : (
                <span className="text-muted">—</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {!editable && (
        <>
          <p className="mt-4 text-sm text-muted">{t("managerReadOnly")}</p>
          <div className="mt-3 flex flex-col gap-2">
            {PERMISSION_CATALOG.map(({ module, sections }) => {
              const granted = sections.flatMap((section) =>
                section.permissions.filter(
                  (permission) => permissions[permission],
                ),
              );
              return (
                <details
                  key={module}
                  className="group rounded-lg border border-border"
                >
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-90"
                    >
                      <path
                        d="M6 3l5 5-5 5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>{tNav(MODULE_NAV_KEYS[module])}</span>
                    <span className="font-normal text-muted">
                      {t("grantedCount", {
                        granted: granted.length,
                        total: sections.reduce(
                          (count, section) =>
                            count + section.permissions.length,
                          0,
                        ),
                      })}
                    </span>
                  </summary>
                  {granted.length === 0 ? (
                    <p className="border-t border-border px-3 py-2 text-sm text-muted">
                      {t("noneGranted")}
                    </p>
                  ) : (
                    <ul className="border-t border-border px-3 py-2">
                      {granted.map((permission) => (
                        <li key={permission} className="py-1 text-sm">
                          {t(`permissions.${permission}`)}
                          {!stored.has(permission) && (
                            <span className="text-muted">
                              {" "}
                              ({t("template")})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              );
            })}
          </div>
        </>
      )}
      {editable && (
        <form action={formAction} className="mt-4">
          <div className="flex flex-col gap-2">
            {PERMISSION_CATALOG.map(({ module, sections }) => {
              const grantedCount = sections.reduce(
                (count, section) =>
                  count +
                  section.permissions.filter(
                    (permission) => permissions[permission],
                  ).length,
                0,
              );
              const totalCount = sections.reduce(
                (count, section) => count + section.permissions.length,
                0,
              );
              return (
                <details
                  key={module}
                  className="group rounded-lg border border-border"
                >
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-90"
                    >
                      <path
                        d="M6 3l5 5-5 5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>{tNav(MODULE_NAV_KEYS[module])}</span>
                    <span className="font-normal text-muted">
                      {t("grantedCount", {
                        granted: grantedCount,
                        total: totalCount,
                      })}
                    </span>
                  </summary>
                  <div className="border-t border-border px-3 py-2">
                    {sections.map((section) => (
                      <div key={section.key} className="py-2">
                        <p className="text-sm font-medium">
                          {t(`sections.${module}.${section.key}`)}
                        </p>
                        <ul className="mt-1">
                          {section.permissions.map((permission) => {
                            const held = actorPermissions.has(permission);
                            const checked = permissions[permission];
                            return (
                              <li key={permission}>
                                <label
                                  className={`flex items-center gap-2 py-1 text-sm ${
                                    held ? "" : "text-muted"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    name={`perm-${permission}`}
                                    value="true"
                                    checked={checked}
                                    disabled={!held}
                                    onChange={(event) =>
                                      setPermissions({
                                        ...permissions,
                                        [permission]: event.target.checked,
                                      })
                                    }
                                    className="h-4 w-4 shrink-0 accent-ergane-navy disabled:opacity-50"
                                  />
                                  {/* An unchecked box submits nothing,
                                  so this carries the false; a box the
                                  granter cannot touch is disabled and
                                  never submits, so this carries its
                                  stored value instead. */}
                                  <input
                                    type="hidden"
                                    name={`perm-${permission}`}
                                    value={held ? "false" : String(checked)}
                                  />
                                  <span>
                                    {t(`permissions.${permission}`)}
                                    {!stored.has(permission) && (
                                      <span className="text-muted">
                                        {" "}
                                        ({t("template")})
                                      </span>
                                    )}
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="mt-4 rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
          >
            {tSettings("save")}
          </button>
          {state.errors.form && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {t(`errors.${state.errors.form}`)}
            </p>
          )}
          {state.ok && (
            <p role="status" className="mt-2 text-sm text-muted">
              {state.mode === "applied" ? t("applied") : t("proposed")}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
