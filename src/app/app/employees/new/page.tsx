import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { assignableRoles } from "@/lib/access";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaDepartmentRepository,
  PrismaEmployeeRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { suggestEmployeeCode } from "@/lib/employee-validation";
import { enterTenantContext } from "@/lib/tenant-context";
import EmployeeForm from "../EmployeeForm";

export default async function Page() {
  const { userId, role, companyId } = await requirePermission("employees.directory.create");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("employees");
  const client = createPrismaClient();
  const departments = new PrismaDepartmentRepository(client);
  const positions = new PrismaPositionRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const companies = new PrismaCompanyRepository(client);
  const [departmentsPage, positionsPage, codes, company] = await Promise.all([
    departments.listByCompany(companyId),
    positions.listByCompany(companyId),
    employees.listCodes(companyId),
    companies.findById(companyId),
  ]);
  const departmentRows = departmentsPage.items;
  const positionRows = positionsPage.items;
  const hasOrg = departmentRows.length > 0 && positionRows.length > 0;
  return (
    <div>
      <Link
        href="/app/employees"
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {t("back")}
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{t("addEmployee")}</h1>
      {!hasOrg ? (
        <div className="mt-6 max-w-xl">
          <p className="text-muted">{t("needsOrganization")}</p>
          <Link
            href="/app/employees/organization"
            className="mt-4 inline-block rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
          >
            {t("organization")}
          </Link>
        </div>
      ) : (
        <EmployeeForm
          mode="create"
          assignedCode={suggestEmployeeCode(
            company?.employeeCodePrefix ?? "EMP",
            codes,
          )}
          initialValues={{
            fullName: "",
            email: "",
            departmentId: "",
            positionId: "",
            joinDate: "",
            role: "EMPLOYEE",
          }}
          departments={departmentRows.map((row) => ({
            id: row.id,
            name: row.name,
          }))}
          positions={positionRows.map((row) => ({
            id: row.id,
            name: row.name,
            departmentId: row.departmentId,
          }))}
          assignableRoles={assignableRoles(role)}
          cancelHref="/app/employees"
        />
      )}
    </div>
  );
}
