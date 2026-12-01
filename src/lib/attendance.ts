// Pure helpers for attendance days. Day boundaries are UTC: the
// company has no timezone setting yet (that comes with Settings),
// so a check-in before 07:00 WIB lands on the previous UTC day.
// Office hours fall after that, so the boundary is safe for now.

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

// Times are stored and shown as UTC wall times until the company
// timezone lands in Settings, so formatting pins timeZone: "UTC".
export function formatTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }).format(date);
}

export function formatDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}
