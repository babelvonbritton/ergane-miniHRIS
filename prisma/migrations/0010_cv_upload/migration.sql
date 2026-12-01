-- CV uploads (v0.7.0): a posting has an optional closing date,
-- and an applicant carries the R2 key and verified size of their
-- CV. Files live in R2, never in the database.
ALTER TABLE "JobPosting" ADD COLUMN "closesAt" TIMESTAMP(3);
ALTER TABLE "Applicant" ADD COLUMN "cvKey" TEXT;
ALTER TABLE "Applicant" ADD COLUMN "cvSize" INTEGER;
CREATE INDEX "JobPosting_status_closesAt_idx" ON "JobPosting"("status", "closesAt");
