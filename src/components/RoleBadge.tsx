import { getTranslations } from "next-intl/server";
import type { Role } from "@/generated/client";

const ROLE_KEYS: Record<Role, string> = {
  C_LEVEL: "cLevel",
  DIRECTOR: "director",
  HR: "hr",
  MANAGER: "manager",
  EMPLOYEE: "employee",
};

export default async function RoleBadge({ role }: { role: Role }) {
  const t = await getTranslations("roles");
  return (
    <span className="shrink-0 rounded-full border border-ergane-gold/40 bg-ergane-gold/10 px-2.5 py-1 text-xs font-medium">
      {t(ROLE_KEYS[role])}
    </span>
  );
}
