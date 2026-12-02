import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaLeaveTypeRepository } from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import { LeaveTypeRow, NewLeaveTypeForm } from "../LeaveTypeForms";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const t = await getTranslations("leave");
  const { userId, companyId } = await requirePermission("leave.types.view");
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const client = createPrismaClient();
  const leaveTypes = new PrismaLeaveTypeRepository(client);
  const page = parsePage(params.page);
  const typePage = await leaveTypes.listByCompany(companyId, {
    page,
    pageSize: PAGE_SIZE,
  });
  const types = typePage.items;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("types")}</h1>
        <Link
          href="/app/leave"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>

      <NewLeaveTypeForm />

      {types.length === 0 ? (
        <p className="mt-8 text-muted">{t("noTypes")}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {types.map((type) => (
            <LeaveTypeRow
              key={type.id}
              id={type.id}
              name={type.name}
              defaultDays={type.defaultDays}
              requestCount={type.requestCount}
            />
          ))}
        </ul>
      )}
      <Pagination
        page={typePage.page}
        total={typePage.total}
        basePath="/app/leave/types"
        params={{}}
      />
    </div>
  );
}
