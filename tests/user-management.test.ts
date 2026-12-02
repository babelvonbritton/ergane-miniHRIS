import { test, expect } from "vitest";
import {
  changeUserRole,
  grantAccessToEmployee,
  revokeInvitation,
  setUserActive,
  type UserManagementDeps,
} from "../src/lib/user-management";
import type {
  EmployeeRecord,
  InvitationRecord,
  MembershipRecord,
  UserRecord,
} from "../src/lib/repositories";

const ACTOR: UserRecord = {
  id: "u-actor",
  email: "hr@contoh.id",
  name: null,
  active: true,
};

function employee(overrides: Partial<EmployeeRecord> = {}): EmployeeRecord {
  return {
    id: "e1",
    employeeCode: "EMP-001",
    fullName: "Andi Pratama",
    email: "andi@contoh.id",
    status: "ACTIVE",
    joinDate: new Date("2024-01-01"),
    userId: null,
    department: { id: "d1", name: "Engineering" },
    position: { id: "p1", name: "Developer" },
    ...overrides,
  };
}

function makeDeps(overrides: Partial<UserManagementDeps> = {}) {
  const employees = [employee()];
  const users: UserRecord[] = [ACTOR];
  const memberships: MembershipRecord[] = [
    {
      id: "m-actor",
      userId: "u-actor",
      companyId: "c1",
      role: "HR",
      createdAt: new Date(),
    },
  ];
  const invitations: InvitationRecord[] = [];
  const audits: { action: string; entityId: string }[] = [];
  const deps: UserManagementDeps = {
    employees: {
      findById: async (id, companyId) =>
        companyId === "c1"
          ? (employees.find((record) => record.id === id) ?? null)
          : null,
    },
    users: {
      findById: async (id) =>
        users.find((record) => record.id === id) ?? null,
      findByEmail: async (email) =>
        users.find((record) => record.email === email) ?? null,
      findByEmailInCompany: async (email, companyId) => {
        const user = users.find((record) => record.email === email);
        if (!user) return null;
        const membership = memberships.find(
          (record) =>
            record.userId === user.id && record.companyId === companyId,
        );
        if (!membership) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: membership.role,
          active: user.active,
        };
      },
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async () => {
        throw new Error("must not create");
      },
      setActive: async (id, active) => {
        const found = users.find((record) => record.id === id);
        if (found) found.active = active;
      },
    },
    memberships: {
      listByUser: async (userId) =>
        memberships
          .filter((record) => record.userId === userId)
          .map((record) => ({
            companyId: record.companyId,
            companyName: record.companyId,
            role: record.role,
            createdAt: record.createdAt,
          })),
      findByUserAndCompany: async (userId, companyId) =>
        memberships.find(
          (record) =>
            record.userId === userId && record.companyId === companyId,
        ) ?? null,
      listByCompany: async (companyId) =>
        memberships.filter((record) => record.companyId === companyId),
      create: async (input) => {
        const membership: MembershipRecord = {
          id: `m-${memberships.length + 1}`,
          userId: input.userId,
          companyId: input.companyId,
          role: input.role,
          createdAt: new Date(),
        };
        memberships.push(membership);
        return membership;
      },
      setRole: async (userId, companyId, role) => {
        const found = memberships.find(
          (record) =>
            record.userId === userId && record.companyId === companyId,
        );
        if (found) found.role = role;
      },
    },
    invitations: {
      findById: async (id) =>
        invitations.find((record) => record.id === id) ?? null,
      findValidByEmail: async (email) =>
        invitations.find(
          (record) =>
            record.email === email && record.expiresAt > new Date(),
        ) ?? null,
      findValidByEmailAndCompany: async (email, companyId) =>
        invitations.find(
          (record) =>
            record.email === email &&
            record.companyId === companyId &&
            record.expiresAt > new Date(),
        ) ?? null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async (input) => {
        const invitation: InvitationRecord = {
          id: `inv-${invitations.length + 1}`,
          email: input.email,
          role: input.role,
          companyId: input.companyId,
          expiresAt: input.expiresAt,
        };
        invitations.push(invitation);
        return invitation;
      },
      updateRole: async (id, role, expiresAt) => {
        const found = invitations.find((record) => record.id === id);
        if (found) {
          found.role = role;
          found.expiresAt = expiresAt;
        }
      },
      accept: async () => {},
      revoke: async (id) => {
        const index = invitations.findIndex((record) => record.id === id);
        if (index >= 0) invitations.splice(index, 1);
      },
    },
    audit: {
      write: async (entry) => {
        audits.push({ action: entry.action, entityId: entry.entityId });
      },
      purgeBeyondLimit: async () => 0,
    },
    ...overrides,
  };
  return { deps, employees, users, memberships, invitations, audits };
}

