import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaDepartmentRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import {
  DepartmentRow,
  NewDepartmentForm,
  NewPositionForm,
  PositionRow,
} from "./OrganizationForms";

export default async function Page() {
  const { userId, companyId } = await requireModuleAccess("EMPLOYEES", "MANAGE");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("employees");
  const client = createPrismaClient();
  const departments = new PrismaDepartmentRepository(client);
  const positions = new PrismaPositionRepository(client);
  const [departmentRows, positionRows] = await Promise.all([
    departments.listByCompany(companyId),
    positions.listByCompany(companyId),
  ]);
  return (
    <div>
      <Link
        href="/app/employees"
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {t("back")}
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{t("organization")}</h1>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t("departments")}</h2>
        <NewDepartmentForm />
        {departmentRows.length === 0 ? (
          <p className="mt-6 text-muted">{t("empty")}</p>
        ) : (
          <ul className="mt-6 flex flex-col gap-4">
            {departmentRows.map((row) => (
              <DepartmentRow
                key={row.id}
                id={row.id}
                name={row.name}
                employeeCount={row.employeeCount}
                positionCount={row.positionCount}
              />
            ))}
          </ul>
        )}
      </section>
      <section className="mt-10">
        <h2 className="text-lg font-semibold">{t("positions")}</h2>
        <NewPositionForm
          departments={departmentRows.map((row) => ({
            id: row.id,
            name: row.name,
          }))}
        />
        {positionRows.length === 0 ? (
          <p className="mt-6 text-muted">{t("empty")}</p>
        ) : (
          <ul className="mt-6 flex flex-col gap-4">
            {positionRows.map((row) => (
              <PositionRow
                key={row.id}
                id={row.id}
                name={row.name}
                departmentId={row.departmentId}
                employeeCount={row.employeeCount}
                departments={departmentRows.map((department) => ({
                  id: department.id,
                  name: department.name,
                }))}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
