import { test, expect } from "vitest";
import { hireApplicant, HIRED_STAGE_NAME, type HireDeps } from "../src/lib/recruitment";
import type {
  ApplicantDetails,
  ApplicationStageRecord,
  AuditEntry,
  EmployeeRecord,
  InvitationRecord,
} from "../src/lib/repositories";

function makeDeps(overrides: Partial<HireDeps> = {}) {
  const codes = ["EMP-001", "EMP-002", "EMP-003", "EMP-004", "EMP-005"];
  const createdEmployees: EmployeeRecord[] = [];
  const granted: InvitationRecord[] = [];
  const auditEntries: AuditEntry[] = [];
  const stages: ApplicationStageRecord[] = [
    { id: "s1", name: "Applied", order: 1 },
    { id: "s2", name: "Screening", order: 2 },
    { id: "s3", name: "Interview", order: 3 },
  ];
  let applicant: ApplicantDetails = {
    id: "a1",
    fullName: "Fajar Nugroho",
    email: "fajar.nugroho@example.id",
    stageId: "s1",
    stageName: "Applied",
    notes: null,
    cvKey: null,
    cvSize: null,
    createdAt: new Date("2026-12-01"),
    jobPostingId: "p1",
    jobPostingTitle: "Staff Administrasi",
  };
  const deps: HireDeps = {
    employees: {
      countByCompany: async () => createdEmployees.length,
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      listWithoutUser: async () => [],
      listHoldersByPosition: async () => [],
      findById: async () => null,
      findByUserId: async () => null,
      findByCode: async () => null,
      findByEmail: async () => null,
      listCodes: async () => [...codes, ...createdEmployees.map((e) => e.employeeCode)],
      create: async (_companyId, input) => {
        const employee: EmployeeRecord = {
          id: "e1",
          employeeCode: input.employeeCode,
          fullName: input.fullName,
          email: input.email,
          status: "ACTIVE",
          joinDate: input.joinDate,
          userId: null,
          department: { id: "d1", name: "Operasional" },
          position: { id: "p1", name: "Staff" },
        };
        createdEmployees.push(employee);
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
      findProfile: async () => ({
        id: "c1",
        name: "PT Contoh Sejahtera",
        employeeCodePrefix: "EMP",
        timezone: null,
        officeLat: null,
        officeLng: null,
        officeRadiusM: 100,
      }),
      updateProfile: async () => {
        throw new Error("must not update profile");
      },
      findTimezone: async () => null,
      findOffice: async () => null,
      create: async (input) => ({
        id: input.id,
        name: input.name,
        employeeCodePrefix: input.employeeCodePrefix,
        officeLat: null,
        officeLng: null,
        officeRadiusM: null,
      }),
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
      updateRole: async () => {},
      accept: async () => {},
      revoke: async () => {},
    },
    audit: {
      write: async (entry) => {
        auditEntries.push(entry);
      },
      purgeBeyondLimit: async () => 0,
    },
    applicants: {
      listByPosting: async () => ({ items: [], total: 0, page: 1 }),
      findById: async () => applicant,
      findByPostingAndEmail: async () => null,
      create: async () => {
        throw new Error("must not create applicant");
      },
      updateStage: async (_id, _companyId, stageId) => {
        const stage = stages.find((s) => s.id === stageId);
        applicant = {
          ...applicant,
          stageId,
          stageName: stage?.name ?? applicant.stageName,
        };
        return applicant;
      },
      clearCv: async () => {},
      listCvKeys: async () => [],
    },
    stages: {
      listByCompany: async () => [...stages],
      findById: async (id) => stages.find((s) => s.id === id) ?? null,
      findByName: async (_companyId, name) =>
        stages.find((s) => s.name === name) ?? null,
      create: async (_companyId, input) => {
        const stage: ApplicationStageRecord = {
          id: `s${stages.length + 1}`,
          ...input,
        };
        stages.push(stage);
        return stage;
      },
    },
    ...overrides,
  };
  return {
    deps,
    createdEmployees,
    granted,
    auditEntries,
    stages,
    getApplicant: () => applicant,
    setApplicant: (next: ApplicantDetails) => {
      applicant = next;
    },
  };
}

const hireInput = {
  departmentId: "d1",
  positionId: "p1",
  joinDate: new Date("2026-12-15"),
  role: "EMPLOYEE" as const,
};

const context = {
  companyId: "c1",
  actorId: "u-hr",
  assignerRole: "HR" as const,
};

test("hiring creates the employee with the next code and moves the applicant to a new Hired stage", async () => {
  const { deps, createdEmployees, granted, auditEntries, stages, getApplicant } =
    makeDeps();
  const result = await hireApplicant(deps, context, "a1", hireInput);
  expect(result).toEqual({ ok: true, employeeId: "e1" });
  expect(createdEmployees).toHaveLength(1);
  expect(createdEmployees[0].employeeCode).toBe("EMP-006");
  expect(createdEmployees[0].fullName).toBe("Fajar Nugroho");
  expect(granted).toHaveLength(1);
  expect(granted[0].role).toBe("EMPLOYEE");
  // The demo pipeline has no Hired stage, so one is created last.
  const hired = stages.find((s) => s.name === HIRED_STAGE_NAME);
  expect(hired).toBeDefined();
  expect(hired?.order).toBe(4);
  expect(getApplicant().stageId).toBe(hired?.id);
  expect(auditEntries.map((e) => e.action)).toEqual([
    "employee.create",
    "applicant.hire",
  ]);
});

test("hiring reuses an existing Hired stage instead of creating one", async () => {
  const { deps, stages, getApplicant } = makeDeps();
  stages.push({ id: "s4", name: HIRED_STAGE_NAME, order: 4 });
  const result = await hireApplicant(deps, context, "a1", hireInput);
  expect(result.ok).toBe(true);
  expect(stages.filter((s) => s.name === HIRED_STAGE_NAME)).toHaveLength(1);
  expect(getApplicant().stageId).toBe("s4");
});

test("hiring an already hired applicant is refused and creates nothing", async () => {
  const { deps, createdEmployees, stages, setApplicant, getApplicant } =
    makeDeps();
  stages.push({ id: "s4", name: HIRED_STAGE_NAME, order: 4 });
  setApplicant({ ...getApplicant(), stageId: "s4", stageName: HIRED_STAGE_NAME });
  const result = await hireApplicant(deps, context, "a1", hireInput);
  expect(result).toEqual({ ok: false, error: "alreadyHired" });
  expect(createdEmployees).toEqual([]);
});

test("hiring refuses an email that already has an employee", async () => {
  const { deps, createdEmployees } = makeDeps();
  const employees = deps.employees;
  deps.employees = {
    ...employees,
    findByEmail: async () => ({ id: "e-existing" }),
  };
  const result = await hireApplicant(deps, context, "a1", hireInput);
  expect(result).toEqual({ ok: false, error: "duplicateEmail" });
  expect(createdEmployees).toEqual([]);
});

test("hiring refuses a role the assigner may not assign", async () => {
  const { deps, createdEmployees } = makeDeps();
  const result = await hireApplicant(deps, context, "a1", {
    ...hireInput,
    role: "DIRECTOR",
  });
  expect(result).toEqual({ ok: false, error: "roleNotAllowed" });
  expect(createdEmployees).toEqual([]);
});
