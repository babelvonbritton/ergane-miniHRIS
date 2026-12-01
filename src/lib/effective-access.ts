import type { Role } from "@/generated/client";
import type { FeatureModule } from "@/generated/client";
import {
  resolveEffectiveAccess,
  type ModuleAccessMap,
} from "./feature-access";
import { createPrismaClient } from "./prisma";
import {
  PrismaEmployeeRepository,
  PrismaPositionFeatureAccessRepository,
} from "./prisma-repositories";

// Loads one user's effective access: their role template, with
// the rows of their linked employee's position winning per
// module. A user with no linked employee gets the template alone.
// `explicit` names the modules the position set, so callers can
// tell a granted level from a template level.
export async function loadEffectiveAccess(
  userId: string,
  role: Role,
  companyId: string,
): Promise<{
  access: ModuleAccessMap;
  explicit: ReadonlySet<FeatureModule>;
}> {
  const client = createPrismaClient();
  const employee = await new PrismaEmployeeRepository(client).findByUserId(
    userId,
    companyId,
  );
  if (!employee)
    return {
      access: resolveEffectiveAccess(role, []),
      explicit: new Set(),
    };
  const rows = await new PrismaPositionFeatureAccessRepository(
    client,
  ).listByPosition(employee.position.id, companyId);
  return {
    access: resolveEffectiveAccess(role, rows),
    explicit: new Set(rows.map((row) => row.module)),
  };
}
