// Company settings helpers: the timezone is a hand-picked IANA
// zone stored under Company.settings.timezone, and the employee
// code prefix is stored uppercase on the company row.

export function isValidTimezone(zone: string): boolean {
  if (!zone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone.trim() });
    return true;
  } catch {
    return false;
  }
}

export function normalizeEmployeeCodePrefix(prefix: string): string {
  return prefix.trim().toUpperCase();
}

export function isValidEmployeeCodePrefix(prefix: string): boolean {
  const normalized = normalizeEmployeeCodePrefix(prefix);
  return (
    normalized.length >= 1 &&
    normalized.length <= 10 &&
    /^[A-Z0-9]+$/.test(normalized)
  );
}

// Short list of zones offered as suggestions under the timezone
// field; any valid IANA zone is accepted, not just these.
export const TIMEZONE_SUGGESTIONS: string[] = [
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
  "Asia/Singapore",
  "Asia/Kuala_Lumpur",
  "Asia/Bangkok",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];
