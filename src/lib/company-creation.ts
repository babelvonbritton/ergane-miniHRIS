// Creating a company: the creator becomes its Owner at once,
// with the default hiring pipeline and leave types, in one
// transaction. No separate Owner account and no employee record
// are needed: the Owner is the platform admin, and staff come
// after, inside the company.
import { randomUUID } from "node:crypto";
import type {
  ApplicationStageStore,
  AuditLogWriter,
  CompanyRecord,
  CompanyStore,
  LeaveTypeStore,
  MembershipLookup,
} from "./repositories";
import { enterTenantContext } from "./tenant-context";

// The pipeline every new company starts with.
export const DEFAULT_PIPELINE_STAGES: { name: string; order: number }[] = [
  { name: "Applied", order: 1 },
  { name: "Screening", order: 2 },
  { name: "Interview", order: 3 },
];

// The leave types every new company starts with.
export const DEFAULT_LEAVE_TYPES: { name: string; defaultDays: number }[] =
  [
    { name: "Cuti Tahunan", defaultDays: 12 },
    { name: "Cuti Sakit", defaultDays: 10 },
    { name: "Izin Keperluan Pribadi", defaultDays: 3 },
  ];

export type CompanyCreationStores = {
  companies: CompanyStore;
  memberships: MembershipLookup;
  stages: ApplicationStageStore;
  leaveTypes: LeaveTypeStore;
  audit: AuditLogWriter;
};

// Runs the work in one transaction, handing back the five
// stores backed by the transaction client. The caller owns the
// transaction; the service never opens one itself.
export type CompanyCreationTransaction = <T>(
  fn: (stores: CompanyCreationStores) => Promise<T>,
) => Promise<T>;

export type CreateCompanyInput = {
  name: string;
  timezone: string | null;
  employeeCodePrefix: string;
};

export async function createCompany(
  inTransaction: CompanyCreationTransaction,
  creatorId: string,
  input: CreateCompanyInput,
): Promise<CompanyRecord> {
  const companyId = randomUUID();
  // The company is created under its own context: the row-level
  // security policies only let the new company's rows through
  // once the context is the new company, and the company create
  // itself is allowed with no context at all.
  enterTenantContext({ userId: creatorId, companyId });
  return inTransaction(async (stores) => {
    const company = await stores.companies.create({
      id: companyId,
      name: input.name,
      employeeCodePrefix: input.employeeCodePrefix,
      timezone: input.timezone,
    });
    await stores.memberships.create({
      userId: creatorId,
      companyId,
      role: "OWNER",
    });
    for (const stage of DEFAULT_PIPELINE_STAGES) {
      await stores.stages.create(companyId, stage);
    }
    for (const leaveType of DEFAULT_LEAVE_TYPES) {
      await stores.leaveTypes.create(
        companyId,
        leaveType.name,
        leaveType.defaultDays,
      );
    }
    await stores.audit.write({
      actorId: creatorId,
      companyId,
      action: "company.create",
      entity: "Company",
      entityId: company.id,
      after: { name: company.name },
    });
    return company;
  });
}
