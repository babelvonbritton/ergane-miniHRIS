-- The employee-code prefix is a company setting, not something a
-- form may change. It lives on the company so Settings can edit it
-- later; the employee form only ever shows the assigned code.
ALTER TABLE "Company" ADD COLUMN "employeeCodePrefix" TEXT NOT NULL DEFAULT 'EMP';
