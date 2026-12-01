"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

export type NavLink = {
  href: string;
  label: string;
};

export default function AppNav({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  const t = useTranslations("app");
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    function sync() {
      const list = listRef.current;
      if (!list) return;
      if (query.matches) list.removeAttribute("popover");
      else list.setAttribute("popover", "auto");
    }
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return (
    <nav aria-label={t("menu")}>
      <button
        type="button"
        className="app-nav-toggle rounded-full border border-border px-3 py-1.5 text-sm"
        popoverTarget="app-nav-list"
        aria-controls="app-nav-list"
      >
        {t("menu")}
      </button>
      <ul id="app-nav-list" ref={listRef} popover="auto" className="app-nav-list">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
