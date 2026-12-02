"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { reportErrorFromBoundary } from "@/app/actions";

// The segment error page: a friendly message, a Try again
// button, and the reference code of the stored error-log row, so
// a report of "it broke" becomes an id the owner can look up.
// The code arrives from the server action; while it is pending
// nothing is shown, and when there is no row (no signed-in
// company) the Next.js digest is shown instead — it is in the
// Vercel logs too.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errorPage");
  const [code, setCode] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  useEffect(() => {
    let cancelled = false;
    reportErrorFromBoundary({ digest: error.digest, message: error.message })
      .then((result) => {
        if (!cancelled) {
          setCode(result.code);
          setReported(true);
        }
      })
      .catch(() => {
        if (!cancelled) setReported(true);
      });
    return () => {
      cancelled = true;
    };
  }, [error.digest, error.message]);
  const reference = code ?? (reported && error.digest ? error.digest : null);
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <div role="alert">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="mt-4 text-muted">{t("body")}</p>
        {reference && (
          <p className="mt-4 text-sm font-medium">
            {t("reference", { code: reference })}
          </p>
        )}
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("retry")}
        </button>
        <Link
          href="/app"
          className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {t("home")}
        </Link>
      </div>
    </main>
  );
}
