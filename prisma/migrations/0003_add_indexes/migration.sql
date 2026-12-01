-- Fine-grained indexes for the queries the app actually runs, so
-- lookups stay per-field instead of scanning one coarse company
-- index. Prisma's default index names are used throughout.
CREATE INDEX "Employee_companyId_email_idx" ON "Employee"("companyId", "email");
CREATE INDEX "Employee_companyId_status_idx" ON "Employee"("companyId", "status");
CREATE INDEX "Employee_companyId_departmentId_idx" ON "Employee"("companyId", "departmentId");
CREATE INDEX "AttendanceRecord_companyId_checkedInAt_idx" ON "AttendanceRecord"("companyId", "checkedInAt");
CREATE INDEX "AttendanceRecord_companyId_employeeId_checkedInAt_idx" ON "AttendanceRecord"("companyId", "employeeId", "checkedInAt");
CREATE INDEX "AuditLog_companyId_createdAt_idx" ON "AuditLog"("companyId", "createdAt");
CREATE INDEX "Invitation_email_idx" ON "Invitation"("email");
