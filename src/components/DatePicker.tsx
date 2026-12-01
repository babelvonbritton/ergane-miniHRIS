"use client";

import { useId, useRef, useState } from "react";
import { useLocale } from "next-intl";

// A custom date picker: a button that opens a calendar in a
// top-layer popover, with a hidden input carrying the value for the
// form. No native date input is used anywhere in the app.

function parseDate(value: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function toValue(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export default function DatePicker({
  name,
  defaultValue = "",
  today,
  id,
  ariaInvalid,
  describedBy,
}: {
  name: string;
  defaultValue?: string;
  // Today's date as YYYY-MM-DD, in the company timezone when the
  // page knows it; the UTC date when absent. It sets the initial
  // view and marks the today cell.
  today?: string;
  id?: string;
  ariaInvalid?: boolean;
  describedBy?: string;
}) {
  const locale = useLocale();
  const panelId = useId();
  const popoverRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(defaultValue);
  const parsed = parseDate(value);
  const now = new Date();
  const todayParts = parseDate(today ?? "") ?? {
    y: now.getUTCFullYear(),
    m: now.getUTCMonth() + 1,
    d: now.getUTCDate(),
  };
  const [viewYear, setViewYear] = useState(parsed?.y ?? todayParts.y);
  const [viewMonth, setViewMonth] = useState(
    (parsed?.m ?? todayParts.m) - 1,
  );
  // The default value can change after a save, when the server hands
  // back fresh values: follow it instead of keeping the first one.
  const [prevDefaultValue, setPrevDefaultValue] = useState(defaultValue);
  if (defaultValue !== prevDefaultValue) {
    setPrevDefaultValue(defaultValue);
    setValue(defaultValue);
    const next = parseDate(defaultValue);
    if (next) {
      setViewYear(next.y);
      setViewMonth(next.m - 1);
    }
  }

  const firstDay =
    (
      new Intl.Locale(locale) as Intl.Locale & {
        weekInfo?: { firstDay?: number };
      }
    ).weekInfo?.firstDay === 7
      ? 0
      : 1;
  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
      new Date(Date.UTC(2026, 0, 4 + ((firstDay + i) % 7))),
    ),
  );
  const monthName = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(viewYear, viewMonth, 1)));
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
  const firstWeekday =
    (new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay() - firstDay + 7) % 7;
  const cells: (number | null)[] = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const display = parsed
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d)))
    : "—";

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  }

  function pick(day: number) {
    setValue(toValue(viewYear, viewMonth + 1, day));
    popoverRef.current?.hidePopover();
  }

  return (
    <span className="relative inline-block w-full">
      <button
        type="button"
        id={id}
        aria-describedby={describedBy}
        popoverTarget={panelId}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-surface px-3 py-2 text-left motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.98] ${ariaInvalid ? "border-danger" : "border-border"}`}
      >
        <span>{display}</span>
        <span aria-hidden="true" className="text-muted">
          ⌄
        </span>
      </button>
      <input type="hidden" name={name} value={value} />
      <div
        ref={popoverRef}
        id={panelId}
        popover="auto"
        className="picker-panel w-72"
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="rounded-full px-3 py-1 hover:bg-surface-muted motion-safe:transition-colors motion-safe:active:scale-95"
          >
            ‹
          </button>
          <span className="font-medium">{monthName}</span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="rounded-full px-3 py-1 hover:bg-surface-muted motion-safe:transition-colors motion-safe:active:scale-95"
          >
            ›
          </button>
        </div>
        <div
          className="mt-2 grid grid-cols-7 gap-1 text-center text-xs text-muted"
          aria-hidden="true"
        >
          {weekdayNames.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((day, i) =>
            day === null ? (
              <span key={`blank-${i}`} />
            ) : (
              <button
                key={day}
                type="button"
                onClick={() => pick(day)}
                aria-label={toValue(viewYear, viewMonth + 1, day)}
                aria-pressed={
                  parsed?.y === viewYear &&
                  parsed?.m === viewMonth + 1 &&
                  parsed?.d === day
                }
                aria-current={
                  todayParts.y === viewYear &&
                  todayParts.m === viewMonth + 1 &&
                  todayParts.d === day
                    ? "date"
                    : undefined
                }
                className={`rounded-full py-1.5 text-sm hover:bg-surface-muted aria-pressed:bg-button-primary aria-pressed:font-semibold aria-pressed:text-button-primary-text motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95 ${
                  todayParts.y === viewYear &&
                  todayParts.m === viewMonth + 1 &&
                  todayParts.d === day
                    ? "ring-2 ring-inset ring-ergane-gold"
                    : ""
                }`}
              >
                {day}
              </button>
            ),
          )}
        </div>
      </div>
    </span>
  );
}
