import { test, expect } from "vitest";
import {
  validateApplyForm,
  validateHireForm,
  validateNotesForm,
  validatePostingForm,
  type ApplyFormValues,
  type HireFormValues,
  type PostingFormValues,
} from "../src/lib/recruitment-validation";

const validPosting: PostingFormValues = {
  title: "Frontend Developer",
  description: "Build internal tools with React and TypeScript.",
  responsibilities: "Build and maintain the internal apps.",
  requirements: "Two years of React experience.",
  salaryMin: "8000000",
  salaryMax: "12000000",
  closesAt: "",
  status: "PUBLISHED",
};

test("a complete posting validates", () => {
  expect(validatePostingForm(validPosting)).toEqual({});
});

test("the closing date is optional and must be a real calendar date", () => {
  expect(validatePostingForm({ ...validPosting, closesAt: "2026-12-31" })).toEqual({});
  expect(validatePostingForm({ ...validPosting, closesAt: "2026-02-30" })).toEqual({
    closesAt: "invalid",
  });
  expect(validatePostingForm({ ...validPosting, closesAt: "31-12-2026" })).toEqual({
    closesAt: "invalid",
  });
});

test("posting content fields are optional and bounded", () => {
  expect(
    validatePostingForm({
      ...validPosting,
      responsibilities: "",
      requirements: "",
      salaryMin: "",
      salaryMax: "",
    }),
  ).toEqual({});
  expect(
    validatePostingForm({
      ...validPosting,
      responsibilities: "x".repeat(2001),
      requirements: "x".repeat(2001),
    }),
  ).toEqual({ responsibilities: "tooLong", requirements: "tooLong" });
});

test("salary fields take whole rupiah and a minimum at most the maximum", () => {
  expect(
    validatePostingForm({ ...validPosting, salaryMin: "8.000.000" }),
  ).toEqual({ salaryMin: "invalid" });
  expect(validatePostingForm({ ...validPosting, salaryMin: "-1" })).toEqual({
    salaryMin: "invalid",
  });
  expect(
    validatePostingForm({
      ...validPosting,
      salaryMin: "12000000",
      salaryMax: "8000000",
    }),
  ).toEqual({ salaryMax: "salaryRange" });
  expect(
    validatePostingForm({
      ...validPosting,
      salaryMin: "8000000",
      salaryMax: "8000000",
    }),
  ).toEqual({});
});

test("posting title and description are required and bounded", () => {
  expect(
    validatePostingForm({
      ...validPosting,
      title: "  ",
      description: "",
    }),
  ).toEqual({ title: "required", description: "required" });
  expect(
    validatePostingForm({
      ...validPosting,
      title: "x".repeat(101),
      description: "x".repeat(2001),
    }),
  ).toEqual({ title: "tooLong", description: "tooLong" });
});

test("posting status must be a known status", () => {
  expect(validatePostingForm({ ...validPosting, status: "OPEN" })).toEqual({
    status: "invalid",
  });
  expect(validatePostingForm({ ...validPosting, status: "" })).toEqual({
    status: "invalid",
  });
});

const validHire: HireFormValues = {
  departmentId: "d1",
  positionId: "p1",
  joinDate: "2026-12-01",
  role: "EMPLOYEE",
};

test("a complete hire form validates", () => {
  expect(validateHireForm(validHire)).toEqual({});
  expect(validateHireForm({ ...validHire, role: "" })).toEqual({});
});

test("hire form requires department, position and a valid join date", () => {
  expect(
    validateHireForm({
      departmentId: "",
      positionId: "",
      joinDate: "",
      role: "EMPLOYEE",
    }),
  ).toEqual({
    departmentId: "required",
    positionId: "required",
    joinDate: "required",
  });
  expect(validateHireForm({ ...validHire, joinDate: "not-a-date" })).toEqual({
    joinDate: "invalid",
  });
  expect(validateHireForm({ ...validHire, role: "SUPERUSER" })).toEqual({
    role: "invalid",
  });
});

test("notes are optional but bounded", () => {
  expect(validateNotesForm({ notes: "" })).toEqual({});
  expect(validateNotesForm({ notes: "Strong portfolio." })).toEqual({});
  expect(validateNotesForm({ notes: "x".repeat(1001) })).toEqual({
    notes: "tooLong",
  });
});

const validApplication: ApplyFormValues = {
  fullName: "Siti Rahma",
  email: "siti@example.com",
  message: "I would love to join the team.",
};

test("a complete application validates", () => {
  expect(validateApplyForm(validApplication)).toEqual({});
  expect(validateApplyForm({ ...validApplication, message: "" })).toEqual({});
});

test("the public apply form rejects a bad email and overlong fields", () => {
  expect(
    validateApplyForm({ fullName: "", email: "", message: "" }),
  ).toEqual({ fullName: "required", email: "required" });
  expect(
    validateApplyForm({ ...validApplication, email: "not-an-email" }),
  ).toEqual({ email: "invalid" });
  expect(
    validateApplyForm({
      ...validApplication,
      fullName: "x".repeat(101),
      message: "x".repeat(1001),
    }),
  ).toEqual({ fullName: "tooLong", message: "tooLong" });
});
