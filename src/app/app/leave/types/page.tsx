import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requireLeaveAdmin } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaLeaveTypeRepository } from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import { LeaveTypeRow, NewLeaveTypeForm } from "../LeaveTypeForms";

export default async function Page() {
  const t = await getTranslations("leave");
  const { userId, companyId } = await requireLeaveAdmin();
  enterTenantContext({ userId, companyId });
  const client = createPrismaClient();
  const leaveTypes = new PrismaLeaveTypeRepository(client);
  const types = await leaveTypes.listByCompany(companyId);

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
    </div>
  );
}
