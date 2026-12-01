"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

const STORAGE_KEY = "ergane-color-scheme";

// The default theme is light. The system preference is never followed:
// dark is an explicit opt-in through this toggle only.
function renderedScheme(): "light" | "dark" {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return "light";
}

function applyScheme(scheme: "light" | "dark") {
  document.documentElement.dataset.theme = scheme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", scheme);
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute(
      "content",
      scheme === "dark" ? "#172C4B" : "#FAF6F2",
    );
  }
}

export default function ThemeToggle() {
  const t = useTranslations("theme");

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) {
        applyScheme(event.newValue === "dark" ? "dark" : "light");
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function toggle() {
    const target: "light" | "dark" =
      renderedScheme() === "dark" ? "light" : "dark";
    localStorage.setItem(STORAGE_KEY, target);
    applyScheme(target);
  }

  return (
    <button
      type="button"
      className="theme-toggle rounded-full border border-border motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
      onClick={toggle}
    >
      <span className="theme-toggle-knob" aria-hidden="true">
        <span className="theme-option-dark">☾</span>
        <span className="theme-option-light">☀</span>
      </span>
      <span className="sr-only theme-option-dark">{t("switchToDark")}</span>
      <span className="sr-only theme-option-light">
        {t("switchToLight")}
      </span>
    </button>
  );
}
