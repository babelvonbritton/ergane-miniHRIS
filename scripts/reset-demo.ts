import { createOwnerPrismaClient } from "../src/lib/prisma";

// The reset runs as the owner connection: it deletes a whole
// company and its data, which the app connection deliberately
// cannot do.
const prisma = createOwnerPrismaClient();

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
    prisma.applicant.deleteMany({ where: { companyId } }),
    prisma.applicationStage.deleteMany({ where: { companyId } }),
    prisma.jobPosting.deleteMany({ where: { companyId } }),
    prisma.payslip.deleteMany({ where: { companyId } }),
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
    // The memberships go with the company (the foreign key
    // cascades); the user accounts stay, so an account that
    // belongs to other companies keeps working. The seed
    // re-creates the demo membership afterwards.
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
