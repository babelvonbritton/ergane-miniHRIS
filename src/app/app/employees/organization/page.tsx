import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaDepartmentRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import {
  DepartmentRow,
  NewDepartmentForm,
  NewPositionForm,
  PositionRow,
} from "./OrganizationForms";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ deptPage?: string; posPage?: string }>;
}) {
  const { userId, companyId } = await requirePermission("employees.organization.view");
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const t = await getTranslations("employees");
  const client = createPrismaClient();
  const departments = new PrismaDepartmentRepository(client);
  const positions = new PrismaPositionRepository(client);
  const deptPage = parsePage(params.deptPage);
  const posPage = parsePage(params.posPage);
  const [departmentPage, positionPage, allDepartments] = await Promise.all([
    departments.listByCompany(companyId, { page: deptPage, pageSize: PAGE_SIZE }),
    positions.listByCompany(companyId, { page: posPage, pageSize: PAGE_SIZE }),
    // The position forms need every department as picker options,
    // not just the rendered page.
    departments.listByCompany(companyId),
  ]);
  const departmentRows = departmentPage.items;
  const positionRows = positionPage.items;
  const departmentOptions = allDepartments.items.map((department) => ({
    id: department.id,
    name: department.name,
  }));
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
        <Pagination
          page={departmentPage.page}
          total={departmentPage.total}
          basePath="/app/employees/organization"
          params={{ posPage: params.posPage }}
          paramName="deptPage"
        />
      </section>
      <section className="mt-10">
        <h2 className="text-lg font-semibold">{t("positions")}</h2>
        <NewPositionForm departments={departmentOptions} />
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
                departments={departmentOptions}
              />
            ))}
          </ul>
        )}
        <Pagination
          page={positionPage.page}
          total={positionPage.total}
          basePath="/app/employees/organization"
          params={{ deptPage: params.deptPage }}
          paramName="posPage"
        />
      </section>
    </div>
  );
}
