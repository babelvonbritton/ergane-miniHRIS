-- Multi-company membership (v0.10.0): a user belongs to many
-- companies through CompanyMembership, one role per company, so
-- the same account can own two companies. The old single
-- role/companyId on User are backfilled into memberships, then
-- dropped. Applicant and Payslip gain a denormalized companyId
-- (backfilled from their posting/run) so row-level security and
-- the app's filters can scope them directly instead of through
-- a join. Indexes are the composite each query's filters need.
CREATE TABLE "CompanyMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CompanyMembership_userId_companyId_key" ON "CompanyMembership"("userId", "companyId");
CREATE INDEX "CompanyMembership_userId_idx" ON "CompanyMembership"("userId");
CREATE INDEX "CompanyMembership_companyId_idx" ON "CompanyMembership"("companyId");
CREATE INDEX "CompanyMembership_companyId_role_idx" ON "CompanyMembership"("companyId", "role");

ALTER TABLE "CompanyMembership" ADD CONSTRAINT "CompanyMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompanyMembership" ADD CONSTRAINT "CompanyMembership_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One membership per existing user, from the role and company
-- the user carries today. Users with no company get none.
INSERT INTO "CompanyMembership" ("id", "userId", "companyId", "role", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, "id", "companyId", "role", "createdAt", "updatedAt"
FROM "User" WHERE "companyId" IS NOT NULL;

ALTER TABLE "User" DROP COLUMN "role";
ALTER TABLE "User" DROP COLUMN "companyId";

-- Applicant: denormalized companyId, backfilled from its posting.
ALTER TABLE "Applicant" ADD COLUMN "companyId" TEXT;
UPDATE "Applicant" a SET "companyId" = p."companyId" FROM "JobPosting" p WHERE p."id" = a."jobPostingId";
ALTER TABLE "Applicant" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Applicant" ADD CONSTRAINT "Applicant_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One application per email per posting, enforced by the
-- database: the code-level duplicate check can race.
CREATE UNIQUE INDEX "Applicant_jobPostingId_email_key" ON "Applicant"("jobPostingId", "email");
CREATE INDEX "Applicant_jobPostingId_stageId_idx" ON "Applicant"("jobPostingId", "stageId");
CREATE INDEX "Applicant_companyId_idx" ON "Applicant"("companyId");
DROP INDEX "Applicant_jobPostingId_idx";

-- Payslip: denormalized companyId, backfilled from its run.
ALTER TABLE "Payslip" ADD COLUMN "companyId" TEXT;
UPDATE "Payslip" s SET "companyId" = r."companyId" FROM "PayrollRun" r WHERE r."id" = s."payrollRunId";
ALTER TABLE "Payslip" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Payslip_companyId_payrollRunId_idx" ON "Payslip"("companyId", "payrollRunId");
CREATE INDEX "Payslip_companyId_employeeId_idx" ON "Payslip"("companyId", "employeeId");
DROP INDEX "Payslip_payrollRunId_idx";
DROP INDEX "Payslip_employeeId_idx";

-- Invitation: the grant and accept lookups filter by company
-- and email together.
CREATE INDEX "Invitation_companyId_email_idx" ON "Invitation"("companyId", "email");
DROP INDEX "Invitation_companyId_idx";

-- Salary: a payroll run includes an employee only when the
-- salary was effective by the end of the period month.
CREATE INDEX "EmployeeSalary_companyId_effectiveFrom_idx" ON "EmployeeSalary"("companyId", "effectiveFrom");
DROP INDEX "EmployeeSalary_companyId_idx";

-- Pipeline stage lookup by name within a company.
CREATE INDEX "ApplicationStage_companyId_name_idx" ON "ApplicationStage"("companyId", "name");
