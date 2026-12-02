import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import CompanyBadge from "@/components/CompanyBadge";
import ErganeLockup from "@/components/ErganeLockup";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { isCvStorageConfigured } from "@/lib/cv-storage";
import { logError } from "@/lib/error-log";
import { formatIDR } from "@/lib/payroll";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaJobPostingRepository } from "@/lib/prisma-repositories";
import ApplyForm from "./ApplyForm";

export default async function CareersDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations("careers");
  const locale = await getLocale();
  await connection();
  const prisma = createPrismaClient();
  let posting = null;
  try {
    posting = await new PrismaJobPostingRepository(prisma).findPublishedById(
      id,
    );
  } catch (error) {
    // The public careers page has no company to scope a row to:
    // the failure is logged to the console only.
    await logError(null, { context: "careers.detail", error });
    posting = null;
  }
  if (!posting) notFound();
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div
        role="note"
        className="rounded-xl border-2 border-ergane-gold bg-ergane-navy p-4 text-center text-lg font-bold text-white"
      >
        {t("demoBanner")}
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <ErganeLockup className="w-44" />
        <LanguageSwitcher />
      </div>
      <Link
        href="/careers"
        className="mt-4 inline-block text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {t("back")}
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{posting.title}</h1>
      <p className="mt-2">
        <CompanyBadge name={posting.companyName} />
      </p>
      {(posting.salaryMin !== null || posting.salaryMax !== null) && (
        <p className="mt-3 text-lg font-medium">
          {posting.salaryMin !== null && posting.salaryMax !== null
            ? t("salaryRange", {
                min: formatIDR(posting.salaryMin, locale),
                max: formatIDR(posting.salaryMax, locale),
              })
            : posting.salaryMin !== null
              ? t("salaryFrom", {
                  amount: formatIDR(posting.salaryMin, locale),
                })
              : t("salaryUpTo", {
                  amount: formatIDR(posting.salaryMax ?? 0, locale),
                })}
        </p>
      )}
      {posting.closesAt && (
        <p className="mt-3 text-sm text-muted">
          {t("closesAt", {
            date: new Intl.DateTimeFormat(locale, {
              dateStyle: "medium",
              timeZone: "UTC",
            }).format(posting.closesAt),
          })}
        </p>
      )}
      <p className="mt-4 whitespace-pre-line">{posting.description}</p>
      {posting.responsibilities && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">{t("responsibilities")}</h2>
          <p className="mt-2 whitespace-pre-line">
            {posting.responsibilities}
          </p>
        </section>
      )}
      {posting.requirements && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">{t("requirements")}</h2>
          <p className="mt-2 whitespace-pre-line">{posting.requirements}</p>
        </section>
      )}
      <ApplyForm
        postingId={posting.id}
        cvStorageConfigured={isCvStorageConfigured()}
      />
    </main>
  );
}
