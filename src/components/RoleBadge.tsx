"use client";

// A small gold pill showing a role. This is a Client Component
// on purpose: it is rendered from Client Components (the settings
// user rows) as well as Server Components (the app header, the
// audit log). It used to be an async Server Component, and every
// page that rendered it from a Client Component crashed on every
// load, so it must stay a plain function using the client
// translations hook.
import { useTranslations } from "next-intl";
import type { Role } from "@/generated/client";

const ROLE_KEYS: Record<Role, string> = {
  OWNER: "owner",
  C_LEVEL: "cLevel",
  DIRECTOR: "director",
  HR: "hr",
  MANAGER: "manager",
  EMPLOYEE: "employee",
};

export default function RoleBadge({ role }: { role: Role }) {
  const t = useTranslations("roles");
  return (
    <span className="shrink-0 rounded-full border border-ergane-gold/40 bg-ergane-gold/10 px-2.5 py-1 text-xs font-medium">
      {t(ROLE_KEYS[role])}
    </span>
  );
}
