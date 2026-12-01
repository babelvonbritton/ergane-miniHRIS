import { test, expect } from "vitest";
import {
  dayRange,
  formatDate,
  formatTime,
  toDateInput,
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

test("formatDate renders a UTC date", () => {
  expect(formatDate(new Date("2026-12-01T08:30:00Z"), "en")).toBe(
    "Dec 1, 2026",
  );
});
