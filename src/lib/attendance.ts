// Pure helpers for attendance days. Day boundaries are UTC: the
// company timezone is display-only, so a check-in before 07:00
// WIB still lands on the previous UTC day.

export function dayRange(date: Date): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

export function toDateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Times are stored as UTC wall times. Formatting takes the
// company timezone (default UTC when the company has none set),
// so the same instant reads in the zone the company chose.
export function formatTime(
  date: Date,
  locale: string,
  timeZone = "UTC",
): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(date);
}

export function formatDate(
  date: Date,
  locale: string,
  timeZone = "UTC",
): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone,
  }).format(date);
}

export function formatDateTime(
  date: Date,
  locale: string,
  timeZone = "UTC",
): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: "h23",
    timeZone,
  }).format(date);
}
