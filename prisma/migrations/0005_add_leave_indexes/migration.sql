-- Fine-grained indexes for the leave list queries: the list
-- filters by company + status, and by company + employee + date,
-- so each gets its own composite index instead of scanning the
-- company-only index. Prisma's default index names are used.
CREATE INDEX "LeaveRequest_companyId_status_idx" ON "LeaveRequest"("companyId", "status");
CREATE INDEX "LeaveRequest_companyId_employeeId_startDate_idx" ON "LeaveRequest"("companyId", "employeeId", "startDate");
