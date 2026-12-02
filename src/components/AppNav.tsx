"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

export type NavIconName =
  | "dashboard"
  | "employees"
  | "attendance"
  | "leave"
  | "payroll"
  | "recruitment"
  | "settings";

export type NavLink = {
  href: string;
  label: string;
  icon: NavIconName;
};

// Small inline icons for the nav. When the sidebar is collapsed
// only the icon shows, so each link keeps its label as an
// accessible name and a tooltip.
function NavIcon({ name }: { name: NavIconName }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  } as const;
  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "employees":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" />
          <path d="M16 4.5a3.5 3.5 0 0 1 0 7" />
          <path d="M17.5 15.5c2 .6 3.5 2 4 4.5" />
        </svg>
      );
    case "attendance":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        </svg>
      );
    case "leave":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      );
    case "payroll":
      return (
        <svg {...common}>
          <rect x="2.5" y="6" width="19" height="12" rx="2" />
          <circle cx="12" cy="12" r="2.75" />
          <path d="M6 12h.01M18 12h.01" />
        </svg>
      );
    case "recruitment":
      return (
        <svg {...common}>
          <rect x="3" y="8" width="18" height="12" rx="2" />
          <path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.25" />
          <path d="M19 12a7 7 0 0 0-.14-1.4l2-1.55-2-3.46-2.35.95a7 7 0 0 0-2.42-1.4L13.7 2.6h-3.4l-.39 2.54a7 7 0 0 0-2.42 1.4l-2.35-.95-2 3.46 2 1.55A7 7 0 0 0 5 12c0 .48.05.94.14 1.4l-2 1.55 2 3.46 2.35-.95c.72.6 1.54 1.08 2.42 1.4l.39 2.54h3.4l.39-2.54a7 7 0 0 0 2.42-1.4l2.35.95 2-3.46-2-1.55c.09-.46.14-.92.14-1.4Z" />
        </svg>
      );
  }
}

export default function AppNav({
  links,
  collapsed = false,
}: {
  links: NavLink[];
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const t = useTranslations("app");
  const listRef = useRef<HTMLUListElement>(null);

  // A popover only closes on an outside click or Escape, never
  // when a link inside it is tapped, so close it explicitly on
  // navigation. On desktop the popover attribute is removed and
  // the list is a static sidebar, so there is nothing to close.
  function closeMenu() {
    const list = listRef.current;
    if (list?.hasAttribute("popover")) list.hidePopover();
  }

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
      <ul
        id="app-nav-list"
        ref={listRef}
        popover="auto"
        className={`app-nav-list ${collapsed ? "app-nav-list--collapsed" : ""}`}
      >
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              onClick={closeMenu}
              aria-current={pathname === link.href ? "page" : undefined}
              aria-label={collapsed ? link.label : undefined}
              title={collapsed ? link.label : undefined}
            >
              <NavIcon name={link.icon} />
              <span className={collapsed ? "sr-only" : ""}>{link.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
