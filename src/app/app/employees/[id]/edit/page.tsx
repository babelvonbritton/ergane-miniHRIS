import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaDepartmentRepository,
  PrismaEmployeeRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import EmployeeForm from "../../EmployeeForm";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, companyId } = await requirePermission("employees.directory.edit");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("employees");
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const departments = new PrismaDepartmentRepository(client);
  const positions = new PrismaPositionRepository(client);
  const [record, departmentsPage, positionsPage] = await Promise.all([
    employees.findById(id, companyId),
    departments.listByCompany(companyId),
    positions.listByCompany(companyId),
  ]);
  const departmentRows = departmentsPage.items;
  const positionRows = positionsPage.items;
  if (!record) notFound();
  return (
    <div>
      <Link
        href={`/app/employees/${record.id}`}
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {record.fullName}
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{t("edit")}</h1>
      <EmployeeForm
        mode="edit"
        employeeId={record.id}
        assignedCode={record.employeeCode}
        initialValues={{
          fullName: record.fullName,
          email: record.email,
          departmentId: record.department.id,
          positionId: record.position.id,
          joinDate: record.joinDate.toISOString().slice(0, 10),
          role: "",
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
        assignableRoles={[]}
        cancelHref={`/app/employees/${record.id}`}
      />
    </div>
  );
}
