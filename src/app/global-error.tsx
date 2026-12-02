"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { reportErrorFromBoundary } from "@/app/actions";

// The root error page: it replaces the whole layout, including
// the translation provider, so its copy is plain English. Same
// shape as the segment error page: a friendly message, a Try
// again button, and the reference code of the stored error-log
// row (or the Next.js digest when there is no row).
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
    <html lang="en">
      <body>
        <main className="mx-auto w-full max-w-3xl px-4 py-6">
          <div role="alert">
            <h1 className="text-2xl font-semibold">Something went wrong</h1>
            <p className="mt-4 text-muted">
              The page could not be loaded. Try again, and if the
              problem keeps happening, quote the reference below when
              you report it.
            </p>
            {reference && (
              <p className="mt-4 text-sm font-medium">
                Reference: {reference}
              </p>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              Try again
            </button>
            <Link
              href="/app"
              className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              Back to the dashboard
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
