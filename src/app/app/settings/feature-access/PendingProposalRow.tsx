"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import RoleBadge from "@/components/RoleBadge";
import { PERMISSION_CATALOG, type Permission } from "@/lib/permissions";
import type { Role } from "@/generated/client";
import { decideProposalAction } from "./actions";

const MODULE_NAV_KEYS: Record<
  string,
  "employees" | "attendance" | "leave" | "payroll" | "recruitment" | "settings"
> = {
  employees: "employees",
  attendance: "attendance",
  leave: "leave",
  payroll: "payroll",
  recruitment: "recruitment",
  settings: "settings",
};

export type PendingProposalProps = {
  id: string;
  positionName: string;
  proposerName: string | null;
  proposerEmail: string;
  proposerRole: Role;
  permissions: Record<Permission, boolean>;
  createdAt: string;
  canDecide: boolean;
};

export default function PendingProposalRow({
  id,
  positionName,
  proposerName,
  proposerEmail,
  proposerRole,
  permissions,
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
        {PERMISSION_CATALOG.map(({ module, sections }) => {
          const granted = sections.flatMap((section) =>
            section.permissions.filter((permission) => permissions[permission]),
          );
          return (
            <div
              key={module}
              className="rounded-lg border border-border px-3 py-1.5"
            >
              <dt className="text-sm font-medium">
                {tNav(MODULE_NAV_KEYS[module])}
              </dt>
              {granted.length === 0 ? (
                <dd className="text-sm text-muted">{t("noneGranted")}</dd>
              ) : (
                <dd className="text-sm text-muted">
                  {granted
                    .map((permission) => t(`permissions.${permission}`))
                    .join(", ")}
                </dd>
              )}
            </div>
          );
        })}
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
