"use client";

import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { startPressPulse } from "@/lib/press-pulse";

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
  const buttonRef = useRef<HTMLButtonElement>(null);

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

  function pulseOnKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Enter" || event.key === " ") {
      startPressPulse(buttonRef.current);
    }
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className="theme-toggle press-pulse rounded-full border border-border"
      onClick={toggle}
      onPointerDown={() => startPressPulse(buttonRef.current)}
      onKeyDown={pulseOnKey}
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
