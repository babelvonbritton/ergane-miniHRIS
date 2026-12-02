// The message key for a role's label, shared by the settings
// screens so the two never drift: the grant form once mapped
// OWNER to "employee" by falling through a ternary without an
// OWNER case, so the role picker showed Employee twice.
import type { Role } from "@/generated/client";

const ROLE_LABEL_KEYS: Record<Role, string> = {
  OWNER: "owner",
  C_LEVEL: "cLevel",
  DIRECTOR: "director",
  HR: "hr",
  MANAGER: "manager",
  EMPLOYEE: "employee",
};

export function roleLabelKey(role: Role): string {
  return ROLE_LABEL_KEYS[role];
}
