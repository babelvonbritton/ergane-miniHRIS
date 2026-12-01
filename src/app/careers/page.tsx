import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import ErganeMark from "@/components/ErganeMark";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaJobPostingRepository } from "@/lib/prisma-repositories";
import type { JobPostingRecord } from "@/lib/repositories";

const FALLBACK_POSTINGS: JobPostingRecord[] = [
  {
    id: "demo-1",
    title: "Staff Administrasi",
    description:
      "Mengelola dokumen dan administrasi harian perusahaan, termasuk pengarsipan dan penjadwalan.",
    companyName: "PT Contoh Sejahtera",
  },
  {
    id: "demo-2",
    title: "Frontend Developer",
    description:
      "Membangun dan memelihara antarmuka aplikasi internal perusahaan dengan React dan TypeScript.",
    companyName: "PT Contoh Sejahtera",
  },
];

export default async function CareersPage() {
  const t = await getTranslations("careers");
  await connection();
  const prisma = createPrismaClient();
  let postings: JobPostingRecord[] | null = null;
  try {
    postings = await new PrismaJobPostingRepository(prisma).listPublished();
  } catch {
    postings = null;
  } finally {
    await prisma.$disconnect();
  }
  const shown = postings ?? FALLBACK_POSTINGS;
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div
        role="note"
        className="rounded-xl border-2 border-ergane-gold bg-ergane-navy p-4 text-center text-lg font-bold text-white"
      >
        {t("demoBanner")}
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <ErganeMark className="h-12 w-12 text-wordmark" />
        <div className="me-auto">
          <p className="font-display text-2xl font-semibold">Ergane</p>
          <h1 className="text-lg font-medium">{t("title")}</h1>
        </div>
        <LanguageSwitcher />
      </div>
      {postings === null && (
        <p className="mt-4 text-sm text-muted">{t("fallbackNote")}</p>
      )}
      {shown.length === 0 ? (
        <p className="mt-8 text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {shown.map((posting) => (
            <li
              key={posting.id}
              className="rounded-xl border border-border bg-surface p-5"
            >
              <article>
                <h2 className="text-xl font-semibold">{posting.title}</h2>
                <p className="mt-1 text-sm text-muted">
                  {posting.companyName}
                </p>
                <p className="mt-3">{posting.description}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
