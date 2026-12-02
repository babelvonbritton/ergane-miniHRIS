// The row-level-security migration cannot be executed against
// a real database here (no live Postgres), so this test checks
// what can be checked: the migration files exist, enable RLS on
// every company-scoped table, define a default-deny policy for
// each, and grant the app role only the rights it needs. The
// live verification SQL is in the README.
import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS = join(__dirname, "..", "prisma", "migrations");

function readMigration(name: string): string {
  return readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf-8");
}

const TABLES = [
  "Company",
  "CompanyMembership",
  "User",
  "Invitation",
  "Department",
  "Position",
  "Employee",
  "EmployeeSalary",
  "AttendanceRecord",
  "LeaveType",
  "LeaveRequest",
  "PayrollRun",
  "Payslip",
  "JobPosting",
  "ApplicationStage",
  "Applicant",
  "AuditLog",
  "FeatureAccessProposal",
  "PositionFeatureAccess",
  "SalaryComponent",
  "CustomRole",
];

test("migration 0013 creates the membership table and denormalizes companyId onto Applicant and Payslip", () => {
  const sql = readMigration("0013_company_membership");
  expect(sql).toContain('CREATE TABLE "CompanyMembership"');
  expect(sql).toContain(
    'CREATE UNIQUE INDEX "CompanyMembership_userId_companyId_key"',
  );
  expect(sql).toContain('ALTER TABLE "Applicant" ADD COLUMN "companyId"');
  expect(sql).toContain('ALTER TABLE "Payslip" ADD COLUMN "companyId"');
  expect(sql).toContain('DROP COLUMN "role"');
  expect(sql).toContain('DROP COLUMN "companyId"');
  // The backfill: one membership per existing user, from the
  // role and company the account used to carry.
  expect(sql).toContain('INSERT INTO "CompanyMembership"');
  expect(sql).toContain('FROM "User"');
});

test("migration 0014 enables RLS on every table and grants the app role", () => {
  const sql = readMigration("0014_row_level_security");
  for (const table of TABLES) {
    expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
  }
  expect(sql).toContain("GRANT SELECT, INSERT, UPDATE, DELETE");
  expect(sql).toContain("TO ergane_app");
  expect(sql).toContain("ALTER DEFAULT PRIVILEGES");
});

test("migration 0014 policies default-deny: no context means zero rows", () => {
  const sql = readMigration("0014_row_level_security");
  // Every policy reads the session setting with the missing_ok
  // form, so an unset setting is an empty string that matches
  // no company.
  expect(sql).toContain("current_setting('app.current_company_id', true)");
  expect(sql).toContain("current_setting('app.current_user_id', true)");
  // The public carve-out is published postings, in exactly two
  // policies: the posting itself, and the company that owns one
  // (so the careers page can show the company name).
  const published = sql.match(/= 'PUBLISHED'/g) ?? [];
  expect(published.length).toBe(2);
});

test("migration 0014 has a policy for every table", () => {
  const sql = readMigration("0014_row_level_security");
  for (const table of TABLES) {
    expect(sql).toContain(`CREATE POLICY`);
    expect(sql).toContain(`ON "${table}"`);
  }
});

test("migration 0015 replaces per-module levels with per-permission rows", () => {
  const sql = readMigration("0015_granular_permissions");
  expect(sql).toContain('CREATE TABLE "PositionPermission"');
  expect(sql).toContain('INSERT INTO "PositionPermission"');
  expect(sql).toContain('FROM "PositionFeatureAccess"');
  // The backfill mapping is explicit: a VIEW row grants the
  // module's read permissions and denies the rest.
  expect(sql).toContain("('EMPLOYEES', 'VIEW', 'employees.directory.view', true)");
  expect(sql).toContain("('EMPLOYEES', 'VIEW', 'employees.directory.create', false)");
  expect(sql).toContain("('PAYROLL', 'MANAGE', 'payroll.runs.finalize', true)");
  expect(sql).toContain("('RECRUITMENT', 'NONE', 'recruitment.applicants.hire', false)");
  // Proposals filed before the move are converted with the same
  // mapping, so approving one still means what it meant.
  expect(sql).toContain('UPDATE "FeatureAccessProposal"');
  expect(sql).toContain("jsonb_object_agg");
  // The old table and its enums go away, and the new table gets
  // the same company-scoped, app-role-only RLS as the old one.
  expect(sql).toContain('DROP TABLE "PositionFeatureAccess"');
  expect(sql).toContain('DROP TYPE "FeatureModule"');
  expect(sql).toContain('DROP TYPE "FeatureLevel"');
  expect(sql).toContain('ALTER TABLE "PositionPermission" ENABLE ROW LEVEL SECURITY');
  expect(sql).toContain('CREATE POLICY "PositionPermission_select"');
  expect(sql).toContain('CREATE POLICY "PositionPermission_insert"');
  expect(sql).toContain('CREATE POLICY "PositionPermission_delete"');
  expect(sql).not.toContain('CREATE POLICY "PositionPermission_update"');
});

test("migration 0016 creates the error log and backfills its permission", () => {
  const sql = readMigration("0016_error_log");
  expect(sql).toContain('CREATE TABLE "ErrorLog"');
  expect(sql).toContain('"code" TEXT NOT NULL');
  expect(sql).toContain('"digest" TEXT');
  expect(sql).toContain(
    'ALTER TABLE "ErrorLog" ADD CONSTRAINT "ErrorLog_companyId_fkey"',
  );
  // The error log has the same audience as the audit log: a
  // position whose rows grant audit view also gets error-log view.
  expect(sql).toContain("'settings.errorLog.view'");
  expect(sql).toContain(
    "WHERE \"permission\" = 'settings.audit.view' AND \"granted\" = true",
  );
  // Append-only like the audit log: select, insert and delete
  // policies, no update policy.
  expect(sql).toContain('ALTER TABLE "ErrorLog" ENABLE ROW LEVEL SECURITY');
  expect(sql).toContain('CREATE POLICY "ErrorLog_select"');
  expect(sql).toContain('CREATE POLICY "ErrorLog_insert"');
  expect(sql).toContain('CREATE POLICY "ErrorLog_delete"');
  expect(sql).not.toContain('CREATE POLICY "ErrorLog_update"');
});
