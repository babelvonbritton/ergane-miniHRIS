import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { assignableRoles } from "@/lib/access";
import { requirePermission } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaApplicantRepository,
  PrismaDepartmentRepository,
  PrismaPositionRepository,
} from "@/lib/prisma-repositories";
import { HIRED_STAGE_NAME } from "@/lib/recruitment";
import { enterTenantContext } from "@/lib/tenant-context";
import HireForm from "./HireForm";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, role, companyId } = await requirePermission("recruitment.applicants.hire");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("recruitment");
  const client = createPrismaClient();
  const applicants = new PrismaApplicantRepository(client);
  const departments = new PrismaDepartmentRepository(client);
  const positions = new PrismaPositionRepository(client);
  const applicant = await applicants.findById(id, companyId);
  if (!applicant) notFound();
  if (applicant.stageName === HIRED_STAGE_NAME) {
    redirect(`/app/recruitment/applicants/${applicant.id}`);
  }
  const [departmentsPage, positionsPage] = await Promise.all([
    departments.listByCompany(companyId),
    positions.listByCompany(companyId),
  ]);
  const departmentRows = departmentsPage.items;
  const positionRows = positionsPage.items;
  return (
    <div>
      <Link
        href={`/app/recruitment/applicants/${applicant.id}`}
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {applicant.fullName}
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{t("hireTitle")}</h1>
      <HireForm
        applicantId={applicant.id}
        applicant={{ fullName: applicant.fullName, email: applicant.email }}
        initialValues={{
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
        cancelHref={`/app/recruitment/applicants/${applicant.id}`}
      />
    </div>
  );
}
