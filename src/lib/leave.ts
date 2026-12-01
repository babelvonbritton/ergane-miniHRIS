// Pure helpers for leave dates. Leave dates are calendar dates
// stored as UTC midnight, the same convention as joinDate and the
// attendance module's UTC wall times: the company has no timezone
// setting yet (that comes with Settings).

export function parseUtcDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

// Inclusive calendar days between two UTC-midnight dates: a
// same-day request is one day.
export function leaveDays(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}
