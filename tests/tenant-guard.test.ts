import { test, expect } from "vitest";
import { guardQuery } from "../src/lib/tenant-guard";

test("a company-scoped read without a companyId is refused", () => {
  expect(guardQuery("Employee", "findMany", { where: {} }).allowed).toBe(
    false,
  );
  expect(
    guardQuery("Employee", "findMany", { where: { status: "ACTIVE" } })
      .allowed,
  ).toBe(false);
});

test("a company-scoped read with a companyId is allowed", () => {
  expect(
    guardQuery("Employee", "findMany", { where: { companyId: "c1" } })
      .allowed,
  ).toBe(true);
  // Nested unique keys and relation filters count too.
  expect(
    guardQuery("PayrollRun", "findUnique", {
      where: { companyId_period: { companyId: "c1", period: "2026-12" } },
    }).allowed,
  ).toBe(true);
  expect(
    guardQuery("User", "findMany", {
      where: { memberships: { some: { companyId: "c1" } } },
    }).allowed,
  ).toBe(true);
});

test("a create without data.companyId is refused", () => {
  expect(
    guardQuery("Employee", "create", { data: { fullName: "Andi" } }).allowed,
  ).toBe(false);
  expect(
    guardQuery("Employee", "create", {
      data: { companyId: "c1", fullName: "Andi" },
    }).allowed,
  ).toBe(true);
});

test("a createMany needs every row to carry a companyId", () => {
  expect(
    guardQuery("PositionPermission", "createMany", {
      data: [
        {
          companyId: "c1",
          permission: "leave.requests.view",
          granted: true,
        },
        { permission: "leave.requests.view", granted: true },
      ],
    }).allowed,
  ).toBe(false);
  expect(
    guardQuery("PositionPermission", "createMany", {
      data: [
        {
          companyId: "c1",
          permission: "leave.requests.view",
          granted: true,
        },
      ],
    }).allowed,
  ).toBe(true);
});

test("Company reads need where.id, and Company creates are allowed", () => {
  expect(guardQuery("Company", "findMany", { where: {} }).allowed).toBe(
    false,
  );
  expect(
    guardQuery("Company", "findUnique", { where: { id: "c1" } }).allowed,
  ).toBe(true);
  expect(
    guardQuery("Company", "create", { data: { name: "PT Baru" } }).allowed,
  ).toBe(true);
});

test("membership reads need userId or companyId", () => {
  expect(
    guardQuery("CompanyMembership", "findMany", { where: { userId: "u1" } })
      .allowed,
  ).toBe(true);
  expect(
    guardQuery("CompanyMembership", "findMany", {
      where: { companyId: "c1" },
    }).allowed,
  ).toBe(true);
  expect(
    guardQuery("CompanyMembership", "findMany", { where: {} }).allowed,
  ).toBe(false);
});

test("User creates are refused on the app connection, reads need where.id", () => {
  expect(guardQuery("User", "create", { data: { email: "a@b.id" } }).allowed)
    .toBe(false);
  expect(
    guardQuery("User", "findUnique", { where: { id: "u1" } }).allowed,
  ).toBe(true);
  expect(
    guardQuery("User", "findUnique", { where: { email: "a@b.id" } }).allowed,
  ).toBe(false);
});

test("published postings are public, other postings are not", () => {
  expect(
    guardQuery("JobPosting", "findMany", {
      where: { status: "PUBLISHED" },
    }).allowed,
  ).toBe(true);
  expect(
    guardQuery("JobPosting", "findMany", { where: { status: "DRAFT" } })
      .allowed,
  ).toBe(false);
  expect(
    guardQuery("JobPosting", "findMany", { where: { companyId: "c1" } })
      .allowed,
  ).toBe(true);
});

test("updates and deletes by id are allowed; the database enforces the company", () => {
  expect(
    guardQuery("Employee", "update", { where: { id: "e1" } }).allowed,
  ).toBe(true);
  expect(
    guardQuery("Employee", "deleteMany", { where: {} }).allowed,
  ).toBe(false);
  expect(
    guardQuery("Employee", "deleteMany", { where: { companyId: "c1" } })
      .allowed,
  ).toBe(true);
});
