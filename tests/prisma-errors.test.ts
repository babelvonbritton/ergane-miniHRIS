import { test, expect } from "vitest";
import { isUniqueConstraintError } from "../src/lib/prisma-errors";

test("only the Prisma unique-constraint code counts", () => {
  expect(
    isUniqueConstraintError(Object.assign(new Error("unique"), { code: "P2002" })),
  ).toBe(true);
  expect(
    isUniqueConstraintError(Object.assign(new Error("not found"), { code: "P2025" })),
  ).toBe(false);
  expect(isUniqueConstraintError(new Error("plain"))).toBe(false);
  expect(isUniqueConstraintError(null)).toBe(false);
  expect(isUniqueConstraintError({ code: "P2002" })).toBe(false);
});
