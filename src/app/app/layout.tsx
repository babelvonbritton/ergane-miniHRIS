import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import AppShell from "@/components/AppShell";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import RoleBadge from "@/components/RoleBadge";
import ThemeToggle from "@/components/ThemeToggle";
import { signOutAction } from "@/lib/actions";
import { loadEffectiveAccess } from "@/lib/effective-access";
import { requireSession } from "@/lib/auth-helpers";
import { maskEmail } from "@/lib/mask-email";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaCompanyRepository } from "@/lib/prisma-repositories";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const tNav = await getTranslations("nav");
  const tApp = await getTranslations("app");
  const tFooter = await getTranslations("footer");
  const year = new Date().getFullYear();
  const cookieStore = await cookies();
  const initialCollapsed =
    cookieStore.get("ergane-sidebar")?.value === "collapsed";
  const companyId = session.user.companyId;
  const company = companyId
    ? await new PrismaCompanyRepository(createPrismaClient()).findById(
        companyId,
      )
    : null;
  // The sidebar only shows what this user may open. Showing a
  // link the page then refuses just flashes the user back to the
  // dashboard, so a module sits out here whenever its effective
  // level is none.
  const { access } = companyId
    ? await loadEffectiveAccess(session.user.id, session.user.role, companyId)
    : { access: null };
  const links = [
    { href: "/app", label: tNav("dashboard"), icon: "dashboard" as const },
    ...(access && access.EMPLOYEES !== "NONE"
      ? [
          {
            href: "/app/employees",
            label: tNav("employees"),
            icon: "employees" as const,
          },
        ]
      : []),
    ...(access && access.ATTENDANCE !== "NONE"
      ? [
          {
            href: "/app/attendance",
            label: tNav("attendance"),
            icon: "attendance" as const,
          },
        ]
      : []),
    ...(access && access.LEAVE !== "NONE"
      ? [{ href: "/app/leave", label: tNav("leave"), icon: "leave" as const }]
      : []),
    ...(access && access.PAYROLL !== "NONE"
      ? [
          {
            href: "/app/payroll",
            label: tNav("payroll"),
            icon: "payroll" as const,
          },
        ]
      : []),
    ...(access && access.RECRUITMENT !== "NONE"
      ? [
          {
            href: "/app/recruitment",
            label: tNav("recruitment"),
            icon: "recruitment" as const,
          },
        ]
      : []),
    ...(access && access.SETTINGS !== "NONE"
      ? [
          {
            href: "/app/settings",
            label: tNav("settings"),
            icon: "settings" as const,
          },
        ]
      : []),
  ];
  return (
    <AppShell
      links={links}
      initialCollapsed={initialCollapsed}
      header={
        <>
          <span className="me-auto flex min-w-0 items-center gap-2">
            {company && (
              <span className="max-w-40 truncate text-sm font-medium sm:max-w-64">
                {company.name}
              </span>
            )}
            <span className="truncate text-sm text-muted">
              {maskEmail(session.user.email ?? "")}
            </span>
            <RoleBadge role={session.user.role} />
          </span>
          <LanguageSwitcher />
          <ThemeToggle />
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-full border border-border px-3 py-1.5 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              {tApp("signOut")}
            </button>
          </form>
        </>
      }
      footer={tFooter("copyright", { year })}
    >
      {children}
    </AppShell>
  );
}
