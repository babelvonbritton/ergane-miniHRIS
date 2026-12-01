import { test, expect } from "vitest";
import { maskEmail } from "../src/lib/mask-email";

test("the header email shows the first two characters and the domain", () => {
  expect(maskEmail("alzamakbar2510@gmail.com")).toBe("al•••@gmail.com");
  expect(maskEmail("ab@contoh.id")).toBe("ab•••@contoh.id");
  expect(maskEmail("a@contoh.id")).toBe("a•••@contoh.id");
  expect(maskEmail("not-an-email")).toBe("no•••");
});
