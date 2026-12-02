import { test, expect } from "vitest";
import {
  isOwnerAnywhere,
  selectCurrentMembership,
  type MembershipChoice,
} from "../src/lib/tenant-context";

function membership(
  companyId: string,
  role: MembershipChoice["role"],
  createdAt: string,
): MembershipChoice {
  return {
    companyId,
    companyName: companyId,
    role,
    createdAt: new Date(createdAt),
  };
}

test("the cookie's company wins when it is one of the memberships", () => {
  const memberships = [
    membership("c1", "EMPLOYEE", "2026-01-01T00:00:00Z"),
    membership("c2", "MANAGER", "2026-02-01T00:00:00Z"),
  ];
  expect(selectCurrentMembership(memberships, "c2")?.companyId).toBe("c2");
});

test("a cookie for a company the user does not belong to falls back to the earliest membership", () => {
  const memberships = [
    membership("c2", "MANAGER", "2026-02-01T00:00:00Z"),
    membership("c1", "EMPLOYEE", "2026-01-01T00:00:00Z"),
  ];
  expect(selectCurrentMembership(memberships, "c9")?.companyId).toBe("c1");
});

test("no cookie falls back to the earliest membership", () => {
  const memberships = [
    membership("c2", "MANAGER", "2026-02-01T00:00:00Z"),
    membership("c1", "EMPLOYEE", "2026-01-01T00:00:00Z"),
  ];
  expect(selectCurrentMembership(memberships, undefined)?.companyId).toBe(
    "c1",
  );
});

test("the earliest membership wins the createdAt tie on id", () => {
  const memberships = [
    membership("c2", "MANAGER", "2026-01-01T00:00:00Z"),
    membership("c1", "EMPLOYEE", "2026-01-01T00:00:00Z"),
  ];
  expect(selectCurrentMembership(memberships, undefined)?.companyId).toBe(
    "c1",
  );
});

test("no memberships means no current company", () => {
  expect(selectCurrentMembership([], "c1")).toBeNull();
  expect(selectCurrentMembership([], undefined)).toBeNull();
});

test("only a user holding OWNER anywhere may create or switch companies", () => {
  expect(
    isOwnerAnywhere([membership("c1", "OWNER", "2026-01-01T00:00:00Z")]),
  ).toBe(true);
  expect(
    isOwnerAnywhere([
      membership("c1", "EMPLOYEE", "2026-01-01T00:00:00Z"),
      membership("c2", "OWNER", "2026-02-01T00:00:00Z"),
    ]),
  ).toBe(true);
  expect(
    isOwnerAnywhere([
      membership("c1", "C_LEVEL", "2026-01-01T00:00:00Z"),
      membership("c2", "MANAGER", "2026-02-01T00:00:00Z"),
    ]),
  ).toBe(false);
  expect(isOwnerAnywhere([])).toBe(false);
});
