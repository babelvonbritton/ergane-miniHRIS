import Link from "next/link";
import { getTranslations } from "next-intl/server";
import ErganeLockup from "@/components/ErganeLockup";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { signInWithGoogle } from "@/lib/actions";

export default async function LoginPage() {
  const t = await getTranslations("login");
  const tLegal = await getTranslations("legal");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <div className="flex w-full flex-col items-start gap-3">
        {/* 77% of the card width puts the tagline (65% across the image) on the card's center line. */}
        <ErganeLockup className="w-[77%]" />
      </div>
      <div className="flex w-full flex-col gap-3 rounded-2xl border border-border bg-surface p-6 text-left">
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted">{t("descriptor")}</p>
        <form action={signInWithGoogle}>
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-button-primary px-5 py-3 font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
          >
            {t("googleButton")}
          </button>
        </form>
      </div>
      <div className="flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
      <div className="flex items-center gap-4 text-sm text-muted">
        <Link href="/privacy" className="underline-offset-4 hover:underline">
          {tLegal("privacy")}
        </Link>
        <Link href="/terms" className="underline-offset-4 hover:underline">
          {tLegal("terms")}
        </Link>
      </div>
    </main>
  );
}
