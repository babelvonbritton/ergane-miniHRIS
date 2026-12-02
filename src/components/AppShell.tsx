"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import AppNav, { type NavLink } from "./AppNav";
import ErganeLockup from "./ErganeLockup";

// The app shell: a sidebar that stays put while the content
// scrolls, and that the user can collapse for more room. The
// choice is kept in a cookie (ergane-sidebar) so the server
// renders the same state on the next visit instead of flashing
// the expanded sidebar first.
const SIDEBAR_COOKIE = "ergane-sidebar";

function ChevronIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={collapsed ? "rotate-180" : ""}
    >
      <path d="m14 6-6 6 6 6" />
    </svg>
  );
}

export default function AppShell({
  links,
  initialCollapsed,
  header,
  switcher,
  footer,
  children,
}: {
  links: NavLink[];
  initialCollapsed: boolean;
  header: ReactNode;
  // The company switcher, rendered at the start of the header;
  // only present for users who hold OWNER in at least one
  // company (the layout decides).
  switcher?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("app");
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie =
      `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; ` +
      `max-age=31536000; path=/; SameSite=Lax`;
  }

  return (
    <div
      className={`min-h-dvh md:grid ${
        collapsed
          ? "md:grid-cols-[4.25rem_minmax(0,1fr)]"
          : "md:grid-cols-[15rem_minmax(0,1fr)]"
      }`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-border p-4 md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:justify-start md:gap-6 md:overflow-y-auto md:border-b-0 md:border-e md:p-4">
        <div
          className={`flex items-center gap-3 ${
            collapsed ? "md:flex-col md:justify-center" : ""
          }`}
        >
          {collapsed ? (
            <>
              <ErganeLockup className="w-40 md:hidden" />
              <Image
                src="/images/ergane-app-icon-192.png"
                alt="Ergane"
                width={40}
                height={40}
                priority
                className="hidden h-10 w-10 shrink-0 rounded-lg md:block"
              />
            </>
          ) : (
            <ErganeLockup className="w-40" />
          )}
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-label={
              collapsed ? t("expandSidebar") : t("collapseSidebar")
            }
            title={collapsed ? t("expandSidebar") : t("collapseSidebar")}
            className="hidden shrink-0 rounded-full border border-border p-2 hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95 md:block"
          >
            <ChevronIcon collapsed={collapsed} />
          </button>
        </div>
        <AppNav links={links} collapsed={collapsed} />
      </div>
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-end gap-2 border-b border-border p-3">
          {switcher}
          {header}
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
        <footer className="border-t border-border p-4 text-center text-sm text-muted">
          {footer}
        </footer>
      </div>
    </div>
  );
}
