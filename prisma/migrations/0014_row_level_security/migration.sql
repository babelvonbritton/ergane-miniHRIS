-- Row-level security (v0.10.0): every company-scoped table
-- only shows rows of the company the request acts in, read
-- from the session settings app.current_company_id and
-- app.current_user_id that the app sets on every checked-out
-- connection (see src/lib/prisma.ts). A query with no context
-- set sees zero rows. The app connects as the non-owner role
-- ergane_app — table owners bypass RLS, so the app must never
-- use the owner connection at runtime.
--
-- PREREQUISITE, in order: create the role in Neon first
-- (CREATE ROLE ergane_app LOGIN PASSWORD '...'), then run the
-- migrations, then set DATABASE_URL_APP in Vercel. The GRANTs
-- and policies below name the role, so they fail if it does
-- not exist yet.

-- The app role needs the usual rights on every table, plus
-- sequences for ids, plus the same rights on tables future
-- migrations create.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ergane_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ergane_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ergane_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ergane_app;

-- Company: visible when it is the current company, when the
-- user is a member of it (the switcher lists their companies),
-- or when it has a published posting (the public careers pages
-- show the company name). Created under its own id as context.
ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Company_select" ON "Company" FOR SELECT TO ergane_app USING (
  "id" = current_setting('app.current_company_id', true)
  OR EXISTS (SELECT 1 FROM "CompanyMembership" m WHERE m."companyId" = "Company"."id" AND m."userId" = current_setting('app.current_user_id', true))
  OR EXISTS (SELECT 1 FROM "JobPosting" p WHERE p."companyId" = "Company"."id" AND p."status" = 'PUBLISHED')
);
CREATE POLICY "Company_insert" ON "Company" FOR INSERT TO ergane_app WITH CHECK (
  "id" = current_setting('app.current_company_id', true)
);
CREATE POLICY "Company_update" ON "Company" FOR UPDATE TO ergane_app USING (
  "id" = current_setting('app.current_company_id', true)
) WITH CHECK (
  "id" = current_setting('app.current_company_id', true)
);

-- User: visible when it is the signed-in user, or a member of
-- the current company. The app never inserts users (first
-- sign-in runs on the owner connection) and never deletes
-- them; deactivating is an update of a member of the current
-- company.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "User_select" ON "User" FOR SELECT TO ergane_app USING (
  "id" = current_setting('app.current_user_id', true)
  OR EXISTS (SELECT 1 FROM "CompanyMembership" m WHERE m."userId" = "User"."id" AND m."companyId" = current_setting('app.current_company_id', true))
);
CREATE POLICY "User_update" ON "User" FOR UPDATE TO ergane_app USING (
  EXISTS (SELECT 1 FROM "CompanyMembership" m WHERE m."userId" = "User"."id" AND m."companyId" = current_setting('app.current_company_id', true))
) WITH CHECK (
  EXISTS (SELECT 1 FROM "CompanyMembership" m WHERE m."userId" = "User"."id" AND m."companyId" = current_setting('app.current_company_id', true))
);

-- Membership: visible for the current company, or any company
-- the signed-in user belongs to (their own switcher list).
ALTER TABLE "CompanyMembership" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "CompanyMembership_select" ON "CompanyMembership" FOR SELECT TO ergane_app USING (
  "companyId" = current_setting('app.current_company_id', true)
  OR "userId" = current_setting('app.current_user_id', true)
);
CREATE POLICY "CompanyMembership_insert" ON "CompanyMembership" FOR INSERT TO ergane_app WITH CHECK (
  "companyId" = current_setting('app.current_company_id', true)
);
CREATE POLICY "CompanyMembership_update" ON "CompanyMembership" FOR UPDATE TO ergane_app USING (
  "companyId" = current_setting('app.current_company_id', true)
) WITH CHECK (
  "companyId" = current_setting('app.current_company_id', true)
);
CREATE POLICY "CompanyMembership_delete" ON "CompanyMembership" FOR DELETE TO ergane_app USING (
  "companyId" = current_setting('app.current_company_id', true)
);

