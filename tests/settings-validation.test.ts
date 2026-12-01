import { test, expect } from "vitest";
import {
  isValidEmployeeCodePrefix,
  isValidTimezone,
  normalizeEmployeeCodePrefix,
} from "../src/lib/settings";
import {
  validateSettingsProfileForm,
  type SettingsProfileFormValues,
} from "../src/lib/settings-validation";

const base: SettingsProfileFormValues = {
  name: "PT Contoh Sejahtera",
  timezone: "",
  employeeCodePrefix: "EMP",
  mapsLink: "",
  officeLat: "",
  officeLng: "",
  officeRadiusM: "",
};

test("valid IANA zones are accepted, junk is rejected", () => {
  expect(isValidTimezone("Asia/Jakarta")).toBe(true);
  expect(isValidTimezone("Europe/London")).toBe(true);
  expect(isValidTimezone("UTC")).toBe(true);
  expect(isValidTimezone("Asia/NotACity")).toBe(false);
  expect(isValidTimezone("Jakarta")).toBe(false);
  expect(isValidTimezone("")).toBe(false);
  expect(isValidTimezone("  ")).toBe(false);
});

test("the prefix is uppercased and must be 1–10 alphanumeric characters", () => {
  expect(normalizeEmployeeCodePrefix(" emp ")).toBe("EMP");
  expect(isValidEmployeeCodePrefix("EMP")).toBe(true);
  expect(isValidEmployeeCodePrefix("emp")).toBe(true);
  expect(isValidEmployeeCodePrefix("A1B2C3D4E5")).toBe(true);
  expect(isValidEmployeeCodePrefix("")).toBe(false);
  expect(isValidEmployeeCodePrefix("ABCDEFGHIJK")).toBe(false);
  expect(isValidEmployeeCodePrefix("EMP-1")).toBe(false);
  expect(isValidEmployeeCodePrefix("EMP 1")).toBe(false);
});

test("a complete valid profile passes", () => {
  expect(
    validateSettingsProfileForm({
      ...base,
      timezone: "Asia/Jakarta",
      officeLat: "-6.2088",
      officeLng: "106.8456",
      officeRadiusM: "100",
    }),
  ).toEqual({});
});

test("the name is required and the timezone must be a real zone", () => {
  expect(validateSettingsProfileForm({ ...base, name: "  " })).toEqual({
    name: "required",
  });
  expect(
    validateSettingsProfileForm({ ...base, timezone: "Not/AZone" }),
  ).toEqual({ timezone: "invalidTimezone" });
  expect(
    validateSettingsProfileForm({ ...base, employeeCodePrefix: "EMP!" }),
  ).toEqual({ employeeCodePrefix: "invalidPrefix" });
});

test("the office needs both coordinates or neither", () => {
  expect(
    validateSettingsProfileForm({ ...base, officeLat: "-6.2" }),
  ).toEqual({ officeLng: "required" });
  expect(
    validateSettingsProfileForm({ ...base, officeLng: "106.8" }),
  ).toEqual({ officeLat: "required" });
  expect(
    validateSettingsProfileForm({ ...base, officeLat: "", officeLng: "" }),
  ).toEqual({});
});

test("coordinates must be numbers inside their ranges", () => {
  expect(
    validateSettingsProfileForm({
      ...base,
      officeLat: "abc",
      officeLng: "106.8",
    }),
  ).toEqual({ officeLat: "invalid" });
  expect(
    validateSettingsProfileForm({
      ...base,
      officeLat: "-91",
      officeLng: "106.8",
    }),
  ).toEqual({ officeLat: "invalid" });
  expect(
    validateSettingsProfileForm({
      ...base,
      officeLat: "-6.2",
      officeLng: "181",
    }),
  ).toEqual({ officeLng: "invalid" });
});

test("the radius must be a positive number when given", () => {
  expect(
    validateSettingsProfileForm({ ...base, officeRadiusM: "0" }),
  ).toEqual({ officeRadiusM: "invalid" });
  expect(
    validateSettingsProfileForm({ ...base, officeRadiusM: "abc" }),
  ).toEqual({ officeRadiusM: "invalid" });
  expect(
    validateSettingsProfileForm({ ...base, officeRadiusM: "100001" }),
  ).toEqual({ officeRadiusM: "invalid" });
  expect(
    validateSettingsProfileForm({ ...base, officeRadiusM: "250" }),
  ).toEqual({});
});

test("a Maps link skips the hand-typed coordinate checks", () => {
  expect(
    validateSettingsProfileForm({
      ...base,
      mapsLink: "https://maps.app.goo.gl/abc",
    }),
  ).toEqual({});
});
