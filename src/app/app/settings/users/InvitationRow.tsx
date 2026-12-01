"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import RoleBadge from "@/components/RoleBadge";
import { formatDateTime } from "@/lib/attendance";
import { revokeInvitationAction } from "../actions";
import type { InvitationRecord } from "@/lib/repositories";

export default function InvitationRow({
  invitation,
  locale,
  timeZone,
}: {
  invitation: InvitationRecord;
  locale: string;
  timeZone: string;
}) {
  const t = useTranslations("settings");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  function revoke() {
    setError(undefined);
    startTransition(async () => {
      const result = await revokeInvitationAction(invitation.id);
      if (!result.ok && result.error) setError(result.error);
    });
  }
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-border py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{invitation.email}</p>
        <p className="text-sm text-muted">
          {t("expires", {
            date: formatDateTime(
              new Date(invitation.expiresAt),
              locale,
              timeZone,
            ),
          })}
        </p>
      </div>
      <RoleBadge role={invitation.role} />
      <button
        type="button"
        onClick={revoke}
        disabled={isPending}
        className="rounded-full border border-border px-3 py-1.5 text-sm hover:bg-border/50 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
      >
        {t("revoke")}
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {t(`errors.${error}`)}
        </p>
      )}
    </li>
  );
}
