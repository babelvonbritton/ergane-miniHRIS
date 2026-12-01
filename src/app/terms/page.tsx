import type { Metadata } from "next";
import { connection } from "next/server";
import { getLocale } from "next-intl/server";
import LegalPage from "@/components/LegalPage";
import { legalContentFor, termsContent } from "@/lib/legal-content";

export async function generateMetadata(): Promise<Metadata> {
  const content = legalContentFor(termsContent, await getLocale());
  return { title: `${content.title} | Ergane` };
}

export default async function TermsPage() {
  await connection();
  const content = legalContentFor(termsContent, await getLocale());
  return <LegalPage {...content} />;
}
