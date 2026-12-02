import { test, expect } from "vitest";
import {
  createCompany,
  DEFAULT_LEAVE_TYPES,
  DEFAULT_PIPELINE_STAGES,
  type CompanyCreationStores,
} from "../src/lib/company-creation";
import { RedisCreationIdempotency } from "../src/lib/creation-idempotency";
import type {
  AuditEntry,
  CompanyRecord,
} from "../src/lib/repositories";

function makeStores() {
  const companies: CompanyRecord[] = [];
  const memberships: { userId: string; companyId: string; role: string }[] =
    [];
  const stages: { companyId: string; name: string; order: number }[] = [];
  const leaveTypes: { companyId: string; name: string; defaultDays: number }[] =
    [];
  const audits: AuditEntry[] = [];
  let transactions = 0;
  const stores: CompanyCreationStores = {
    companies: {
      listIds: async () => companies.map((c) => c.id),
      findById: async (id) => companies.find((c) => c.id === id) ?? null,
      create: async (input) => {
        const company: CompanyRecord = {
          id: input.id,
          name: input.name,
          employeeCodePrefix: input.employeeCodePrefix,
          officeLat: null,
          officeLng: null,
          officeRadiusM: null,
        };
        companies.push(company);
        return company;
      },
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
    memberships: {
      listByUser: async () => [],
      findByUserAndCompany: async () => null,
      listByCompany: async () => [],
      create: async (input) => {
        memberships.push({
          userId: input.userId,
          companyId: input.companyId,
          role: input.role,
        });
        return {
          id: "m1",
          userId: input.userId,
          companyId: input.companyId,
          role: input.role,
          createdAt: new Date(),
        };
      },
      setRole: async () => {},
    },
    stages: {
      listByCompany: async () => [],
      findById: async () => null,
      findByName: async () => null,
      create: async (companyId, input) => {
        stages.push({ companyId, ...input });
        return { id: `s${stages.length}`, ...input };
      },
    },
    leaveTypes: {
      listByCompany: async () => ({ items: [], total: 0, page: 1 }),
      findById: async () => null,
      findByName: async () => null,
      create: async (companyId, name, defaultDays) => {
        leaveTypes.push({ companyId, name, defaultDays });
        return {
          id: `lt${leaveTypes.length}`,
          name,
          defaultDays,
        };
      },
      update: async () => {
        throw new Error("must not update");
      },
      delete: async () => {
        throw new Error("must not delete");
      },
    },
    audit: {
      write: async (entry) => {
        audits.push(entry);
      },
      purgeBeyondLimit: async () => 0,
    },
  };
  const inTransaction: <T>(
    fn: (stores: CompanyCreationStores) => Promise<T>,
  ) => Promise<T> = async (fn) => {
    transactions += 1;
    return fn(stores);
  };
  return {
    stores,
    companies,
    memberships,
    stages,
    leaveTypes,
    audits,
    inTransaction,
    getTransactions: () => transactions,
  };
}

test("creating a company makes the creator its Owner, with the default pipeline and leave types, in one transaction", async () => {
  const f = makeStores();
  const company = await createCompany(
    f.inTransaction,
    "u-owner",
    { name: "PT Baru", timezone: "Asia/Jakarta", employeeCodePrefix: "EMP" },
  );
  expect(f.getTransactions()).toBe(1);
  expect(company.name).toBe("PT Baru");
  expect(company.employeeCodePrefix).toBe("EMP");
  expect(f.companies).toHaveLength(1);
  expect(f.memberships).toEqual([
    { userId: "u-owner", companyId: company.id, role: "OWNER" },
  ]);
  expect(f.stages).toEqual(
    DEFAULT_PIPELINE_STAGES.map((s) => ({ companyId: company.id, ...s })),
  );
  expect(f.leaveTypes).toEqual(
    DEFAULT_LEAVE_TYPES.map((t) => ({ companyId: company.id, ...t })),
  );
  expect(f.audits).toHaveLength(1);
  expect(f.audits[0]).toMatchObject({
    action: "company.create",
    entity: "Company",
    entityId: company.id,
    companyId: company.id,
  });
});

test("the defaults are the demo pipeline and leave types", () => {
  expect(DEFAULT_PIPELINE_STAGES).toEqual([
    { name: "Applied", order: 1 },
    { name: "Screening", order: 2 },
    { name: "Interview", order: 3 },
  ]);
  expect(DEFAULT_LEAVE_TYPES).toEqual([
    { name: "Cuti Tahunan", defaultDays: 12 },
    { name: "Cuti Sakit", defaultDays: 10 },
    { name: "Izin Keperluan Pribadi", defaultDays: 3 },
  ]);
});

function makeFakeRedis() {
  const store = new Map<string, string>();
  return {
    store,
    client: {
      set: async (
        key: string,
        value: string,
        options?: { nx?: boolean; ex?: number },
      ) => {
        if (options?.nx && store.has(key)) return null;
        store.set(key, value);
        return "OK";
      },
      get: async (key: string) => store.get(key) ?? null,
      del: async (key: string) => {
        store.delete(key);
        return 1;
      },
    },
  };
}

test("a one-time token is claimed once, then reports the created company", async () => {
  const { client } = makeFakeRedis();
  const idempotency = new RedisCreationIdempotency(
    client as unknown as ConstructorParameters<
      typeof RedisCreationIdempotency
    >[0],
  );
  expect(await idempotency.claim("token-1")).toEqual({ status: "new" });
  expect(await idempotency.claim("token-1")).toEqual({ status: "pending" });
  await idempotency.complete("token-1", "company-9");
  expect(await idempotency.claim("token-1")).toEqual({
    status: "done",
    companyId: "company-9",
  });
});

test("releasing a token lets a genuine retry claim it again", async () => {
  const { client } = makeFakeRedis();
  const idempotency = new RedisCreationIdempotency(
    client as unknown as ConstructorParameters<
      typeof RedisCreationIdempotency
    >[0],
  );
  await idempotency.claim("token-2");
  await idempotency.release("token-2");
  expect(await idempotency.claim("token-2")).toEqual({ status: "new" });
});
