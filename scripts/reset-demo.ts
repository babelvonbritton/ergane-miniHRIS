import { createPrismaClient } from "../src/lib/prisma";

const prisma = createPrismaClient();

const COMPANY_NAME = "PT Contoh Sejahtera";

async function main() {
  if (process.env.ERGANE_RESET_DEMO !== "1") {
    console.error(
      "Refusing to delete demo data: set ERGANE_RESET_DEMO=1 to confirm.",
    );
    process.exit(1);
  }

  const company = await prisma.company.findFirst({
    where: { name: COMPANY_NAME },
  });
  if (!company) {
    console.log(`No demo company named "${COMPANY_NAME}" found. Nothing to do.`);
    return;
  }

  const companyId = company.id;
  await prisma.$transaction([
    prisma.auditLog.deleteMany({ where: { companyId } }),
    prisma.applicant.deleteMany({
      where: { jobPosting: { companyId } },
    }),
    prisma.applicationStage.deleteMany({ where: { companyId } }),
    prisma.jobPosting.deleteMany({ where: { companyId } }),
    prisma.payslip.deleteMany({
      where: { payrollRun: { companyId } },
    }),
    prisma.payrollRun.deleteMany({ where: { companyId } }),
    prisma.salaryComponent.deleteMany({ where: { companyId } }),
    prisma.leaveRequest.deleteMany({ where: { companyId } }),
    prisma.leaveType.deleteMany({ where: { companyId } }),
    prisma.attendanceRecord.deleteMany({ where: { companyId } }),
    prisma.employee.deleteMany({ where: { companyId } }),
    prisma.position.deleteMany({ where: { companyId } }),
    prisma.department.deleteMany({ where: { companyId } }),
    prisma.invitation.deleteMany({ where: { companyId } }),
    prisma.customRole.deleteMany({ where: { companyId } }),
    prisma.user.deleteMany({ where: { companyId } }),
    prisma.company.delete({ where: { id: companyId } }),
  ]);

  console.log(`Deleted demo company "${COMPANY_NAME}" and all its data.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
