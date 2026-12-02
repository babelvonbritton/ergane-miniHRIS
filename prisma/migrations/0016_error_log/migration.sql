-- v0.14.0: the error log sits next to the audit log, never
-- mixed with it. ErrorLog carries unexpected errors with a short
-- reference code the user can report; it is append-only, so it
-- has no UPDATE policy, and the DELETE policy exists so the
-- retention purge can run. The digest is the Next.js error
-- digest when the row comes from an error boundary.
CREATE TABLE "ErrorLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "actorId" TEXT,
    "code" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "context" TEXT NOT NULL,
    "digest" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ErrorLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ErrorLog_companyId_idx" ON "ErrorLog"("companyId");
CREATE INDEX "ErrorLog_companyId_createdAt_idx" ON "ErrorLog"("companyId", "createdAt");
CREATE INDEX "ErrorLog_companyId_digest_idx" ON "ErrorLog"("companyId", "digest");

ALTER TABLE "ErrorLog" ADD CONSTRAINT "ErrorLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The error log has the same audience as the audit log: a
-- position whose rows grant settings.audit.view also gets
-- settings.errorLog.view, so nobody who could read the audit
-- log loses the error log in the move. Positions with no audit
-- row, or an explicit denial, fall back to the role template,
-- which grants the new permission to Owner, C-Level, Director
-- and HR only.
INSERT INTO "PositionPermission" ("id", "companyId", "positionId", "permission", "granted", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, "companyId", "positionId", 'settings.errorLog.view', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "PositionPermission"
WHERE "permission" = 'settings.audit.view' AND "granted" = true;

ALTER TABLE "ErrorLog" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ErrorLog_select" ON "ErrorLog" FOR SELECT TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "ErrorLog_insert" ON "ErrorLog" FOR INSERT TO ergane_app WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
CREATE POLICY "ErrorLog_delete" ON "ErrorLog" FOR DELETE TO ergane_app USING ("companyId" = current_setting('app.current_company_id', true));
