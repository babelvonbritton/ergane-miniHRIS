import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { requireSession } from "@/lib/auth-helpers";
import { getDashboardCounts } from "@/lib/dashboard";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaDepartmentRepository,
  PrismaEmployeeRepository,
  PrismaJobPostingRepository,
  PrismaLeaveRequestRepository,
} from "@/lib/prisma-repositories";
import type { DashboardCounts } from "@/lib/dashboard";

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  const session = await requireSession();
  const companyId = session.user.companyId;
  let counts: DashboardCounts | null = null;
  if (companyId) {
    await connection();
    const prisma = createPrismaClient();
    try {
      counts = await getDashboardCounts(
        {
          employees: new PrismaEmployeeRepository(prisma),
          departments: new PrismaDepartmentRepository(prisma),
          leaveRequests: new PrismaLeaveRequestRepository(prisma),
          postings: new PrismaJobPostingRepository(prisma),
        },
        companyId,
      );
    } catch {
      counts = null;
    } finally {
      await prisma.$disconnect();
    }
  }
  if (!counts) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="mt-4 text-muted">{t("empty")}</p>
      </div>
    );
  }
  const stats = [
    { label: t("employees"), value: counts.employees },
    { label: t("departments"), value: counts.departments },
    { label: t("pendingLeave"), value: counts.pendingLeave },
    { label: t("openPostings"), value: counts.openPostings },
  ];
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-border bg-surface p-4"
          >
            <dt className="text-sm text-muted">{stat.label}</dt>
            <dd className="mt-1 text-3xl font-semibold">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
