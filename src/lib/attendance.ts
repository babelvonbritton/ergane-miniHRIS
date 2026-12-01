// Pure helpers for attendance days. Day boundaries are UTC: the
// company timezone drives how times are shown and entered (the
// list, history, and the record/edit forms all read in that zone),
// but a check-in before 07:00 WIB still lands on the previous
// UTC day, and storage stays UTC.

export function dayRange(date: Date): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

// The wall-clock parts of an instant in a zone, read with
// formatToParts so no locale's date shape can leak in.
function zoneParts(date: Date, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return values;
}

export function toDateInput(date: Date, timeZone = "UTC"): string {
  const parts = zoneParts(date, timeZone);
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");
  return `${parts.year}-${month}-${day}`;
}

export function toTimeInput(date: Date | null, timeZone = "UTC"): string {
  if (!date) return "";
  const parts = zoneParts(date, timeZone);
  const hour = String(parts.hour).padStart(2, "0");
  const minute = String(parts.minute).padStart(2, "0");
  return `${hour}:${minute}`;
}

// The zone offset at an instant, in milliseconds: the zone wall
// time read as if it were UTC, minus the instant itself.
function zoneOffsetMs(date: Date, timeZone: string): number {
  const parts = zoneParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - date.getTime();
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// Read a date plus an HH:MM wall time as a time in the zone and
// return the UTC instant it denotes. The offset is taken at the
// instant itself, in two passes, so a daylight-saving transition
// between the first guess and the true instant still settles.
export function parseWallTimeInZone(
  date: string,
  time: string,
  timeZone: string,
): Date | null {
  if (!date || !TIME_PATTERN.test(time)) return null;
  const guess = new Date(`${date}T${time}:00.000Z`);
  if (Number.isNaN(guess.getTime())) return null;
  let utc = guess.getTime() - zoneOffsetMs(guess, timeZone);
  utc = guess.getTime() - zoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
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
