"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import RoleBadge from "@/components/RoleBadge";
import Select from "@/components/Select";
import { FEATURE_MODULES } from "@/lib/access";
import type { ModuleAccessMap } from "@/lib/feature-access";
import type {
  FeatureLevel,
  FeatureModule,
} from "@/generated/client";
import type { PositionHolderRecord } from "@/lib/repositories";
import { savePositionAccess } from "./actions";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";

// The module names come from the nav translations, so the card
// and the sidebar always call a module the same thing.
const MODULE_NAV_KEYS: Record<
  FeatureModule,
  "employees" | "attendance" | "leave" | "payroll" | "recruitment" | "settings"
> = {
  EMPLOYEES: "employees",
  ATTENDANCE: "attendance",
  LEAVE: "leave",
  PAYROLL: "payroll",
  RECRUITMENT: "recruitment",
  SETTINGS: "settings",
};

function levelLabelKey(level: FeatureLevel): string {
  return level === "MANAGE"
    ? "levelManage"
    : level === "VIEW"
      ? "levelView"
      : "levelNone";
}

export default function PositionAccessForm({
  positionId,
  positionName,
  holders,
  initialLevels,
  storedModules,
  editable,
}: {
  positionId: string;
  positionName: string;
  holders: PositionHolderRecord[];
  initialLevels: ModuleAccessMap;
  storedModules: FeatureModule[];
  editable: boolean;
}) {
  const t = useTranslations("featureAccess");
  const tNav = useTranslations("nav");
  const tSettings = useTranslations("settings");
  const [state, formAction, isPending] = useActionState(
    savePositionAccess.bind(null, positionId),
    { ok: false, mode: null, errors: {} },
  );
  const [levels, setLevels] = useState(initialLevels);
  const [prevLevels, setPrevLevels] = useState(initialLevels);
  if (initialLevels !== prevLevels) {
    setPrevLevels(initialLevels);
    setLevels(initialLevels);
  }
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
          <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_MODULES.map((module) => (
              <div
                key={module}
                className="flex items-baseline justify-between gap-2 rounded-lg border border-border px-3 py-2"
              >
                <dt className="text-sm font-medium">{tNav(MODULE_NAV_KEYS[module])}</dt>
                <dd className="text-sm text-muted">
                  {t(levelLabelKey(levels[module]))}
                  {!storedModules.includes(module) && (
                    <span> ({t("template")})</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {editable && (
        <form action={formAction} className="mt-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_MODULES.map((module) => (
              <label key={module} className="flex flex-col gap-1 text-sm font-medium">
                <span>
                  {tNav(MODULE_NAV_KEYS[module])}
                  {!storedModules.includes(module) && (
                    <span className="font-normal text-muted">
                      {" "}
                      ({t("template")})
                    </span>
                  )}
                </span>
                <Select
                  id={`level-${positionId}-${module}`}
                  name={`level-${module}`}
                  value={levels[module]}
                  onChange={(event) =>
                    setLevels({
                      ...levels,
                      [module]: event.target.value as FeatureLevel,
                    })
                  }
                  className={inputClass}
                >
                  {(["NONE", "VIEW", "MANAGE"] as FeatureLevel[]).map(
                    (level) => (
                      <option key={level} value={level}>
                        {t(levelLabelKey(level))}
                      </option>
                    ),
                  )}
                </Select>
              </label>
            ))}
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
