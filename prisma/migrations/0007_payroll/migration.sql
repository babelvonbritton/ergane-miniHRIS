-- Payroll v0.5.0.
-- The period stays a "YYYY-MM" string: the seed keys its demo run
-- on companyId + period, and the string sorts correctly.
-- Money is integer rupiah (IDR has no cents), so the payslip
-- amounts move from Decimal(19,2) to INTEGER.
ALTER TYPE "PayrollStatus" RENAME VALUE 'PAID' TO 'FINALIZED';

CREATE TABLE "EmployeeSalary" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "baseSalary" INTEGER NOT NULL,
    "allowances" JSONB NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeSalary_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmployeeSalary_employeeId_key" ON "EmployeeSalary"("employeeId");
CREATE INDEX "EmployeeSalary_companyId_idx" ON "EmployeeSalary"("companyId");

ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollRun" ADD COLUMN "totalGross" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PayrollRun" ADD COLUMN "totalDeductions" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PayrollRun" ADD COLUMN "totalNet" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PayrollRun" ADD COLUMN "finalizedById" TEXT;
ALTER TABLE "PayrollRun" ADD COLUMN "finalizedAt" TIMESTAMP(3);

ALTER TABLE "Payslip" ALTER COLUMN "gross" TYPE INTEGER USING ("gross"::integer);
ALTER TABLE "Payslip" ALTER COLUMN "pph21" TYPE INTEGER USING ("pph21"::integer);
ALTER TABLE "Payslip" ALTER COLUMN "bpjsKesehatan" TYPE INTEGER USING ("bpjsKesehatan"::integer);
ALTER TABLE "Payslip" ALTER COLUMN "bpjsKetenagakerjaan" TYPE INTEGER USING ("bpjsKetenagakerjaan"::integer);
ALTER TABLE "Payslip" ALTER COLUMN "net" TYPE INTEGER USING ("net"::integer);
