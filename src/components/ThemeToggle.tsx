"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

const STORAGE_KEY = "ergane-color-scheme";

function systemScheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function renderedScheme(): "light" | "dark" {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return systemScheme();
}

function applyScheme(scheme: "light" | "dark" | "light dark") {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", scheme);
}

export default function ThemeToggle() {
  const t = useTranslations("theme");

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) {
        applyScheme(
          event.newValue === "light" || event.newValue === "dark"
            ? event.newValue
            : "light dark",
        );
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function toggle() {
    const target: "light" | "dark" =
      renderedScheme() === "dark" ? "light" : "dark";
    if (target === systemScheme()) {
      localStorage.removeItem(STORAGE_KEY);
      applyScheme("light dark");
    } else {
      localStorage.setItem(STORAGE_KEY, target);
      applyScheme(target);
    }
  }

  return (
    <button
      type="button"
      className="theme-toggle inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm"
      onClick={toggle}
    >
      <span className="theme-option-dark items-center gap-2">
        <span aria-hidden="true">☾</span>
        <span>{t("switchToDark")}</span>
      </span>
      <span className="theme-option-light items-center gap-2">
        <span aria-hidden="true">☀</span>
        <span>{t("switchToLight")}</span>
      </span>
    </button>
  );
}
