import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import AppNav from "@/components/AppNav";
import ErganeLockup from "@/components/ErganeLockup";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import RoleBadge from "@/components/RoleBadge";
import ThemeToggle from "@/components/ThemeToggle";
import { signOutAction } from "@/lib/actions";
import { requireSession } from "@/lib/auth-helpers";
import { maskEmail } from "@/lib/mask-email";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const tNav = await getTranslations("nav");
  const tApp = await getTranslations("app");
  const tFooter = await getTranslations("footer");
  const year = new Date().getFullYear();
  const links = [
    { href: "/app", label: tNav("dashboard") },
    { href: "/app/employees", label: tNav("employees") },
    { href: "/app/attendance", label: tNav("attendance") },
    { href: "/app/leave", label: tNav("leave") },
    { href: "/app/payroll", label: tNav("payroll") },
    { href: "/app/recruitment", label: tNav("recruitment") },
    { href: "/app/settings", label: tNav("settings") },
  ];
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <div className="flex items-center justify-between gap-4 border-b border-border p-4 md:flex-col md:items-stretch md:justify-start md:border-b-0 md:border-e">
        <div className="flex items-center gap-3">
          <ErganeLockup className="w-40" />
        </div>
        <AppNav links={links} />
      </div>
      <div className="flex min-h-dvh flex-col">
        <header className="flex flex-wrap items-center justify-end gap-2 border-b border-border p-3">
          <span className="me-auto flex min-w-0 items-center gap-2">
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
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
        <footer className="border-t border-border p-4 text-center text-sm text-muted">
          {tFooter("copyright", { year })}
        </footer>
      </div>
    </div>
  );
}
