import { test, expect } from "vitest";
import { checkRegistration } from "../src/lib/registration";
import type {
  InvitationLookup,
  InvitationRecord,
  UserLookup,
  UserRecord,
} from "../src/lib/repositories";

function fakeUsers(records: UserRecord[]): UserLookup {
  return {
    findById: async (id) => {
      const found = records.find((record) => record.id === id);
      return found
        ? { id: found.id, name: null, email: found.email }
        : null;
    },
    findByEmail: async (email) =>
      records.find((record) => record.email === email) ?? null,
    create: async () => {
      throw new Error("fake users cannot create");
    },
    setRole: async () => {
      throw new Error("fake users cannot set role");
    },
  };
}

function fakeInvitations(records: InvitationRecord[]): InvitationLookup {
  return {
    findValidByEmail: async (email) =>
      records.find(
        (record) => record.email === email && record.expiresAt > new Date(),
      ) ?? null,
    create: async () => {
      throw new Error("fake invitations cannot create");
    },
    updateRole: async () => {
      throw new Error("fake invitations cannot update");
    },
    accept: async () => {},
  };
}

const activeUser: UserRecord = {
  id: "u1",
  email: "ana@example.id",
  role: "HR",
  companyId: "c1",
  active: true,
};

const inactiveUser: UserRecord = { ...activeUser, active: false };

test("active registered user is allowed", async () => {
  const allowed = await checkRegistration(
    { users: fakeUsers([activeUser]), invitations: fakeInvitations([]) },
    "ana@example.id",
  );
  expect(allowed).toBe(true);
});

test("inactive user with a valid invitation is allowed", async () => {
  const allowed = await checkRegistration(
    {
      users: fakeUsers([inactiveUser]),
      invitations: fakeInvitations([
        {
          id: "i1",
          email: "ana@example.id",
          role: "EMPLOYEE",
          companyId: "c1",
          expiresAt: new Date(Date.now() + 3600000),
        },
      ]),
    },
    "ana@example.id",
  );
  expect(allowed).toBe(true);
});

test("unknown email is denied", async () => {
  const allowed = await checkRegistration(
    { users: fakeUsers([]), invitations: fakeInvitations([]) },
    "stranger@example.id",
  );
  expect(allowed).toBe(false);
});

test("expired invitation is denied", async () => {
  const allowed = await checkRegistration(
    {
      users: fakeUsers([]),
      invitations: fakeInvitations([
        {
          id: "i2",
          email: "late@example.id",
          role: "EMPLOYEE",
          companyId: "c1",
          expiresAt: new Date(Date.now() - 1000),
        },
      ]),
    },
    "late@example.id",
  );
  expect(allowed).toBe(false);
});
