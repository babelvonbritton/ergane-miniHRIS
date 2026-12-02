// Every role maps to exactly one label key, and OWNER maps to
// "owner": the grant form's picker once showed Employee twice
// because its mapping had no OWNER case.
import { describe, expect, it } from "vitest";
import type { Role } from "../src/generated/client";
import { roleLabelKey } from "../src/lib/roles";

const ROLES: Role[] = [
  "OWNER",
  "C_LEVEL",
  "DIRECTOR",
  "HR",
  "MANAGER",
  "EMPLOYEE",
];

describe("roleLabelKey", () => {
  it("labels every role exactly once", () => {
    const keys = ROLES.map((role) => roleLabelKey(role));
    expect(new Set(keys).size).toBe(ROLES.length);
  });

  it("labels OWNER as owner, not employee", () => {
    expect(roleLabelKey("OWNER")).toBe("owner");
    expect(roleLabelKey("EMPLOYEE")).toBe("employee");
  });
});
