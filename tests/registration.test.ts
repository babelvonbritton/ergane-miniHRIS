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
    findById: async (id) =>
      records.find((record) => record.id === id) ?? null,
    findByEmail: async (email) =>
      records.find((record) => record.email === email) ?? null,
    listByCompany: async (companyId) =>
      records
        .filter((record) => record.companyId === companyId)
        .map((record) => ({
          id: record.id,
          email: record.email,
          name: null,
          role: record.role,
          active: record.active,
          employee: null,
        })),
    create: async () => {
      throw new Error("fake users cannot create");
    },
    setRole: async () => {
      throw new Error("fake users cannot set role");
    },
    setActive: async () => {
      throw new Error("fake users cannot set active");
    },
  };
}

function fakeInvitations(records: InvitationRecord[]): InvitationLookup {
  return {
    findById: async (id) =>
      records.find((record) => record.id === id) ?? null,
    findValidByEmail: async (email) =>
      records.find(
        (record) => record.email === email && record.expiresAt > new Date(),
      ) ?? null,
    listByCompany: async (companyId) =>
      records.filter((record) => record.companyId === companyId),
    create: async () => {
      throw new Error("fake invitations cannot create");
    },
    updateRole: async () => {
      throw new Error("fake invitations cannot update");
    },
    accept: async () => {},
    revoke: async () => {
      throw new Error("fake invitations cannot revoke");
    },
  };
}

const activeUser: UserRecord = {
  id: "u1",
  email: "ana@example.id",
  name: null,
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
