import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth-helpers";
import { buildPaycheckDocument, paycheckLabels } from "@/lib/paycheck";
import { formatIDR, formatPeriod } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaPayrollRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import PaycheckPreview from "@/components/PaycheckPreview";
import StatusPill from "../../StatusPill";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={strong ? "font-semibold" : "font-medium"}>{value}</dd>
    </div>
  );
}

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, role, companyId, permissions } = await requirePermission("payroll.payslips.view");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("payroll");
  const locale = await getLocale();
  const client = createPrismaClient();
  const employees = new PrismaEmployeeRepository(client);
  const payroll = new PrismaPayrollRepository(client);
  const slip = await payroll.findPayslipById(id, companyId);
  if (!slip) notFound();
  if (role === "EMPLOYEE") {
    const own = await employees.findByUserId(userId, companyId);
    if (!own || own.id !== slip.employeeId) redirect("/app/payroll");
  }
  const b = slip.breakdown;
  const backHref =
    role === "EMPLOYEE" ? "/app/payroll" : `/app/payroll/${slip.payrollRunId}`;
  const backLabel = role === "EMPLOYEE" ? t("back") : t("backToRun");
  // The PDF preview is a finalized-run-only option: draft amounts
  // can still change, so no PDF exists for them.
  const profile = await new PrismaCompanyRepository(client).findProfile(
    companyId,
  );
  const paycheckDoc =
    slip.runStatus === "FINALIZED"
      ? buildPaycheckDocument({
          companyName: profile?.name ?? "",
          employeeName: slip.employeeName,
          employeeCode: slip.employeeCode,
          period: slip.period,
          periodLabel: formatPeriod(slip.period, locale),
          breakdown: slip.breakdown,
          labels: paycheckLabels(t),
          formatAmount: (amount) => formatIDR(amount, locale),
        })
      : null;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {slip.employeeName} ({slip.employeeCode})
        </h1>
        <div className="flex flex-wrap gap-2">
          {paycheckDoc && permissions.has("payroll.paychecks.view") && (
            <PaycheckPreview document={paycheckDoc} />
          )}
          <Link
            href={backHref}
            className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {backLabel}
          </Link>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted">
          {formatPeriod(slip.period, locale)}
        </p>
        <StatusPill
          status={slip.runStatus}
          label={t(
            slip.runStatus === "DRAFT" ? "statusDraft" : "statusFinalized",
          )}
        />
      </div>

      <section className="mt-6 max-w-xl">
        <h2 className="text-lg font-semibold">{t("earnings")}</h2>
        <dl className="mt-3 flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
          <Row
            label={t("baseSalary")}
            value={formatIDR(b.earnings.baseSalary, locale)}
          />
          {b.earnings.allowances.map((item) => (
            <Row
              key={item.name}
              label={item.name}
              value={formatIDR(item.amount, locale)}
            />
          ))}
          <Row
            label={t("gross")}
            value={formatIDR(b.earnings.gross, locale)}
            strong
          />
        </dl>
      </section>

      <section className="mt-6 max-w-xl">
        <h2 className="text-lg font-semibold">{t("pph21")}</h2>
        <dl className="mt-3 flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
          <Row
            label={t("biayaJabatan")}
            value={formatIDR(b.biayaJabatan, locale)}
          />
          <Row
            label={t("pensionDeduction")}
            value={formatIDR(b.pensionDeduction, locale)}
          />
          <Row
            label={t("netMonthly")}
            value={formatIDR(b.netMonthly, locale)}
          />
          <Row
            label={t("annualizedNet")}
            value={formatIDR(b.annualizedNet, locale)}
          />
          <Row label={t("ptkp")} value={formatIDR(b.ptkp, locale)} />
          <Row label={t("pkp")} value={formatIDR(b.pkp, locale)} />
          <Row
            label={t("annualTax")}
            value={formatIDR(b.annualTax, locale)}
          />
          <Row
            label={t("pph21")}
            value={formatIDR(b.deductions.pph21, locale)}
            strong
          />
        </dl>
      </section>

      <section className="mt-6 max-w-xl">
        <h2 className="text-lg font-semibold">{t("deductions")}</h2>
        <dl className="mt-3 flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
          <Row
            label={t("pph21")}
            value={formatIDR(b.deductions.pph21, locale)}
          />
          <Row
            label={t("kesehatanEmployee")}
            value={formatIDR(b.deductions.bpjsKesehatanEmployee, locale)}
          />
          <Row
            label={t("jhtEmployee")}
            value={formatIDR(b.deductions.jhtEmployee, locale)}
          />
          <Row
            label={t("jpEmployee")}
            value={formatIDR(b.deductions.jpEmployee, locale)}
          />
          <Row
            label={t("totalEmployee")}
            value={formatIDR(b.deductions.totalEmployee, locale)}
            strong
          />
          <Row label={t("net")} value={formatIDR(b.net, locale)} strong />
        </dl>
      </section>

      <section className="mt-6 max-w-xl">
        <h2 className="text-lg font-semibold">
          {t("employerContributions")}
        </h2>
        <p className="mt-1 text-sm text-muted">{t("employerNote")}</p>
        <dl className="mt-3 flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
          <Row
            label={t("kesehatanEmployer")}
            value={formatIDR(b.employer.bpjsKesehatanEmployer, locale)}
          />
          <Row
            label={t("jhtEmployer")}
            value={formatIDR(b.employer.jhtEmployer, locale)}
          />
          <Row label={t("jkk")} value={formatIDR(b.employer.jkk, locale)} />
          <Row label={t("jkm")} value={formatIDR(b.employer.jkm, locale)} />
          <Row
            label={t("jpEmployer")}
            value={formatIDR(b.employer.jpEmployer, locale)}
          />
          <Row
            label={t("totalEmployer")}
            value={formatIDR(b.employer.totalEmployer, locale)}
            strong
          />
        </dl>
      </section>
    </div>
  );
}
