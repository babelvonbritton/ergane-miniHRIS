-- Recruitment v0.6.0: a posting carries its full content —
-- responsibilities, requirements and an optional salary band —
-- so the public careers detail page can show them. Every field
-- is optional: a posting may have no salary, only a minimum,
-- or a range.
ALTER TABLE "JobPosting" ADD COLUMN "responsibilities" TEXT;
ALTER TABLE "JobPosting" ADD COLUMN "requirements" TEXT;
ALTER TABLE "JobPosting" ADD COLUMN "salaryMin" INTEGER;
ALTER TABLE "JobPosting" ADD COLUMN "salaryMax" INTEGER;
