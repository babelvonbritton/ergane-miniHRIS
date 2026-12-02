import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import AppShell from "@/components/AppShell";
import CompanySwitcher from "@/components/CompanySwitcher";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import RoleBadge from "@/components/RoleBadge";
import ThemeToggle from "@/components/ThemeToggle";
import { signOutAction } from "@/lib/actions";
import { requireCompany, requireSession } from "@/lib/auth-helpers";
import { isOwnerAnywhere } from "@/lib/company-context";
import { loadEffectiveAccess } from "@/lib/effective-access";
import { permissionsOfModule } from "@/lib/permissions";
import { maskEmail } from "@/lib/mask-email";
import { enterTenantContext } from "@/lib/tenant-context";

export default async function AppLayout({ children }: { children: ReactNode }) {
  // The tenant context is entered here for the whole request,
  // so every query the page runs after this point runs under
  // the current company.
  const session = await requireSession();
  const context = await requireCompany();
  enterTenantContext({ userId: context.userId, companyId: context.companyId });
  const tNav = await getTranslations("nav");
  const tApp = await getTranslations("app");
  const tFooter = await getTranslations("footer");
  const year = new Date().getFullYear();
  const cookieStore = await cookies();
  const initialCollapsed =
    cookieStore.get("ergane-sidebar")?.value === "collapsed";
  // The sidebar only shows what this user may open. Showing a
  // link the page then refuses just flashes the user back to the
  // dashboard, so a module sits out here whenever the user holds
  // no permission in it at all. Settings is the exception: the
  // feature access page is open to managers by role, but the
  // sidebar link only appears for the settings pages that were
  // always gated on manage.
  const { permissions } = await loadEffectiveAccess(
    context.userId,
    context.role,
    context.companyId,
  );
  const hasAny = (module: "employees" | "attendance" | "leave" | "payroll" | "recruitment") =>
    permissionsOfModule(module).some((permission) =>
      permissions.has(permission),
    );
  const hasSettingsLink = (
    [
      "settings.profile.view",
      "settings.users.view",
      "settings.audit.view",
    ] as const
  ).some((permission) => permissions.has(permission));
  const links = [
    { href: "/app", label: tNav("dashboard"), icon: "dashboard" as const },
    ...(hasAny("employees")
      ? [
          {
            href: "/app/employees",
            label: tNav("employees"),
            icon: "employees" as const,
          },
        ]
      : []),
    ...(hasAny("attendance")
      ? [
          {
            href: "/app/attendance",
            label: tNav("attendance"),
            icon: "attendance" as const,
          },
        ]
      : []),
    ...(hasAny("leave")
      ? [{ href: "/app/leave", label: tNav("leave"), icon: "leave" as const }]
      : []),
    ...(hasAny("payroll")
      ? [
          {
            href: "/app/payroll",
            label: tNav("payroll"),
            icon: "payroll" as const,
          },
        ]
      : []),
    ...(hasAny("recruitment")
      ? [
          {
            href: "/app/recruitment",
            label: tNav("recruitment"),
            icon: "recruitment" as const,
          },
        ]
      : []),
    ...(hasSettingsLink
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
      switcher={
        isOwnerAnywhere(context.memberships) ? (
          <CompanySwitcher
            memberships={context.memberships}
            currentCompanyId={context.companyId}
          />
        ) : undefined
      }
      header={
        <>
          <span className="me-auto flex min-w-0 items-center gap-2">
            {/* The company name lives in the switcher button for
            Owners, so showing it again here just duplicates it
            and crowds the header. Users without a switcher (one
            company, no OWNER anywhere) still get the name here. */}
            {isOwnerAnywhere(context.memberships) ? null : (
              <span className="max-w-40 truncate text-sm font-medium sm:max-w-64">
                {context.companyName}
              </span>
            )}
            <span className="truncate text-sm text-muted">
              {maskEmail(session.user.email ?? "")}
            </span>
            <RoleBadge role={context.role} />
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