-- Every other company-scoped table: rows of the current
-- company only. AuditLog is append-only, so it has no UPDATE
-- policy; its DELETE policy is the retention purge. JobPosting
-- is readable without context while PUBLISHED, so the public
-- careers pages keep working.
ALTER TABLE "CustomRole" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "CustomRole_select" ON "CustomRole" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "CustomRole_insert" ON "CustomRole" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "CustomRole_update" ON "CustomRole" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "CustomRole_delete" ON "CustomRole" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "Invitation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Invitation_select" ON "Invitation" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Invitation_insert" ON "Invitation" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Invitation_update" ON "Invitation" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Invitation_delete" ON "Invitation" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "Employee" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Employee_select" ON "Employee" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Employee_insert" ON "Employee" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Employee_update" ON "Employee" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "Department" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Department_select" ON "Department" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Department_insert" ON "Department" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Department_update" ON "Department" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Department_delete" ON "Department" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "Position" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Position_select" ON "Position" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Position_insert" ON "Position" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Position_update" ON "Position" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Position_delete" ON "Position" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "AttendanceRecord" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "AttendanceRecord_select" ON "AttendanceRecord" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "AttendanceRecord_insert" ON "AttendanceRecord" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "AttendanceRecord_update" ON "AttendanceRecord" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "AttendanceRecord_delete" ON "AttendanceRecord" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "LeaveType" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "LeaveType_select" ON "LeaveType" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "LeaveType_insert" ON "LeaveType" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "LeaveType_update" ON "LeaveType" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "LeaveType_delete" ON "LeaveType" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "LeaveRequest" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "LeaveRequest_select" ON "LeaveRequest" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "LeaveRequest_insert" ON "LeaveRequest" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "LeaveRequest_update" ON "LeaveRequest" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "EmployeeSalary" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "EmployeeSalary_select" ON "EmployeeSalary" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "EmployeeSalary_insert" ON "EmployeeSalary" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "EmployeeSalary_update" ON "EmployeeSalary" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "SalaryComponent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "SalaryComponent_select" ON "SalaryComponent" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "SalaryComponent_insert" ON "SalaryComponent" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "SalaryComponent_update" ON "SalaryComponent" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "SalaryComponent_delete" ON "SalaryComponent" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "PayrollRun" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "PayrollRun_select" ON "PayrollRun" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "PayrollRun_insert" ON "PayrollRun" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "PayrollRun_update" ON "PayrollRun" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "Payslip" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Payslip_select" ON "Payslip" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Payslip_insert" ON "Payslip" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "JobPosting" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "JobPosting_select" ON "JobPosting" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true) OR "status" = 'PUBLISHED');
CREATE POLICY "JobPosting_insert" ON "JobPosting" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "JobPosting_update" ON "JobPosting" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "ApplicationStage" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ApplicationStage_select" ON "ApplicationStage" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "ApplicationStage_insert" ON "ApplicationStage" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "Applicant" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Applicant_select" ON "Applicant" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Applicant_insert" ON "Applicant" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "Applicant_update" ON "Applicant" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "PositionFeatureAccess" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "PositionFeatureAccess_select" ON "PositionFeatureAccess" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "PositionFeatureAccess_insert" ON "PositionFeatureAccess" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "PositionFeatureAccess_delete" ON "PositionFeatureAccess" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "FeatureAccessProposal" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "FeatureAccessProposal_select" ON "FeatureAccessProposal" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "FeatureAccessProposal_insert" ON "FeatureAccessProposal" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "FeatureAccessProposal_update" ON "FeatureAccessProposal" FOR UPDATE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true)) WITH CHECK ("companyId" = current_setting('app.current_company_id', true));

ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "AuditLog_select" ON "AuditLog" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "AuditLog_insert" ON "AuditLog" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "AuditLog_delete" ON "AuditLog" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