const context = { companyId: "c1", actorId: "u-actor", assignerRole: "HR" as const };

test("granting access to an employee with no account creates an invitation", async () => {
  const { deps, invitations, audits } = makeDeps();
  const result = await grantAccessToEmployee(deps, context, {
    employeeId: "e1",
    role: "EMPLOYEE",
  });
  expect(result).toEqual({ ok: true, mode: "invitation" });
  expect(invitations).toHaveLength(1);
  expect(invitations[0].email).toBe("andi@contoh.id");
  expect(invitations[0].role).toBe("EMPLOYEE");
  expect(audits).toEqual([
    { action: "user.grantAccess", entityId: "e1" },
  ]);
});

test("granting access refreshes an existing invitation instead of duplicating it", async () => {
  const { deps, invitations } = makeDeps();
  invitations.push({
    id: "inv-1",
    email: "andi@contoh.id",
    role: "EMPLOYEE",
    companyId: "c1",
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const result = await grantAccessToEmployee(deps, context, {
    employeeId: "e1",
    role: "MANAGER",
  });
  expect(result).toEqual({ ok: true, mode: "invitation" });
  expect(invitations).toHaveLength(1);
  expect(invitations[0].role).toBe("MANAGER");
  expect(invitations[0].expiresAt.getTime()).toBeGreaterThan(
    Date.now() + 29 * 24 * 60 * 60 * 1000,
  );
});

test("granting access to an employee who already belongs to this company changes their role", async () => {
  const { deps, users, memberships } = makeDeps();
  users.push({
    id: "u-andi",
    email: "andi@contoh.id",
    name: null,
    active: true,
  });
  memberships.push({
    id: "m-andi",
    userId: "u-andi",
    companyId: "c1",
    role: "EMPLOYEE",
    createdAt: new Date(),
  });
  const result = await grantAccessToEmployee(deps, context, {
    employeeId: "e1",
    role: "MANAGER",
  });
  expect(result).toEqual({ ok: true, mode: "role" });
  expect(
    memberships.find((m) => m.userId === "u-andi")?.role,
  ).toBe("MANAGER");
});

test("granting access to an employee whose account belongs to another company creates an invitation here", async () => {
  const { deps, invitations } = makeDeps();
  // The account exists, but only in company c2.
  deps.users = {
    ...deps.users,
    findByEmail: async (email) =>
      email === "andi@contoh.id"
        ? { id: "u-andi", email, name: null, active: true }
        : null,
  };
  const result = await grantAccessToEmployee(deps, context, {
    employeeId: "e1",
    role: "EMPLOYEE",
  });
  expect(result).toEqual({ ok: true, mode: "invitation" });
  expect(invitations).toHaveLength(1);
  expect(invitations[0].companyId).toBe("c1");
});

test("granting a role above what the assigner may assign is refused", async () => {
  const { deps, invitations } = makeDeps();
  const result = await grantAccessToEmployee(deps, context, {
    employeeId: "e1",
    role: "C_LEVEL",
  });
  expect(result).toEqual({ ok: false, error: "roleNotAllowed" });
  expect(invitations).toEqual([]);
});

test("granting access to an unknown employee is refused", async () => {
  const { deps } = makeDeps();
  expect(
    await grantAccessToEmployee(deps, context, {
      employeeId: "nope",
      role: "EMPLOYEE",
    }),
  ).toEqual({ ok: false, error: "notFound" });
});

test("changing a role follows the both-ends rule", async () => {
  const { deps, users, memberships, audits } = makeDeps();
  users.push({
    id: "u-andi",
    email: "andi@contoh.id",
    name: null,
    active: true,
  });
  memberships.push({
    id: "m-andi",
    userId: "u-andi",
    companyId: "c1",
    role: "EMPLOYEE",
    createdAt: new Date(),
  });
  expect(
    await changeUserRole(deps, context, {
      userId: "u-andi",
      role: "MANAGER",
    }),
  ).toEqual({ ok: true });
  expect(
    memberships.find((m) => m.userId === "u-andi")?.role,
  ).toBe("MANAGER");
  expect(audits).toEqual([
    { action: "user.changeRole", entityId: "u-andi" },
  ]);
  // HR may not move a Director: the current role is not assignable.
  users.push({
    id: "u-dir",
    email: "dir@contoh.id",
    name: null,
    active: true,
  });
  memberships.push({
    id: "m-dir",
    userId: "u-dir",
    companyId: "c1",
    role: "DIRECTOR",
    createdAt: new Date(),
  });
  expect(
    await changeUserRole(deps, context, {
      userId: "u-dir",
      role: "MANAGER",
    }),
  ).toEqual({ ok: false, error: "roleNotAllowed" });
  // HR may not grant a role above their own either.
  expect(
    await changeUserRole(deps, context, {
      userId: "u-andi",
      role: "HR",
    }),
  ).toEqual({ ok: false, error: "roleNotAllowed" });
});

test("changing a role in another company is not found", async () => {
  const { deps, users, memberships } = makeDeps();
  users.push({
    id: "u-andi",
    email: "andi@contoh.id",
    name: null,
    active: true,
  });
  memberships.push({
    id: "m-andi",
    userId: "u-andi",
    companyId: "c2",
    role: "EMPLOYEE",
    createdAt: new Date(),
  });
  expect(
    await changeUserRole(deps, context, {
      userId: "u-andi",
      role: "MANAGER",
    }),
  ).toEqual({ ok: false, error: "notFound" });
});

test("nobody changes their own role", async () => {
  const { deps } = makeDeps();
  expect(
    await changeUserRole(deps, context, {
      userId: "u-actor",
      role: "MANAGER",
    }),
  ).toEqual({ ok: false, error: "selfNotAllowed" });
});

test("deactivate and reactivate flip the active flag", async () => {
  const { deps, users, memberships, audits } = makeDeps();
  users.push({
    id: "u-andi",
    email: "andi@contoh.id",
    name: null,
    active: true,
  });
  memberships.push({
    id: "m-andi",
    userId: "u-andi",
    companyId: "c1",
    role: "EMPLOYEE",
    createdAt: new Date(),
  });
  expect(
    await setUserActive(deps, context, { userId: "u-andi", active: false }),
  ).toEqual({ ok: true });
  expect(users.find((u) => u.id === "u-andi")?.active).toBe(false);
  expect(
    await setUserActive(deps, context, { userId: "u-andi", active: true }),
  ).toEqual({ ok: true });
  expect(users.find((u) => u.id === "u-andi")?.active).toBe(true);
  expect(audits).toHaveLength(2);
});

test("nobody deactivates themselves", async () => {
  const { deps } = makeDeps();
  expect(
    await setUserActive(deps, context, { userId: "u-actor", active: false }),
  ).toEqual({ ok: false, error: "selfNotAllowed" });
});

test("revoking a pending invitation deletes it", async () => {
  const { deps, invitations, audits } = makeDeps();
  invitations.push({
    id: "inv-1",
    email: "andi@contoh.id",
    role: "EMPLOYEE",
    companyId: "c1",
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  expect(
    await revokeInvitation(deps, context, { invitationId: "inv-1" }),
  ).toEqual({ ok: true });
  expect(invitations).toEqual([]);
  expect(audits).toEqual([
    { action: "invitation.revoke", entityId: "inv-1" },
  ]);
  expect(
    await revokeInvitation(deps, context, { invitationId: "inv-1" }),
  ).toEqual({ ok: false, error: "notFound" });
});
