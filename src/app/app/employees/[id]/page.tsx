import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaEmployeeRepository } from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import StatusPill from "../StatusPill";
import StatusForm from "./StatusForm";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, role, companyId, permissions } = await requirePermission(
    "employees.directory.view",
  );
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("employees");
  const locale = await getLocale();
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const record = await employees.findById(id, companyId);
  if (!record) notFound();
  if (role === "EMPLOYEE") {
    const own = await employees.findByUserId(userId, companyId);
    if (!own || own.id !== record.id) redirect("/app");
  }
  const canEdit = permissions.has("employees.directory.edit");
  const canSetStatus = permissions.has("employees.directory.setStatus");
  const statusLabel = t(
    `status.${record.status === "ACTIVE" ? "active" : record.status === "ON_LEAVE" ? "onLeave" : "resigned"}`,
  );
  const rows: { label: string; value: string }[] = [
    { label: t("fields.employeeCode"), value: record.employeeCode },
    { label: t("fields.email"), value: record.email },
    { label: t("fields.department"), value: record.department.name },
    { label: t("fields.position"), value: record.position.name },
    {
      label: t("fields.joinDate"),
      value: dateFormat.format(record.joinDate),
    },
    { label: t("fields.status"), value: statusLabel },
    {
      label: t("fields.signIn"),
      value: record.userId ? t("signInLinked") : t("signInNotLinked"),
    },
  ];
  return (
    <div>
      <Link
        href="/app/employees"
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {t("back")}
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{record.fullName}</h1>
          <StatusPill status={record.status} label={statusLabel} />
        </div>
        {canEdit && (
          <Link
            href={`/app/employees/${record.id}/edit`}
            className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {t("edit")}
          </Link>
        )}
      </div>
      <dl className="mt-6 max-w-xl divide-y divide-border rounded-xl border border-border bg-surface">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 px-5 py-3"
          >
            <dt className="text-sm text-muted">{row.label}</dt>
            <dd className="text-right text-sm font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>
      {canSetStatus && (
        <StatusForm employeeId={record.id} currentStatus={record.status} />
      )}
    </div>
  );
}
