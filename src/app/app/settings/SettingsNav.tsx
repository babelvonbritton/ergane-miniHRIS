import { getTranslations } from "next-intl/server";
import Link from "next/link";

export default async function SettingsNav({
  current,
}: {
  current: "profile" | "users" | "audit" | "errorLog" | "featureAccess";
}) {
  const t = await getTranslations("settings");
  const links = [
    { href: "/app/settings", label: t("profile"), key: "profile" as const },
    { href: "/app/settings/users", label: t("users"), key: "users" as const },
    {
      href: "/app/settings/audit-log",
      label: t("auditLog"),
      key: "audit" as const,
    },
    {
      href: "/app/settings/error-log",
      label: t("errorLog"),
      key: "errorLog" as const,
    },
    {
      href: "/app/settings/feature-access",
      label: t("featureAccess"),
      key: "featureAccess" as const,
    },
  ];
  return (
    <nav
      aria-label={t("sections")}
      className="mt-4 flex flex-wrap gap-2"
    >
      {links.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          aria-current={link.key === current ? "page" : undefined}
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95 aria-[current=page]:bg-button-primary aria-[current=page]:text-button-primary-text"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
