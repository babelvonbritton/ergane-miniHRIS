import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function NotRegisteredPage() {
  const t = await getTranslations("login");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-muted">{t("notRegistered")}</p>
      <Link
        href="/login"
        className="rounded-full bg-button-primary px-5 py-3 font-medium text-button-primary-text hover:bg-button-primary-hover"
      >
        {t("title")}
      </Link>
    </main>
  );
}
