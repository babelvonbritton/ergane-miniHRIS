import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaCompanyRepository } from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import SettingsForm from "../SettingsForm";

export default async function Page() {
  const { userId, companyId } = await requirePermission("payroll.settings.view");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("payroll");
  const client = createPrismaClient();
  const company = new PrismaCompanyRepository(client);
  const settings = await company.findPayrollSettings(companyId);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("settings")}</h1>
        <Link
          href="/app/payroll"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("back")}
        </Link>
      </div>
      <SettingsForm
        initialValues={{
          ptkp: String(settings.ptkp),
          biayaJabatanPct: String(settings.biayaJabatanPct),
          biayaJabatanCap: String(settings.biayaJabatanCap),
          kesehatanCap: String(settings.kesehatanCap),
          kesehatanEmployeePct: String(settings.kesehatanEmployeePct),
          kesehatanEmployerPct: String(settings.kesehatanEmployerPct),
          jhtEmployeePct: String(settings.jhtEmployeePct),
          jhtEmployerPct: String(settings.jhtEmployerPct),
          jkkPct: String(settings.jkkPct),
          jkmPct: String(settings.jkmPct),
          jpCap: String(settings.jpCap),
          jpEmployeePct: String(settings.jpEmployeePct),
          jpEmployerPct: String(settings.jpEmployerPct),
          brackets: settings.taxBrackets.map((bracket) => ({
            upTo: bracket.upTo === null ? "" : String(bracket.upTo),
            rate: String(bracket.rate),
          })),
        }}
      />
    </div>
  );
}
