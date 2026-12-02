import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaEmployeeRepository,
  PrismaLeaveTypeRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import LeaveRequestForm from "../LeaveRequestForm";

export default async function Page() {
  const t = await getTranslations("leave");
  const { userId, companyId, permissions } = await requirePermission("leave.requests.request");
  enterTenantContext({ userId, companyId });
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const leaveTypes = new PrismaLeaveTypeRepository(client);
  const canRecordForOthers = permissions.has("leave.requests.requestForOthers");
  const own = await employees.findByUserId(userId, companyId);
  const { items: types } = await leaveTypes.listByCompany(companyId);
  const others = canRecordForOthers
    ? (await employees.listByCompany(companyId, { status: "ACTIVE" })).items
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("request")}</h1>
        <Link
          href="/app/leave"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>

      {!own && !canRecordForOthers ? (
        <p className="mt-6 text-muted">{t("noRecord")}</p>
      ) : types.length === 0 ? (
        <p className="mt-6 text-muted">{t("noTypes")}</p>
      ) : (
        <LeaveRequestForm
          types={types}
          employees={others}
          canRecordForOthers={canRecordForOthers}
          initialValues={{
            employeeId: "",
            leaveTypeId: "",
            startDate: "",
            endDate: "",
            reason: "",
          }}
        />
      )}
    </div>
  );
}
