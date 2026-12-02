// Loads one user's effective permissions: their role template,
// with the rows of their linked employee's position winning per
// permission. A user with no linked employee gets the template
// alone. `explicit` names the permissions the position granted
// with a row, so callers can tell a granted permission from a
// template permission.
import type { Role } from "@/generated/client";
import {
  resolveEffectivePermissions,
  type Permission,
  type PositionPermissionRow,
} from "./permissions";
import { createPrismaClient } from "./prisma";
import {
  PrismaEmployeeRepository,
  PrismaPositionPermissionRepository,
} from "./prisma-repositories";

export async function loadEffectiveAccess(
  userId: string,
  role: Role,
  companyId: string,
): Promise<{
  permissions: ReadonlySet<Permission>;
  explicit: ReadonlySet<Permission>;
}> {
  const client = createPrismaClient();
  const employee = await new PrismaEmployeeRepository(client).findByUserId(
    userId,
    companyId,
  );
  if (!employee)
    return {
      permissions: resolveEffectivePermissions(role, []),
      explicit: new Set(),
    };
  const rows: PositionPermissionRow[] =
    await new PrismaPositionPermissionRepository(client).listByPosition(
      employee.position.id,
      companyId,
    );
  return {
    permissions: resolveEffectivePermissions(role, rows),
    explicit: new Set(
      rows.filter((row) => row.granted).map((row) => row.permission),
    ),
  };
}
