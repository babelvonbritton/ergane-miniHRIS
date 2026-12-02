import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate } from "@/lib/attendance";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { canAdministerLeave } from "@/lib/feature-access";
import { leaveDays } from "@/lib/leave";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaLeaveRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import LeaveDecisionButtons from "../LeaveDecisionButtons";
import StatusPill from "../StatusPill";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTranslations("leave");
  const locale = await getLocale();
  const { userId, role, companyId, access, explicit } =
    await requireModuleAccess("LEAVE", "VIEW");
  enterTenantContext({ userId, companyId });
  const { id } = await params;
  const client = createPrismaClient();
  const users = new PrismaUserRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const leave = new PrismaLeaveRepository(client);
  const record = await leave.findById(id, companyId);
  if (!record) notFound();
  const timezone =
    (await new PrismaCompanyRepository(client).findTimezone(companyId)) ??
    "UTC";
  const own = await employees.findByUserId(userId, companyId);
  const isRequester = own?.id === record.employeeId;
  const canDecide = access.LEAVE === "MANAGE";
  // Cancelling someone else's request is administering leave, an
  // HR job; managers decide requests but do not administer them.
  const canManage = canAdministerLeave(
    role,
    access.LEAVE,
    explicit.has("LEAVE"),
  );
  if (!canDecide && !isRequester) redirect("/app/leave");
  const days = leaveDays(record.startDate, record.endDate);
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: timezone,
  });

  let recorderName: string | null = null;
  if (record.recordedById) {
    const recorder = await users.findById(record.recordedById);
    recorderName = recorder?.name ?? recorder?.email ?? null;
  }
  // The decider is stored on the record (approvedById holds whoever
  // decided, approve or reject); updatedAt is the decision time,
  // since nothing edits a decided request afterwards.
  let deciderName: string | null = null;
  let decidedAt: Date | null = null;
  if (record.status !== "PENDING" && record.status !== "CANCELLED") {
    decidedAt = record.updatedAt;
    if (record.approvedById) {
      const decider = await users.findById(record.approvedById);
      deciderName = decider?.name ?? decider?.email ?? null;
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">{record.leaveTypeName}</h1>
        <Link
          href="/app/leave"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>

      <div className="mt-6 max-w-xl rounded-xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted">{t("status")}</p>
          <StatusPill
            status={record.status}
            label={t(
              `status${record.status === "PENDING" ? "Pending" : record.status === "APPROVED" ? "Approved" : record.status === "REJECTED" ? "Rejected" : "Cancelled"}`,
            )}
          />
        </div>
        <dl className="mt-4 flex flex-col gap-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{t("employee")}</dt>
            <dd className="font-medium">
              {record.employeeName} ({record.employeeCode})
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{t("startDate")}</dt>
            <dd className="font-medium">
              {formatDate(record.startDate, locale)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{t("endDate")}</dt>
            <dd className="font-medium">
              {formatDate(record.endDate, locale)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{t("duration")}</dt>
            <dd className="font-medium">
              {days === 1
                ? t("durationOne")
                : t("durationMany", { count: days })}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{t("reason")}</dt>
            <dd className="font-medium">{record.reason ?? "—"}</dd>
          </div>
          {recorderName && record.recordedAt && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{t("recordedBy", { name: recorderName })}</dt>
              <dd className="font-medium">
                {dateFormat.format(record.recordedAt)}
              </dd>
            </div>
          )}
          {decidedAt && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted">
                {deciderName
                  ? t("decidedBy", { name: deciderName })
                  : t("decidedAt", { date: dateFormat.format(decidedAt) })}
              </dt>
              {deciderName && (
                <dd className="font-medium">
                  {dateFormat.format(decidedAt)}
                </dd>
              )}
            </div>
          )}
        </dl>
      </div>

      {record.status === "PENDING" && (
        <LeaveDecisionButtons
          id={record.id}
          canDecide={canDecide}
          canCancel={isRequester || canManage}
        />
      )}
    </div>
  );
}
