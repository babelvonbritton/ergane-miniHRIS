import { getTranslations } from "next-intl/server";
import ErganeMark from "@/components/ErganeMark";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { signInWithGoogle } from "@/lib/actions";

export default async function LoginPage() {
  const t = await getTranslations("login");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <div className="flex flex-col items-center gap-3">
        <ErganeMark className="h-20 w-20 text-wordmark" />
        <p className="font-display text-4xl font-semibold">Ergane</p>
        <p className="text-lg font-medium text-tagline">{t("tagline")}</p>
        <p className="text-sm text-muted">Ergane HRIS Solutions</p>
      </div>
      <div className="flex w-full flex-col gap-3 rounded-2xl border border-border bg-surface p-6 text-left">
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted">{t("descriptor")}</p>
        <form action={signInWithGoogle}>
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-button-primary px-5 py-3 font-medium text-button-primary-text transition-colors hover:bg-button-primary-hover"
          >
            {t("googleButton")}
          </button>
        </form>
      </div>
      <div className="flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
    </main>
  );
}
