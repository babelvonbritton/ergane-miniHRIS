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
    findByEmailInCompany: async () => null,
    listByCompany: async () => ({ items: [], total: 0, page: 1 }),
    create: async () => {
      throw new Error("fake users cannot create");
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
    findValidByEmailAndCompany: async (email, companyId) =>
      records.find(
        (record) =>
          record.email === email &&
          record.companyId === companyId &&
          record.expiresAt > new Date(),
      ) ?? null,
    listByCompany: async (companyId) => {
      const items = records.filter(
        (record) => record.companyId === companyId,
      );
      return { items, total: items.length, page: 1 };
    },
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
