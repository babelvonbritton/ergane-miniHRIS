import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import ErganeLockup from "@/components/ErganeLockup";
import CompanyBadge from "@/components/CompanyBadge";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import Pagination from "@/components/Pagination";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaJobPostingRepository } from "@/lib/prisma-repositories";
import { logError } from "@/lib/error-log";
import { PAGE_SIZE, parsePage, type PageResult } from "@/lib/pagination";
import type { JobPostingRecord } from "@/lib/repositories";

const FALLBACK_POSTINGS: JobPostingRecord[] = [
  {
    id: "demo-1",
    title: "Staff Administrasi",
    description:
      "Mengelola dokumen dan administrasi harian perusahaan, termasuk pengarsipan dan penjadwalan.",
    responsibilities: null,
    requirements: null,
    salaryMin: null,
    salaryMax: null,
    closesAt: null,
    companyName: "PT Contoh Sejahtera",
  },
  {
    id: "demo-2",
    title: "Frontend Developer",
    description:
      "Membangun dan memelihara antarmuka aplikasi internal perusahaan dengan React dan TypeScript.",
    responsibilities: null,
    requirements: null,
    salaryMin: null,
    salaryMax: null,
    closesAt: null,
    companyName: "PT Contoh Sejahtera",
  },
];

export default async function CareersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const t = await getTranslations("careers");
  await connection();
  const params = await searchParams;
  const page = parsePage(params.page);
  const prisma = createPrismaClient();
  let postingPage: PageResult<JobPostingRecord> | null = null;
  try {
    postingPage = await new PrismaJobPostingRepository(prisma).listPublished({
      page,
      pageSize: PAGE_SIZE,
    });
  } catch (error) {
    // The public careers page has no company to scope a row to:
    // the failure is logged to the console only.
    await logError(null, { context: "careers.list", error });
    postingPage = null;
  }
  const shown = postingPage?.items ?? FALLBACK_POSTINGS;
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
      <h1 className="mt-4 text-lg font-medium">{t("title")}</h1>
      {postingPage === null && (
        <p className="mt-4 text-sm text-muted">{t("fallbackNote")}</p>
      )}
      {shown.length === 0 ? (
        <p className="mt-8 text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {shown.map((posting) => (
            <li
              key={posting.id}
              className="rounded-xl border border-border bg-surface"
            >
              {postingPage === null ? (
                <article className="p-5">
                  <h2 className="text-xl font-semibold">{posting.title}</h2>
                  <p className="mt-2">
                    <CompanyBadge name={posting.companyName} />
                  </p>
                  <p className="mt-3">{posting.description}</p>
                </article>
              ) : (
                <Link
                  href={`/careers/${posting.id}`}
                  className="block rounded-xl p-5 hover:bg-border/25 motion-safe:transition-colors"
                >
                  <article>
                    <h2 className="text-xl font-semibold">{posting.title}</h2>
                    <p className="mt-2">
                      <CompanyBadge name={posting.companyName} />
                    </p>
                    <p className="mt-3">{posting.description}</p>
                  </article>
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {postingPage && (
        <Pagination
          page={postingPage.page}
          total={postingPage.total}
          basePath="/careers"
          params={{}}
        />
      )}
    </main>
  );
}
