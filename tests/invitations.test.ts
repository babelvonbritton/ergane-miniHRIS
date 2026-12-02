import { test, expect } from "vitest";
import {
  acceptInvitation,
  grantInvitation,
  type InvitationDeps,
} from "../src/lib/invitations";
import type {
  InvitationRecord,
  MembershipRecord,
  UserRecord,
} from "../src/lib/repositories";

function makeDeps(overrides: Partial<InvitationDeps> = {}) {
  const created: UserRecord[] = [];
  const createdMemberships: MembershipRecord[] = [];
  const accepted: string[] = [];
  const linked: { id: string; userId: string }[] = [];
  const granted: InvitationRecord[] = [];
  const roleUpdates: { id: string; role: string }[] = [];
  const invitation: InvitationRecord = {
    id: "inv1",
    email: "andi@contoh.id",
    role: "EMPLOYEE",
    companyId: "c1",
    expiresAt: new Date("2030-01-01"),
  };
  const deps: InvitationDeps = {
    users: {
      findById: async () => null,
      findByEmail: async () => null,
      findByEmailInCompany: async () => null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async (input) => {
        const user: UserRecord = {
          id: "u1",
          email: input.email,
          name: input.name,
          active: true,
        };
        created.push(user);
        return user;
      },
      setActive: async () => {},
    },
    memberships: {
      listByUser: async () => [],
      findByUserAndCompany: async () => null,
      listByCompany: async () => [],
      create: async (input) => {
        const membership: MembershipRecord = {
          id: "m1",
          userId: input.userId,
          companyId: input.companyId,
          role: input.role,
          createdAt: new Date(),
        };
        createdMemberships.push(membership);
        return membership;
      },
      setRole: async () => {},
    },
    invitations: {
      findById: async () => null,
      findValidByEmail: async () => invitation,
      findValidByEmailAndCompany: async (_email, companyId) =>
        companyId === "c1" ? invitation : null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async (input) => {
        const createdInvitation: InvitationRecord = {
          id: "inv-new",
          email: input.email,
          role: input.role,
          companyId: input.companyId,
          expiresAt: input.expiresAt,
        };
        granted.push(createdInvitation);
        return createdInvitation;
      },
      updateRole: async (id, role) => {
        roleUpdates.push({ id, role });
      },
      accept: async (id) => {
        accepted.push(id);
      },
      revoke: async () => {},
    },
    employees: {
      findByEmail: async () => ({ id: "e1" }),
      linkUser: async (id, _companyId, userId) => {
        linked.push({ id, userId });
      },
    },
    ...overrides,
  };
  return {
    deps,
    created,
    createdMemberships,
    accepted,
    linked,
    granted,
    roleUpdates,
  };
}

test("an existing user is returned without creating anything", async () => {
  const existing: UserRecord = {
    id: "u0",
    email: "andi@contoh.id",
    name: null,
    active: true,
  };
  const { deps, created, accepted, createdMemberships } = makeDeps({
    users: {
      findById: async () => null,
      findByEmail: async () => existing,
      findByEmailInCompany: async () => null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async () => {
        throw new Error("must not create");
      },
      setActive: async () => {
        throw new Error("must not set active");
      },
    },
  });
  expect(await acceptInvitation(deps, "andi@contoh.id")).toBe(existing);
  expect(created).toEqual([]);
  expect(createdMemberships).toEqual([]);
  expect(accepted).toEqual([]);
});

test("a valid invitation creates the user and its membership, accepts it, and links the employee", async () => {
  const { deps, created, createdMemberships, accepted, linked } = makeDeps();
  const user = await acceptInvitation(deps, "andi@contoh.id", "Andi");
  expect(user?.id).toBe("u1");
  expect(created).toHaveLength(1);
  expect(createdMemberships).toEqual([
    {
      id: "m1",
      userId: "u1",
      companyId: "c1",
      role: "EMPLOYEE",
      createdAt: expect.any(Date),
    },
  ]);
  expect(accepted).toEqual(["inv1"]);
  expect(linked).toEqual([{ id: "e1", userId: "u1" }]);
});

test("no invitation means no user is created", async () => {
  const { deps, created } = makeDeps({
    invitations: {
      findById: async () => null,
      findValidByEmail: async () => null,
      findValidByEmailAndCompany: async () => null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async () => {
        throw new Error("must not create");
      },
      updateRole: async () => {
        throw new Error("must not update");
      },
      accept: async () => {},
      revoke: async () => {},
    },
  });
  expect(await acceptInvitation(deps, "andi@contoh.id")).toBeNull();
  expect(created).toEqual([]);
});

test("an invitation without a matching employee still creates the user", async () => {
  const { deps, created, linked } = makeDeps({
    employees: {
      findByEmail: async () => null,
      linkUser: async () => {
        throw new Error("must not link");
      },
    },
  });
  const user = await acceptInvitation(deps, "andi@contoh.id");
  expect(user?.id).toBe("u1");
  expect(created).toHaveLength(1);
  expect(linked).toEqual([]);
});

test("granting a role with no invitation creates one that lasts 30 days", async () => {
  const { deps, granted, roleUpdates } = makeDeps({
    invitations: {
      findById: async () => null,
      findValidByEmail: async () => null,
      findValidByEmailAndCompany: async () => null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async (input) => {
        const invitation: InvitationRecord = {
          id: "inv-new",
          email: input.email,
          role: input.role,
          companyId: input.companyId,
          expiresAt: input.expiresAt,
        };
        granted.push(invitation);
        return invitation;
      },
      updateRole: async (id, role) => {
        roleUpdates.push({ id, role });
      },
      accept: async () => {},
      revoke: async () => {},
    },
  });
  const before = Date.now();
  await grantInvitation(deps, {
    email: "andi@contoh.id",
    companyId: "c1",
    role: "MANAGER",
  });
  expect(granted).toHaveLength(1);
  expect(granted[0].role).toBe("MANAGER");
  expect(granted[0].expiresAt.getTime() - before).toBeGreaterThan(
    29 * 24 * 60 * 60 * 1000,
  );
  expect(roleUpdates).toEqual([]);
});

test("granting a role refreshes the same-company invitation instead of a second row", async () => {
  const { deps, granted, roleUpdates } = makeDeps();
  await grantInvitation(deps, {
    email: "andi@contoh.id",
    companyId: "c1",
    role: "MANAGER",
  });
  expect(granted).toEqual([]);
  expect(roleUpdates).toEqual([{ id: "inv1", role: "MANAGER" }]);
});

test("granting a role leaves another company's invitation alone", async () => {
  const { deps, granted, roleUpdates } = makeDeps();
  await grantInvitation(deps, {
    email: "andi@contoh.id",
    companyId: "c2",
    role: "MANAGER",
  });
  expect(granted).toHaveLength(1);
  expect(granted[0].companyId).toBe("c2");
  expect(roleUpdates).toEqual([]);
});
