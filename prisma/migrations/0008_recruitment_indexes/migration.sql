-- Recruitment v0.6.0: fine-grained indexes for the queries the
-- module runs. The models themselves already cover the pipeline.
CREATE INDEX "JobPosting_companyId_status_idx" ON "JobPosting"("companyId", "status");
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");
