-- Per-position feature availability (v0.9.0): a position carries
-- one level per module, and a change to those levels goes through
-- a proposal that a higher-level user approves first.
CREATE TYPE "FeatureModule" AS ENUM ('EMPLOYEES', 'ATTENDANCE', 'LEAVE', 'PAYROLL', 'RECRUITMENT', 'SETTINGS');
CREATE TYPE "FeatureLevel" AS ENUM ('NONE', 'VIEW', 'MANAGE');
CREATE TYPE "ProposalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "PositionFeatureAccess" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "module" "FeatureModule" NOT NULL,
    "level" "FeatureLevel" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PositionFeatureAccess_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PositionFeatureAccess_companyId_positionId_module_key" ON "PositionFeatureAccess"("companyId", "positionId", "module");
CREATE INDEX "PositionFeatureAccess_companyId_idx" ON "PositionFeatureAccess"("companyId");
CREATE INDEX "PositionFeatureAccess_companyId_positionId_idx" ON "PositionFeatureAccess"("companyId", "positionId");

CREATE TABLE "FeatureAccessProposal" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "proposerId" TEXT NOT NULL,
    "proposerRole" "Role" NOT NULL,
    "levels" JSONB NOT NULL,
    "status" "ProposalStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureAccessProposal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FeatureAccessProposal_companyId_idx" ON "FeatureAccessProposal"("companyId");
CREATE INDEX "FeatureAccessProposal_companyId_status_idx" ON "FeatureAccessProposal"("companyId", "status");
CREATE INDEX "FeatureAccessProposal_positionId_idx" ON "FeatureAccessProposal"("positionId");

ALTER TABLE "PositionFeatureAccess" ADD CONSTRAINT "PositionFeatureAccess_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PositionFeatureAccess" ADD CONSTRAINT "PositionFeatureAccess_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeatureAccessProposal" ADD CONSTRAINT "FeatureAccessProposal_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeatureAccessProposal" ADD CONSTRAINT "FeatureAccessProposal_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeatureAccessProposal" ADD CONSTRAINT "FeatureAccessProposal_proposerId_fkey" FOREIGN KEY ("proposerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeatureAccessProposal" ADD CONSTRAINT "FeatureAccessProposal_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
