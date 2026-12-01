"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import RoleBadge from "@/components/RoleBadge";
import { FEATURE_MODULES } from "@/lib/access";
import type {
  FeatureLevel,
  FeatureModule,
  Role,
} from "@/generated/client";
import type { ModuleAccessMap } from "@/lib/feature-access";
import { decideProposalAction } from "./actions";

function levelLabelKey(level: FeatureLevel): string {
  return level === "MANAGE"
    ? "levelManage"
    : level === "VIEW"
      ? "levelView"
      : "levelNone";
}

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

export type PendingProposalProps = {
  id: string;
  positionName: string;
  proposerName: string | null;
  proposerEmail: string;
  proposerRole: Role;
  levels: ModuleAccessMap;
  createdAt: string;
  canDecide: boolean;
};

export default function PendingProposalRow({
  id,
  positionName,
  proposerName,
  proposerEmail,
  proposerRole,
  levels,
  createdAt,
  canDecide,
}: PendingProposalProps) {
  const t = useTranslations("featureAccess");
  const tNav = useTranslations("nav");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  const [decided, setDecided] = useState<"approve" | "reject" | null>(null);

  function decide(decision: "approve" | "reject") {
    setError(undefined);
    startTransition(async () => {
      const result = await decideProposalAction(id, decision);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDecided(decision);
    });
  }

  if (decided) {
    return (
      <li className="border-b border-border py-3 last:border-b-0">
        <p role="status" className="text-sm text-muted">
          {decided === "approve" ? t("approved") : t("rejected")}
        </p>
      </li>
    );
  }

  return (
    <li className="border-b border-border py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{positionName}</p>
        <span className="text-sm text-muted">
          {t("proposer")}: {proposerName ?? proposerEmail} ({proposerEmail})
        </span>
        <RoleBadge role={proposerRole} />
        <span className="text-sm text-muted">{createdAt}</span>
      </div>
      <dl className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURE_MODULES.map((module) => (
          <div
            key={module}
            className="flex items-baseline justify-between gap-2 rounded-lg border border-border px-3 py-1.5"
          >
            <dt className="text-sm font-medium">
              {tNav(MODULE_NAV_KEYS[module])}
            </dt>
            <dd className="text-sm text-muted">
              {t(levelLabelKey(levels[module]))}
            </dd>
          </div>
        ))}
      </dl>
      {canDecide && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => decide("approve")}
            disabled={isPending}
            className="rounded-full bg-button-primary px-4 py-1.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("approve")}
          </button>
          <button
            type="button"
            onClick={() => decide("reject")}
            disabled={isPending}
            className="rounded-full border border-border px-4 py-1.5 text-sm hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("reject")}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {t(`errors.${error}`)}
        </p>
      )}
    </li>
  );
}
