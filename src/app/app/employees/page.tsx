import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { EmploymentStatus } from "@/generated/client";
import { requirePermission } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaDepartmentRepository,
  PrismaEmployeeRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import Select from "@/components/Select";
import StatusPill from "./StatusPill";

const STATUSES: EmploymentStatus[] = ["ACTIVE", "ON_LEAVE", "RESIGNED"];

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    departmentId?: string;
    page?: string;
  }>;
}) {
  const { userId, role, companyId, permissions } = await requirePermission(
    "employees.directory.view",
  );
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const t = await getTranslations("employees");
  const locale = await getLocale();
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const departments = new PrismaDepartmentRepository(client);

  if (role === "EMPLOYEE") {
    const own = await employees.findByUserId(userId, companyId);
    if (own) redirect(`/app/employees/${own.id}`);
    return (
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mt-4 text-muted">{t("noRecord")}</p>
      </div>
    );
  }

  const status = STATUSES.includes(params.status as EmploymentStatus)
    ? (params.status as EmploymentStatus)
    : undefined;
  const page = parsePage(params.page);
  const [employeePage, departmentPage] = await Promise.all([
    employees.listByCompany(companyId, {
      query: params.q,
      status,
      departmentId: params.departmentId || undefined,
      page,
      pageSize: PAGE_SIZE,
    }),
    departments.listByCompany(companyId),
  ]);
  const rows = employeePage.items;
  const departmentRows = departmentPage.items;
  const canViewOrganization = permissions.has("employees.organization.view");
  const canCreate = permissions.has("employees.directory.create");
  const searched = Boolean(
    params.q?.trim() || status || params.departmentId,
  );
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        {(canViewOrganization || canCreate) && (
          <div className="flex flex-wrap gap-2">
            {canViewOrganization && (
              <Link
                href="/app/employees/organization"
                className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
              >
                {t("organization")}
              </Link>
            )}
            {canCreate && (
              <Link
                href="/app/employees/new"
                className="rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
              >
                {t("addEmployee")}
              </Link>
            )}
          </div>
        )}
      </div>
      <form
        method="get"
        action="/app/employees"
        className="mt-6 flex flex-wrap items-center gap-2"
      >
        <label htmlFor="q" className="sr-only">
          {t("searchPlaceholder")}
        </label>
        <input
          id="q"
          name="q"
          type="search"
          placeholder={t("searchPlaceholder")}
          defaultValue={params.q ?? ""}
          className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2"
        />
        <label htmlFor="status" className="sr-only">
          {t("allStatuses")}
        </label>
        <Select
          id="status"
          name="status"
          defaultValue={params.status ?? ""}
        >
          <option value="">{t("allStatuses")}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`status.${value === "ACTIVE" ? "active" : value === "ON_LEAVE" ? "onLeave" : "resigned"}`)}
            </option>
          ))}
        </Select>
        <label htmlFor="departmentId" className="sr-only">
          {t("allDepartments")}
        </label>
        <Select
          id="departmentId"
          name="departmentId"
          defaultValue={params.departmentId ?? ""}
        >
          <option value="">{t("allDepartments")}</option>
          {departmentRows.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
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
      {rows.length === 0 ? (
        <p className="mt-8 text-muted">
          {searched ? t("emptySearch") : t("empty")}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {rows.map((row) => (
            <li
              key={row.id}
              className="rounded-xl border border-border bg-surface"
            >
              <Link
                href={`/app/employees/${row.id}`}
                className="block rounded-xl p-5 hover:bg-border/25 motion-safe:transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{row.fullName}</h2>
                    <p className="mt-0.5 text-sm text-muted">
                      {row.employeeCode} · {row.position.name}
                    </p>
                  </div>
                  <StatusPill
                    status={row.status}
                    label={t(
                      `status.${row.status === "ACTIVE" ? "active" : row.status === "ON_LEAVE" ? "onLeave" : "resigned"}`,
                    )}
                  />
                </div>
                <p className="mt-2 text-sm text-muted">
                  {row.department.name} · {row.email}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {t("joined", { date: dateFormat.format(row.joinDate) })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={employeePage.page}
        total={employeePage.total}
        basePath="/app/employees"
        params={{
          q: params.q,
          status: params.status,
          departmentId: params.departmentId,
        }}
      />
    </div>
  );
}
