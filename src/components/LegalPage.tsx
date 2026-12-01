import Link from "next/link";
import { getTranslations } from "next-intl/server";
import ErganeLockup from "@/components/ErganeLockup";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import type { LegalContent, LegalSection } from "@/lib/legal-content";

export default async function LegalPage({
  title,
  updated,
  intro,
  sections,
}: LegalContent) {
  const tLegal = await getTranslations("legal");
  const tFooter = await getTranslations("footer");
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ErganeLockup className="w-44" />
        <LanguageSwitcher />
      </div>
      <article className="mt-8">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{updated}</p>
        <p className="mt-4 leading-relaxed">{intro}</p>
        {sections.map((section: LegalSection) => (
          <section key={section.heading} className="mt-8">
            <h2 className="text-lg font-semibold">{section.heading}</h2>
            {section.paragraphs.map((paragraph, index) => (
              <p key={index} className="mt-3 leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </article>
      <footer className="mt-12 border-t border-border pt-4 text-sm text-muted">
        <div className="flex flex-wrap gap-4">
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            {tLegal("privacy")}
          </Link>
          <Link href="/terms" className="underline-offset-4 hover:underline">
            {tLegal("terms")}
          </Link>
          <Link href="/login" className="underline-offset-4 hover:underline">
            {tLegal("backToLogin")}
          </Link>
        </div>
        <p className="mt-3">
          {tFooter("copyright", { year: new Date().getFullYear() })}
        </p>
      </footer>
    </main>
  );
}
