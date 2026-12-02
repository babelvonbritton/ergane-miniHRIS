import { test, expect } from "vitest";
import {
  createEmployeeRecord,
  type CreateEmployeeDeps,
} from "../src/lib/employee-creation";
import type { EmployeeRecord } from "../src/lib/repositories";

function makeDeps(overrides: {
  createFailsOn?: string[];
}): {
  deps: CreateEmployeeDeps;
  created: EmployeeRecord[];
  createAttempts: string[];
} {
  const created: EmployeeRecord[] = [];
  const createAttempts: string[] = [];
  const failOn = new Set(overrides.createFailsOn ?? []);
  const deps: CreateEmployeeDeps = {
    employees: {
      countByCompany: async () => created.length,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      listWithoutUser: async () => [],
      listHoldersByPosition: async () => [],
      findById: async () => null,
      findByUserId: async () => null,
      findByCode: async () => null,
      findByEmail: async () => null,
      listCodes: async () => [
        "EMP-001",
        "EMP-002",
        "EMP-003",
        "EMP-004",
        "EMP-005",
        ...created.map((e) => e.employeeCode),
      ],
      create: async (_companyId, input) => {
        createAttempts.push(input.employeeCode);
        if (failOn.has(input.employeeCode)) {
          throw Object.assign(new Error("unique constraint"), {
            code: "P2002",
          });
        }
        const employee: EmployeeRecord = {
          id: `e-${created.length + 1}`,
          employeeCode: input.employeeCode,
          fullName: input.fullName,
          email: input.email,
          status: "ACTIVE",
          joinDate: input.joinDate,
          userId: null,
          department: { id: "d1", name: "Operasional" },
          position: { id: "p1", name: "Staff" },
        };
        created.push(employee);
        return employee;
      },
      update: async () => {
        throw new Error("must not update");
      },
      linkUser: async () => {},
      setStatus: async () => {
        throw new Error("must not set status");
      },
    },
    departments: {
      countByCompany: async () => 1,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      findById: async (id) =>
        id === "d1" ? { id: "d1", name: "Operasional" } : null,
      findByName: async () => null,
      create: async () => {
        throw new Error("must not create");
      },
      update: async () => {
        throw new Error("must not update");
      },
      delete: async () => {},
    },
    positions: {
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      findById: async (id) =>
        id === "p1"
          ? { id: "p1", name: "Staff", departmentId: "d1" }
          : null,
      findByName: async () => null,
      create: async () => {
        throw new Error("must not create");
      },
      update: async () => {
        throw new Error("must not update");
      },
      delete: async () => {},
    },
    companies: {
      listIds: async () => ["c1"],
      findById: async () => ({
        id: "c1",
        name: "PT Contoh Sejahtera",
        employeeCodePrefix: "EMP",
        officeLat: null,
        officeLng: null,
        officeRadiusM: 100,
      }),
      create: async (input) => ({
        id: input.id,
        name: input.name,
        employeeCodePrefix: input.employeeCodePrefix,
        officeLat: null,
        officeLng: null,
        officeRadiusM: null,
      }),
      findProfile: async () => null,
      updateProfile: async () => {
        throw new Error("must not update profile");
      },
      findTimezone: async () => null,
      findOffice: async () => null,
      findPayrollSettings: async () => {
        throw new Error("must not read payroll settings");
      },
      updatePayrollSettings: async () => {
        throw new Error("must not update payroll settings");
      },
    },
    users: {
      findById: async () => null,
      findByEmail: async () => null,
      findByEmailInCompany: async () => null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async () => {
        throw new Error("must not create user");
      },
      setActive: async () => {
        throw new Error("must not set active");
      },
    },
    memberships: {
      listByUser: async () => [],
      findByUserAndCompany: async () => null,
      listByCompany: async () => [],
      create: async (input) => ({
        id: "m1",
        userId: input.userId,
        companyId: input.companyId,
        role: input.role,
        createdAt: new Date(),
      }),
      setRole: async () => {},
    },
    invitations: {
      findById: async () => null,
      findValidByEmail: async () => null,
      findValidByEmailAndCompany: async () => null,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      create: async () => {
        throw new Error("must not create invitation");
      },
      updateRole: async () => {},
      accept: async () => {},
      revoke: async () => {},
    },
    audit: {
      write: async () => {},
      purgeBeyondLimit: async () => 0,
    },
  };
  return { deps, created, createAttempts };
}

const input = {
  fullName: "Andi Pratama",
  email: "andi@contoh.id",
  departmentId: "d1",
  positionId: "p1",
  joinDate: new Date("2026-12-15"),
  role: null,
};

const context = {
  companyId: "c1",
  actorId: "u-hr",
  assignerRole: "HR" as const,
};

test("two creates racing on the same code: the loser retries with the next number", async () => {
  const { deps, created, createAttempts } = makeDeps({
    createFailsOn: ["EMP-006"],
  });
  const result = await createEmployeeRecord(deps, context, input);
  expect(result.ok).toBe(true);
  expect(createAttempts).toEqual(["EMP-006", "EMP-007"]);
  expect(created).toHaveLength(1);
  expect(created[0].employeeCode).toBe("EMP-007");
});

test("three consecutive collisions give up instead of retrying forever", async () => {
  const { deps, created, createAttempts } = makeDeps({
    createFailsOn: ["EMP-006", "EMP-007", "EMP-008"],
  });
  const result = await createEmployeeRecord(deps, context, input);
  expect(result).toEqual({ ok: false, error: "unknown" });
  expect(createAttempts).toEqual(["EMP-006", "EMP-007", "EMP-008"]);
  expect(created).toHaveLength(0);
});

test("a non-unique error is not retried", async () => {
  const { deps } = makeDeps({});
  deps.employees.create = async () => {
    throw new Error("database is down");
  };
  await expect(createEmployeeRecord(deps, context, input)).rejects.toThrow(
    "database is down",
  );
});
