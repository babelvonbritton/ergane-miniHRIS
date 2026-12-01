import { test, expect } from "vitest";
import {
  dayRange,
  formatDate,
  formatTime,
  parseWallTimeInZone,
  toDateInput,
  toTimeInput,
} from "../src/lib/attendance";

test("dayRange spans one UTC day", () => {
  const { start, end } = dayRange(new Date("2026-12-01T10:30:00Z"));
  expect(start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  expect(end.toISOString()).toBe("2026-12-02T00:00:00.000Z");
});

test("dayRange ignores the time of day", () => {
  const { start } = dayRange(new Date("2026-12-01T23:59:59Z"));
  expect(start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
});

test("toDateInput formats a UTC date", () => {
  expect(toDateInput(new Date("2026-12-01T10:30:00Z"))).toBe("2026-12-01");
});

test("formatTime renders a UTC wall time", () => {
  expect(formatTime(new Date("2026-12-01T08:30:00Z"), "en")).toBe("08:30");
});

test("toDateInput reads the date in the zone", () => {
  // 01:00 in Jakarta on Dec 1 is still Nov 30 in UTC.
  expect(toDateInput(new Date("2026-11-30T18:00:00Z"), "Asia/Jakarta")).toBe(
    "2026-12-01",
  );
  expect(toDateInput(new Date("2026-11-30T18:00:00Z"))).toBe("2026-11-30");
});

test("toTimeInput reads the wall time in the zone", () => {
  expect(toTimeInput(new Date("2026-12-01T02:00:00Z"), "Asia/Jakarta")).toBe(
    "09:00",
  );
  expect(toTimeInput(new Date("2026-12-01T02:00:00Z"))).toBe("02:00");
  expect(toTimeInput(null, "Asia/Jakarta")).toBe("");
});

test("parseWallTimeInZone reads a wall time in the zone", () => {
  expect(
    parseWallTimeInZone("2026-12-01", "09:00", "Asia/Jakarta")?.toISOString(),
  ).toBe("2026-12-01T02:00:00.000Z");
});

test("parseWallTimeInZone handles half-hour offsets", () => {
  expect(
    parseWallTimeInZone("2026-12-01", "09:00", "Asia/Kolkata")?.toISOString(),
  ).toBe("2026-12-01T03:30:00.000Z");
});

test("parseWallTimeInZone follows daylight saving", () => {
  expect(
    parseWallTimeInZone("2026-07-01", "09:00", "America/New_York")?.toISOString(),
  ).toBe("2026-07-01T13:00:00.000Z");
  expect(
    parseWallTimeInZone("2026-01-01", "09:00", "America/New_York")?.toISOString(),
  ).toBe("2026-01-01T14:00:00.000Z");
});

test("parseWallTimeInZone rejects bad input", () => {
  expect(parseWallTimeInZone("2026-12-01", "25:00", "Asia/Jakarta")).toBeNull();
  expect(parseWallTimeInZone("", "09:00", "Asia/Jakarta")).toBeNull();
});

test("parseWallTimeInZone round-trips through the zone", () => {
  const parsed = parseWallTimeInZone("2026-12-01", "09:00", "Asia/Jakarta");
  expect(parsed).not.toBeNull();
  expect(toDateInput(parsed as Date, "Asia/Jakarta")).toBe("2026-12-01");
  expect(toTimeInput(parsed as Date, "Asia/Jakarta")).toBe("09:00");
});

test("formatDate renders a UTC date", () => {
  expect(formatDate(new Date("2026-12-01T08:30:00Z"), "en")).toBe(
    "Dec 1, 2026",
  );
});
