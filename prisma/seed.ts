import "dotenv/config";
import { createOwnerPrismaClient } from "../src/lib/prisma";
import {
  DEFAULT_LEAVE_TYPES,
  DEFAULT_PIPELINE_STAGES,
} from "../src/lib/company-creation";

// The seed runs as the owner connection: it creates companies
// and users, which the app connection (and its tenant guard)
// deliberately cannot do.
const prisma = createOwnerPrismaClient();

const COMPANY_NAME = "PT Contoh Sejahtera";

async function main() {
  const company = await prisma.company.upsert({
    where: { subdomain: "contoh" },
    update: { name: COMPANY_NAME },
    create: {
      name: COMPANY_NAME,
      subdomain: "contoh",
      officeLat: -6.2088,
      officeLng: 106.8456,
      officeRadiusM: 100,
    },
  });

  // Owner account: super admin (platform admin) linked to the demo
  // company, so the dashboard and company features work on sign-in.
  // Upserted by email, so re-running the seed never duplicates it.
  // The role lives on the membership, not on the account.
  const owner = await prisma.user.upsert({
    where: { email: "alzamakbar2510@gmail.com" },
    update: { active: true },
    create: {
      email: "alzamakbar2510@gmail.com",
      name: "Alzam A",
      active: true,
    },
  });
  await prisma.companyMembership.upsert({
    where: { userId_companyId: { userId: owner.id, companyId: company.id } },
    update: { role: "OWNER" },
    create: { userId: owner.id, companyId: company.id, role: "OWNER" },
  });

  const departments = await Promise.all(
    ["Operasional", "Keuangan & SDM"].map((name) =>
      prisma.department.upsert({
        where: { companyId_name: { companyId: company.id, name } },
        update: {},
        create: { companyId: company.id, name },
      }),
    ),
  );
  const byDepartmentName = new Map(departments.map((d) => [d.name, d]));

  const positions = await Promise.all(
    [
      { name: "Manajer Operasional", department: "Operasional" },
      { name: "Staff Operasional", department: "Operasional" },
      { name: "Staff Keuangan", department: "Keuangan & SDM" },
    ].map((p) =>
      prisma.position.upsert({
        where: { companyId_name: { companyId: company.id, name: p.name } },
        update: {},
        create: {
          companyId: company.id,
          departmentId: byDepartmentName.get(p.department)?.id,
          name: p.name,
        },
      }),
    ),
  );
  const byPositionName = new Map(positions.map((p) => [p.name, p]));

  const employees = [
    {
      employeeCode: "EMP-001",
      fullName: "Andi Pratama",
      email: "andi.pratama@contoh.id",
      department: "Operasional",
      position: "Manajer Operasional",
      joinDate: new Date("2024-01-15"),
    },
    {
      employeeCode: "EMP-002",
      fullName: "Budi Santoso",
      email: "budi.santoso@contoh.id",
      department: "Operasional",
      position: "Staff Operasional",
      joinDate: new Date("2024-03-01"),
    },
    {
      employeeCode: "EMP-003",
      fullName: "Citra Lestari",
      email: "citra.lestari@contoh.id",
      department: "Operasional",
      position: "Staff Operasional",
      joinDate: new Date("2024-06-10"),
    },
    {
      employeeCode: "EMP-004",
      fullName: "Dewi Anggraini",
      email: "dewi.anggraini@contoh.id",
      department: "Keuangan & SDM",
      position: "Staff Keuangan",
      joinDate: new Date("2024-02-20"),
    },
    {
      employeeCode: "EMP-005",
      fullName: "Eko Wijaya",
      email: "eko.wijaya@contoh.id",
      department: "Keuangan & SDM",
      position: "Staff Keuangan",
      joinDate: new Date("2025-01-06"),
    },
  ];
  for (const e of employees) {
    await prisma.employee.upsert({
      where: {
        companyId_employeeCode: {
          companyId: company.id,
          employeeCode: e.employeeCode,
        },
      },
      update: {},
      create: {
        companyId: company.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        email: e.email,
        departmentId: byDepartmentName.get(e.department)?.id ?? "",
        positionId: byPositionName.get(e.position)?.id ?? "",
        joinDate: e.joinDate,
      },
    });
  }

  await Promise.all(
    DEFAULT_LEAVE_TYPES.map((t) =>
      prisma.leaveType.upsert({
        where: { companyId_name: { companyId: company.id, name: t.name } },
        update: {},
        create: { companyId: company.id, ...t },
      }),
    ),
  );

  const stages = await Promise.all(
    DEFAULT_PIPELINE_STAGES.map((s) =>
      prisma.applicationStage.upsert({
        where: { companyId_order: { companyId: company.id, order: s.order } },
        update: { name: s.name },
        create: { companyId: company.id, ...s },
      }),
    ),
  );
  const byStageOrder = new Map(stages.map((s) => [s.order, s]));

  const postings = [
    {
      title: "Staff Administrasi",
      description:
        "Mengelola dokumen dan administrasi harian perusahaan, termasuk pengarsipan dan penjadwalan.",
    },
    {
      title: "Frontend Developer",
      description:
        "Membangun dan memelihara antarmuka aplikasi internal perusahaan dengan React dan TypeScript.",
    },
  ];
  const createdPostings = [];
  for (const p of postings) {
    const existing = await prisma.jobPosting.findFirst({
      where: { companyId: company.id, title: p.title },
    });
    createdPostings.push(
      existing ??
        (await prisma.jobPosting.create({
          data: {
            companyId: company.id,
            title: p.title,
            description: p.description,
            status: "PUBLISHED",
            isDemo: true,
          },
        })),
    );
  }

  const applicants = [
    {
      posting: 0,
      fullName: "Fajar Nugroho",
      email: "fajar.nugroho@example.id",
      stage: 1,
    },
    {
      posting: 0,
      fullName: "Gita Maharani",
      email: "gita.maharani@example.id",
      stage: 2,
    },
    {
      posting: 1,
      fullName: "Hendra Gunawan",
      email: "hendra.gunawan@example.id",
      stage: 3,
    },
  ];
  for (const a of applicants) {
    const posting = createdPostings[a.posting];
    const existing = await prisma.applicant.findFirst({
      where: { jobPostingId: posting.id, email: a.email },
    });
    if (!existing) {
      await prisma.applicant.create({
        data: {
          companyId: company.id,
          jobPostingId: posting.id,
          fullName: a.fullName,
          email: a.email,
          stageId: byStageOrder.get(a.stage)?.id ?? "",
        },
      });
    }
  }

  await prisma.payrollRun.upsert({
    where: { companyId_period: { companyId: company.id, period: "2026-12" } },
    update: {},
    create: { companyId: company.id, period: "2026-12", status: "DRAFT" },
  });

  console.log(`Seeded demo company "${COMPANY_NAME}" (${company.id}).`);
  console.log(
    `Seeded owner admin "alzamakbar2510@gmail.com" (OWNER).`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
