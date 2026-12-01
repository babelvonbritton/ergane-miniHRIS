import { test, expect } from "vitest";
import {
  closesAtToDate,
  closesAtToValue,
  validateCvFile,
} from "../src/lib/recruitment-validation";

const pdf = { type: "application/pdf", size: 120000, name: "cv.pdf" };

test("a PDF under 5 MB is valid", () => {
  expect(validateCvFile(pdf)).toBeUndefined();
  expect(validateCvFile({ ...pdf, size: 5 * 1024 * 1024 })).toBeUndefined();
});

test("a file that is not a PDF is refused", () => {
  expect(validateCvFile({ ...pdf, type: "image/png", name: "cv.png" })).toBe(
    "invalidCv",
  );
  expect(validateCvFile({ ...pdf, type: "application/msword", name: "cv.doc" })).toBe(
    "invalidCv",
  );
});

test("a .pdf name counts when the browser reports no type", () => {
  expect(validateCvFile({ ...pdf, type: "" })).toBeUndefined();
  expect(validateCvFile({ ...pdf, type: "", name: "cv" })).toBe("invalidCv");
});

test("a file over 5 MB is refused", () => {
  expect(validateCvFile({ ...pdf, size: 5 * 1024 * 1024 + 1 })).toBe(
    "tooLarge",
  );
});

test("the closing date is the last open day, stored as its end in UTC", () => {
  const date = closesAtToDate("2026-12-31");
  expect(date?.toISOString()).toBe("2026-12-31T23:59:59.999Z");
  expect(closesAtToDate("2026-02-30")).toBeNull();
  expect(closesAtToValue(date)).toBe("2026-12-31");
  expect(closesAtToValue(null)).toBe("");
});

test("the closing date ends at the end of the day in the zone", () => {
  expect(
    closesAtToDate("2026-12-15", "Asia/Jakarta")?.toISOString(),
  ).toBe("2026-12-15T16:59:59.999Z");
  expect(closesAtToDate("2026-02-30", "Asia/Jakarta")).toBeNull();
});

test("the closing date follows daylight saving", () => {
  expect(
    closesAtToDate("2026-07-15", "America/New_York")?.toISOString(),
  ).toBe("2026-07-16T03:59:59.999Z");
  expect(
    closesAtToDate("2026-01-15", "America/New_York")?.toISOString(),
  ).toBe("2026-01-16T04:59:59.999Z");
});
