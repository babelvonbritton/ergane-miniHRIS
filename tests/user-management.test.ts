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
  UserRecord,
} from "../src/lib/repositories";

const ACTOR: UserRecord = {
  id: "u-actor",
  email: "hr@contoh.id",
  name: null,
  role: "HR",
  companyId: "c1",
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
      listByCompany: async () => [],
      create: async () => {
        throw new Error("must not create");
      },
      setRole: async (id, role) => {
        const found = users.find((record) => record.id === id);
        if (found) found.role = role;
      },
      setActive: async (id, active) => {
        const found = users.find((record) => record.id === id);
        if (found) found.active = active;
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
      listByCompany: async () => [],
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
  return { deps, employees, users, invitations, audits };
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

test("granting access to an employee who already has an account changes their role", async () => {
  const { deps, users } = makeDeps();
  users.push({
    id: "u-andi",
    email: "andi@contoh.id",
    name: null,
    role: "EMPLOYEE",
    companyId: "c1",
    active: true,
  });
  const result = await grantAccessToEmployee(deps, context, {
    employeeId: "e1",
    role: "MANAGER",
  });
  expect(result).toEqual({ ok: true, mode: "role" });
  expect(users.find((u) => u.id === "u-andi")?.role).toBe("MANAGER");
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
  const { deps, users, audits } = makeDeps();
  users.push({
    id: "u-andi",
    email: "andi@contoh.id",
    name: null,
    role: "EMPLOYEE",
    companyId: "c1",
    active: true,
  });
  expect(
    await changeUserRole(deps, context, {
      userId: "u-andi",
      role: "MANAGER",
    }),
  ).toEqual({ ok: true });
  expect(users.find((u) => u.id === "u-andi")?.role).toBe("MANAGER");
  expect(audits).toEqual([
    { action: "user.changeRole", entityId: "u-andi" },
  ]);
  // HR may not move a Director: the current role is not assignable.
  users.push({
    id: "u-dir",
    email: "dir@contoh.id",
    name: null,
    role: "DIRECTOR",
    companyId: "c1",
    active: true,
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
  const { deps, users, audits } = makeDeps();
  users.push({
    id: "u-andi",
    email: "andi@contoh.id",
    name: null,
    role: "EMPLOYEE",
    companyId: "c1",
    active: true,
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
