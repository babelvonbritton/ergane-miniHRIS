import { test, expect } from "vitest";
import {
  acceptInvitation,
  grantInvitation,
  type InvitationDeps,
} from "../src/lib/invitations";
import type { InvitationRecord, UserRecord } from "../src/lib/repositories";

function makeDeps(overrides: Partial<InvitationDeps> = {}) {
  const created: UserRecord[] = [];
  const accepted: string[] = [];
  const linked: { id: string; userId: string }[] = [];
  const granted: InvitationRecord[] = [];
  const roleUpdates: { id: string; role: string }[] = [];
  const deps: InvitationDeps = {
    users: {
      findById: async () => null,
      findByEmail: async () => null,
      listByCompany: async () => [],
      create: async (input) => {
        const user: UserRecord = {
          id: "u1",
          email: input.email,
          name: null,
          role: input.role,
          companyId: input.companyId,
          active: true,
        };
        created.push(user);
        return user;
      },
      setRole: async () => {},
      setActive: async () => {},
    },
    invitations: {
      findById: async () => null,
      findValidByEmail: async () => ({
        id: "inv1",
        email: "andi@contoh.id",
        role: "EMPLOYEE",
        companyId: "c1",
        expiresAt: new Date("2030-01-01"),
      }),
      listByCompany: async () => [],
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
  return { deps, created, accepted, linked, granted, roleUpdates };
}

test("an existing user is returned without creating anything", async () => {
  const existing: UserRecord = {
    id: "u0",
    email: "andi@contoh.id",
    name: null,
    role: "EMPLOYEE",
    companyId: "c1",
    active: true,
  };
  const { deps, created, accepted } = makeDeps({
    users: {
      findById: async () => null,
      findByEmail: async () => existing,
      listByCompany: async () => [],
      create: async () => {
        throw new Error("must not create");
      },
      setRole: async () => {
        throw new Error("must not set role");
      },
      setActive: async () => {
        throw new Error("must not set active");
      },
    },
  });
  expect(await acceptInvitation(deps, "andi@contoh.id")).toBe(existing);
  expect(created).toEqual([]);
  expect(accepted).toEqual([]);
});

test("a valid invitation creates the user with its role and company, accepts it, and links the employee", async () => {
  const { deps, created, accepted, linked } = makeDeps();
  const user = await acceptInvitation(deps, "andi@contoh.id", "Andi");
  expect(user?.role).toBe("EMPLOYEE");
  expect(user?.companyId).toBe("c1");
  expect(created).toHaveLength(1);
  expect(accepted).toEqual(["inv1"]);
  expect(linked).toEqual([{ id: "e1", userId: "u1" }]);
});

test("no invitation means no user is created", async () => {
  const { deps, created } = makeDeps({
    invitations: {
      findById: async () => null,
      findValidByEmail: async () => null,
      listByCompany: async () => [],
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
      listByCompany: async () => [],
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
