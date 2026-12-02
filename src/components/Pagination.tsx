// One pagination control for every list: Previous / Next links
// plus "Page X of Y". A server component, so it renders plain
// links that keep the page's other filters in the URL; the
// current page number is text, not a link. Nothing renders for
// a single page.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { pageCount } from "@/lib/pagination";

const linkClass =
  "rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95";
const disabledClass =
  "rounded-full border border-border px-4 py-2 text-sm text-muted opacity-60";

export default async function Pagination({
  page,
  total,
  basePath,
  params,
  paramName = "page",
}: {
  page: number;
  total: number;
  basePath: string;
  // The page's other query params, kept in the links; the page
  // param itself is not passed here.
  params: Record<string, string | undefined>;
  paramName?: string;
}) {
  const t = await getTranslations("pagination");
  const totalPages = pageCount(total);
  if (totalPages <= 1) return null;
  const hrefFor = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") query.set(key, value);
    }
    query.set(paramName, String(target));
    return `${basePath}?${query.toString()}`;
  };
  return (
    <nav aria-label={t("label")} className="mt-6 flex items-center justify-center gap-3">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={linkClass}>
          {t("previous")}
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          {t("previous")}
        </span>
      )}
      <span aria-current="page" className="text-sm text-muted">
        {t("pageOf", { current: page, total: totalPages })}
      </span>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={linkClass}>
          {t("next")}
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          {t("next")}
        </span>
      )}
    </nav>
  );
}
