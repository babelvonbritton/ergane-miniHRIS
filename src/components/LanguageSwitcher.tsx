"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setLocale } from "@/lib/locale";

export default function LanguageSwitcher() {
  const locale = useLocale();
  const t = useTranslations("common");
  const [isPending, startTransition] = useTransition();

  function handleClick(nextLocale: "en" | "id") {
    if (nextLocale === locale) return;
    startTransition(async () => {
      await setLocale(nextLocale);
    });
  }

  return (
    <div
      role="group"
      aria-label={t("language")}
      className="inline-flex rounded-full border border-border p-0.5"
    >
      <button
        type="button"
        aria-pressed={locale === "en"}
        disabled={isPending}
        onClick={() => handleClick("en")}
        className="rounded-full px-2.5 py-1 text-sm disabled:opacity-50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95 aria-pressed:bg-button-primary aria-pressed:text-button-primary-text"
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={locale === "id"}
        disabled={isPending}
        onClick={() => handleClick("id")}
        className="rounded-full px-2.5 py-1 text-sm disabled:opacity-50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95 aria-pressed:bg-button-primary aria-pressed:text-button-primary-text"
      >
        ID
      </button>
    </div>
  );
}
