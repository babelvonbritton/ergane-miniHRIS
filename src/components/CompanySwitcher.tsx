// The company switcher, shown in the app header to users who
// hold OWNER in at least one company. It lists their companies
// as forms that post to the switch action, plus a link to create
// a new company. A short list users Tab through: the navigation
// variant, not a menu, so it needs no focusgroup or menu roles.
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { switchCompanyAction } from "@/lib/actions";
import type { MembershipWithCompany } from "@/lib/repositories";

export default function CompanySwitcher({
  memberships,
  currentCompanyId,
}: {
  memberships: MembershipWithCompany[];
  currentCompanyId: string;
}) {
  const t = useTranslations("companies");
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const current =
    memberships.find((m) => m.companyId === currentCompanyId) ??
    memberships[0];

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open ]);

  return (
    <div className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={t("switcherLabel")}
        className="flex max-w-44 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95 sm:max-w-56"
      >
        <span className="min-w-0 truncate font-medium">
          {current?.companyName}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 motion-safe:transition-transform motion-safe:duration-150 ${open ? "rotate-180" : ""}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div
          ref={panelRef}
          className="absolute left-0 z-50 mt-2 w-64 rounded-xl border border-border bg-surface shadow-lg"
        >
          <ul className="max-h-72 overflow-y-auto p-1.5">
            {memberships.map((membership) => {
              const isCurrent = membership.companyId === currentCompanyId;
              return (
                <li key={membership.companyId}>
                  <form action={switchCompanyAction}>
                    <input
                      type="hidden"
                      name="companyId"
                      value={membership.companyId}
                    />
                    <button
                      type="submit"
                      disabled={isCurrent}
                      aria-current={isCurrent ? "true" : undefined}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start text-sm hover:bg-border/50 disabled:cursor-default disabled:opacity-70 motion-safe:transition-all motion-safe:duration-150"
                    >
                      <span className="min-w-0 truncate">
                        {membership.companyName}
                      </span>
                      {isCurrent && (
                        <span aria-hidden="true" className="shrink-0">
                          ✓
                        </span>
                      )}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-border p-1.5">
            <Link
              href="/app/companies/new"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150"
            >
              {t("newCompany")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
