import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import type { LeaveStatus } from "@/generated/client";
import { formatDate } from "@/lib/attendance";
import { requirePermission } from "@/lib/auth-helpers";
import { leaveDays } from "@/lib/leave";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaEmployeeRepository,
  PrismaLeaveRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import Select from "@/components/Select";
import StatusPill from "./StatusPill";

const STATUSES: LeaveStatus[] = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; employeeId?: string; page?: string }>;
}) {
  const { userId, companyId, permissions } =
    await requirePermission("leave.requests.view");
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const t = await getTranslations("leave");
  const locale = await getLocale();
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const leave = new PrismaLeaveRepository(client);
  const canDecide = permissions.has("leave.requests.decide");
  const canRequest = permissions.has("leave.requests.request");
  // The leave-types link needs the types view: managers decide
  // requests but do not administer leave types.
  const canManageTypes = permissions.has("leave.types.view");
  const own = await employees.findByUserId(userId, companyId);
  const status = STATUSES.includes(params.status as LeaveStatus)
    ? (params.status as LeaveStatus)
    : undefined;
  const employeeId = canDecide ? (params.employeeId ?? "") : "";
  const page = parsePage(params.page);
  const leavePage = canDecide
    ? await leave.listByCompany(companyId, {
        status,
        employeeId: employeeId || undefined,
        page,
        pageSize: PAGE_SIZE,
      })
    : own
      ? await leave.listByEmployee(companyId, own.id, {
          page,
          pageSize: PAGE_SIZE,
        })
      : { items: [], total: 0, page: 1 };
  const rows = leavePage.items;
  const { items: allEmployees } = canDecide
    ? await employees.listByCompany(companyId, { status: "ACTIVE" })
    : { items: [] };
  const searched = Boolean(status || employeeId);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <div className="flex flex-wrap gap-2">
          {canManageTypes && (
            <Link
              href="/app/leave/types"
              className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              {t("types")}
            </Link>
          )}
          {canRequest && (
            <Link
              href="/app/leave/new"
              className="rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
            >
              {t("request")}
            </Link>
          )}
        </div>
      </div>

      {canDecide && (
        <form
          method="get"
          action="/app/leave"
          className="mt-6 flex flex-wrap items-center gap-2"
        >
          <label htmlFor="status" className="sr-only">
            {t("allStatuses")}
          </label>
          <Select id="status" name="status" defaultValue={params.status ?? ""}>
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(
                  `status${value === "PENDING" ? "Pending" : value === "APPROVED" ? "Approved" : value === "REJECTED" ? "Rejected" : "Cancelled"}`,
                )}
              </option>
            ))}
          </Select>
          <label htmlFor="employeeId" className="sr-only">
            {t("allEmployees")}
          </label>
          <Select
            id="employeeId"
            name="employeeId"
            defaultValue={params.employeeId ?? ""}
          >
            <option value="">{t("allEmployees")}</option>
            {allEmployees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName} ({employee.employeeCode})
              </option>
            ))}
          </Select>
          <button
            type="submit"
            className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("filter")}
          </button>
        </form>
      )}

      {rows.length === 0 ? (
        <p className="mt-8 text-muted">
          {searched ? t("emptyFiltered") : t("empty")}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {rows.map((row) => {
            const days = leaveDays(row.startDate, row.endDate);
            return (
              <li
                key={row.id}
                className="rounded-xl border border-border bg-surface"
              >
                <Link
                  href={`/app/leave/${row.id}`}
                  className="block rounded-xl p-5 hover:bg-border/25 motion-safe:transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">
                        {row.leaveTypeName}
                      </h2>
                      {canDecide && (
                        <p className="mt-0.5 text-sm text-muted">
                          {row.employeeName} ({row.employeeCode})
                        </p>
                      )}
                    </div>
                    <StatusPill
                      status={row.status}
                      label={t(
                        `status${row.status === "PENDING" ? "Pending" : row.status === "APPROVED" ? "Approved" : row.status === "REJECTED" ? "Rejected" : "Cancelled"}`,
                      )}
                    />
                  </div>
                  <p className="mt-2 text-sm text-muted">
                    {`${formatDate(row.startDate, locale)} – ${formatDate(row.endDate, locale)}`}
                    {" · "}
                    {days === 1
                      ? t("durationOne")
                      : t("durationMany", { count: days })}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination
        page={leavePage.page}
        total={leavePage.total}
        basePath="/app/leave"
        params={{ status: params.status, employeeId: params.employeeId }}
      />
    </div>
  );
}
