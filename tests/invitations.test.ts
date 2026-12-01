import { test, expect } from "vitest";
import { acceptInvitation, type InvitationDeps } from "../src/lib/invitations";
import type { UserRecord } from "../src/lib/repositories";

function makeDeps(overrides: Partial<InvitationDeps> = {}) {
  const created: UserRecord[] = [];
  const accepted: string[] = [];
  const linked: { id: string; userId: string }[] = [];
  const deps: InvitationDeps = {
    users: {
      findById: async () => null,
      findByEmail: async () => null,
      create: async (input) => {
        const user: UserRecord = {
          id: "u1",
          email: input.email,
          role: input.role,
          companyId: input.companyId,
          active: true,
        };
        created.push(user);
        return user;
      },
    },
    invitations: {
      findValidByEmail: async () => ({
        id: "inv1",
        email: "andi@contoh.id",
        role: "EMPLOYEE",
        companyId: "c1",
        expiresAt: new Date("2030-01-01"),
      }),
      accept: async (id) => {
        accepted.push(id);
      },
    },
    employees: {
      findByEmail: async () => ({ id: "e1" }),
      linkUser: async (id, _companyId, userId) => {
        linked.push({ id, userId });
      },
    },
    ...overrides,
  };
  return { deps, created, accepted, linked };
}

test("an existing user is returned without creating anything", async () => {
  const existing: UserRecord = {
    id: "u0",
    email: "andi@contoh.id",
    role: "EMPLOYEE",
    companyId: "c1",
    active: true,
  };
  const { deps, created, accepted } = makeDeps({
    users: {
      findById: async () => null,
      findByEmail: async () => existing,
      create: async () => {
        throw new Error("must not create");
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
      findValidByEmail: async () => null,
      accept: async () => {},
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
