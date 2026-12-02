import type {
  CheckInMethod,
  EmploymentStatus,
  LeaveStatus,
  PayrollStatus,
  PostingStatus,
  Prisma,
  PrismaClient,
  ProposalStatus,
  Role,
} from "@/generated/client";
import type {
  Permission,
  PositionPermissionRow,
} from "./permissions";
import type { PageResult, PaginationOptions } from "./pagination";
import type { PayrollSettings, PayslipBreakdown } from "./payroll";

export type { Permission, PositionPermissionRow } from "./permissions";

// A Prisma client or a transaction client: repositories take
// either, so a service can run inside the caller's transaction
// without the repository opening its own.
export type DbClient = PrismaClient | Prisma.TransactionClient;

export type UserRecord = {
  id: string;
  email: string;
  name: string | null;
  active: boolean;
};

export type NewUser = {
  email: string;
  name: string | null;
};

export interface UserLookup {
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  // The user's account inside one company, with the role they
  // hold there: the grant and employee-creation flows read this,
  // never the global account.
  findByEmailInCompany(
    email: string,
    companyId: string,
  ): Promise<MemberUserRecord | null>;
  listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<CompanyUserRecord>>;
  create(input: NewUser): Promise<UserRecord>;
  setActive(id: string, active: boolean): Promise<void>;
}

// A user as a member of one company: the role lives on the
// membership, not on the account.
export type MemberUserRecord = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  active: boolean;
};

export type MembershipRecord = {
  id: string;
  userId: string;
  companyId: string;
  role: Role;
  createdAt: Date;
};

export type MembershipWithCompany = {
  companyId: string;
  companyName: string;
  role: Role;
  createdAt: Date;
};

export interface MembershipLookup {
  listByUser(userId: string): Promise<MembershipWithCompany[]>;
  findByUserAndCompany(
    userId: string,
    companyId: string,
  ): Promise<MembershipRecord | null>;
  listByCompany(
    companyId: string,
  ): Promise<{ userId: string; role: Role; createdAt: Date }[]>;
  create(input: {
    userId: string;
    companyId: string;
    role: Role;
  }): Promise<MembershipRecord>;
  setRole(userId: string, companyId: string, role: Role): Promise<void>;
}

export type CompanyUserRecord = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  active: boolean;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    positionName: string | null;
  } | null;
};

export type InvitationRecord = {
  id: string;
  email: string;
  role: Role;
  companyId: string;
  expiresAt: Date;
};

export type NewInvitation = {
  email: string;
  companyId: string;
  role: Role;
  token: string;
  expiresAt: Date;
};

export interface InvitationLookup {
  findById(id: string): Promise<InvitationRecord | null>;
  findValidByEmail(email: string): Promise<InvitationRecord | null>;
  findValidByEmailAndCompany(
    email: string,
    companyId: string,
  ): Promise<InvitationRecord | null>;
  listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<InvitationRecord>>;
  create(input: NewInvitation): Promise<InvitationRecord>;
  updateRole(id: string, role: Role, expiresAt: Date): Promise<void>;
  accept(id: string): Promise<void>;
  revoke(id: string): Promise<void>;
}

// Thrown by repository mutations when the record is missing or
// belongs to another company. The company boundary lives here, so
// no caller can update a record it never verified.
export class RecordNotFoundError extends Error {
  constructor(entity: string) {
    super(`${entity} not found`);
    this.name = "RecordNotFoundError";
  }
}

// Thrown when a proposal is decided after another user already
// decided it: the mark is guarded on the PENDING status, so the
// second decide affects zero rows.
export class ProposalNotPendingError extends Error {
  constructor() {
    super("Proposal is no longer pending");
    this.name = "ProposalNotPendingError";
  }
}

export type EmployeeWithoutUser = {
  id: string;
  employeeCode: string;
  fullName: string;
};

export type PositionHolderRecord = {
  id: string;
  employeeCode: string;
  fullName: string;
  // Null when the employee has no linked account yet: they hold
  // no role in the app, so they count as employee-level.
  role: Role | null;
};

export interface EmployeeStore {
  countByCompany(companyId: string): Promise<number>;
  listByCompany(
    companyId: string,
    filters: EmployeeFilters,
  ): Promise<PageResult<EmployeeRecord>>;
  // Employees with no linked account: the grant-access picker.
  listWithoutUser(companyId: string): Promise<EmployeeWithoutUser[]>;
  // Everyone holding one position, with the role their account
  // carries: the feature-access page decides from this who may
  // propose for the position.
  listHoldersByPosition(
    positionId: string,
    companyId: string,
  ): Promise<PositionHolderRecord[]>;
  findById(id: string, companyId: string): Promise<EmployeeRecord | null>;
  findByUserId(
    userId: string,
    companyId: string,
  ): Promise<EmployeeRecord | null>;
  findByCode(
    companyId: string,
    employeeCode: string,
  ): Promise<{ id: string } | null>;
  findByEmail(
    companyId: string,
    email: string,
  ): Promise<{ id: string } | null>;
  listCodes(companyId: string): Promise<string[]>;
  create(companyId: string, input: EmployeeInput): Promise<EmployeeRecord>;
  update(
    id: string,
    companyId: string,
    input: Omit<EmployeeInput, "employeeCode">,
  ): Promise<EmployeeRecord>;
  linkUser(id: string, companyId: string, userId: string): Promise<void>;
  setStatus(
    id: string,
    companyId: string,
    status: EmploymentStatus,
  ): Promise<EmployeeRecord>;
}

export type EmployeeRecord = {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  status: EmploymentStatus;
  joinDate: Date;
  userId: string | null;
  department: { id: string; name: string };
  position: { id: string; name: string };
};

export type EmployeeFilters = {
  query?: string;
  status?: EmploymentStatus;
  departmentId?: string;
  page?: number;
  pageSize?: number;
};

export type EmployeeInput = {
  employeeCode: string;
  fullName: string;
  email: string;
  departmentId: string;
  positionId: string;
  joinDate: Date;
};

export type DepartmentRecord = {
  id: string;
  name: string;
  employeeCount: number;
  positionCount: number;
};

export interface DepartmentStore {
  countByCompany(companyId: string): Promise<number>;
  listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<DepartmentRecord>>;
  findById(
    id: string,
    companyId: string,
  ): Promise<{ id: string; name: string } | null>;
  findByName(
    companyId: string,
    name: string,
  ): Promise<{ id: string } | null>;
  create(
    companyId: string,
    name: string,
  ): Promise<{ id: string; name: string }>;
  update(
    id: string,
    companyId: string,
    name: string,
  ): Promise<{ id: string; name: string }>;
  delete(id: string, companyId: string): Promise<void>;
}

export type PositionRecord = {
  id: string;
  name: string;
  departmentId: string | null;
  departmentName: string | null;
  employeeCount: number;
};

export interface PositionStore {
  listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PositionRecord>>;
  findById(
    id: string,
    companyId: string,
  ): Promise<{ id: string; name: string; departmentId: string | null } | null>;
  findByName(
    companyId: string,
    name: string,
  ): Promise<{ id: string } | null>;
  create(
    companyId: string,
    name: string,
    departmentId: string | null,
  ): Promise<{ id: string; name: string }>;
  update(
    id: string,
    companyId: string,
    name: string,
    departmentId: string | null,
  ): Promise<{ id: string; name: string }>;
  delete(id: string, companyId: string): Promise<void>;
}

export interface LeaveRequestStore {
  countPendingByCompany(companyId: string): Promise<number>;
}

export type LeaveRequestRecord = {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  leaveTypeId: string;
  leaveTypeName: string;
  startDate: Date;
  endDate: Date;
  reason: string | null;
  status: LeaveStatus;
  approvedById: string | null;
  recordedById: string | null;
  recordedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type LeaveRequestInput = {
  employeeId: string;
  leaveTypeId: string;
  startDate: Date;
  endDate: Date;
  reason: string | null;
  recordedById: string | null;
  recordedAt: Date | null;
};

export type LeaveFilters = {
  status?: LeaveStatus;
  employeeId?: string;
  page?: number;
  pageSize?: number;
};

export interface LeaveStore {
  listByCompany(
    companyId: string,
    filters: LeaveFilters,
  ): Promise<PageResult<LeaveRequestRecord>>;
  // Requests overlapping a date range, for the dashboard's
  // monthly leave statistics (no pagination: one month of
  // requests is the aggregation input, not a list).
  listInRange(
    companyId: string,
    start: Date,
    end: Date,
  ): Promise<LeaveRequestRecord[]>;
  listByEmployee(
    companyId: string,
    employeeId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<LeaveRequestRecord>>;
  findById(id: string, companyId: string): Promise<LeaveRequestRecord | null>;
  create(
    companyId: string,
    input: LeaveRequestInput,
  ): Promise<LeaveRequestRecord>;
  decide(
    id: string,
    companyId: string,
    status: LeaveStatus,
    approvedById: string,
  ): Promise<LeaveRequestRecord>;
  cancel(id: string, companyId: string): Promise<LeaveRequestRecord>;
}

export type LeaveTypeRecord = {
  id: string;
  name: string;
  defaultDays: number;
  requestCount: number;
};

export type LeaveTypeDetails = {
  id: string;
  name: string;
  defaultDays: number;
};

export interface LeaveTypeStore {
  listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<LeaveTypeRecord>>;
  findById(
    id: string,
    companyId: string,
  ): Promise<LeaveTypeDetails | null>;
  findByName(
    companyId: string,
    name: string,
  ): Promise<{ id: string } | null>;
  create(
    companyId: string,
    name: string,
    defaultDays: number,
  ): Promise<LeaveTypeDetails>;
  update(
    id: string,
    companyId: string,
    name: string,
    defaultDays: number,
  ): Promise<LeaveTypeDetails>;
  delete(id: string, companyId: string): Promise<void>;
}

export type JobPostingRecord = {
  id: string;
  title: string;
  description: string;
  responsibilities: string | null;
  requirements: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  closesAt: Date | null;
  companyName: string;
};

export type PublishedPosting = JobPostingRecord & {
  companyId: string;
};

export type JobPostingDetails = {
  id: string;
  title: string;
  description: string;
  responsibilities: string | null;
  requirements: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  closesAt: Date | null;
  status: PostingStatus;
  isDemo: boolean;
  applicantCount: number;
  createdAt: Date;
};

export type JobPostingFilters = {
  status?: PostingStatus;
  page?: number;
  pageSize?: number;
};

export type JobPostingInput = {
  title: string;
  description: string;
  responsibilities: string | null;
  requirements: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  closesAt: Date | null;
  status: PostingStatus;
};

export type ExpiredPosting = {
  id: string;
  companyId: string;
  applicants: { id: string; cvKey: string | null }[];
};

export interface JobPostingStore {
  countPublishedByCompany(companyId: string): Promise<number>;
  listPublished(
    pagination?: PaginationOptions,
  ): Promise<PageResult<JobPostingRecord>>;
  findPublishedById(id: string): Promise<PublishedPosting | null>;
  listByCompany(
    companyId: string,
    filters?: JobPostingFilters,
  ): Promise<PageResult<JobPostingDetails>>;
  findById(
    id: string,
    companyId: string,
  ): Promise<JobPostingDetails | null>;
  create(
    companyId: string,
    input: JobPostingInput,
  ): Promise<JobPostingDetails>;
  update(
    id: string,
    companyId: string,
    input: JobPostingInput,
  ): Promise<JobPostingDetails>;
  listExpired(companyId: string, now: Date): Promise<ExpiredPosting[]>;
  close(id: string, companyId: string): Promise<void>;
}

export type ApplicationStageRecord = {
  id: string;
  name: string;
  order: number;
};

export interface ApplicationStageStore {
  listByCompany(companyId: string): Promise<ApplicationStageRecord[]>;
  findById(
    id: string,
    companyId: string,
  ): Promise<ApplicationStageRecord | null>;
  findByName(
    companyId: string,
    name: string,
  ): Promise<ApplicationStageRecord | null>;
  create(
    companyId: string,
    input: { name: string; order: number },
  ): Promise<ApplicationStageRecord>;
}

export type ApplicantRecord = {
  id: string;
  fullName: string;
  email: string;
  stageId: string;
  stageName: string;
  notes: string | null;
  cvKey: string | null;
  cvSize: number | null;
  createdAt: Date;
};

export type ApplicantDetails = ApplicantRecord & {
  jobPostingId: string;
  jobPostingTitle: string;
};

export type ApplicantListOptions = {
  stageId?: string;
  page?: number;
  pageSize?: number;
};

export interface ApplicantStore {
  listByPosting(
    jobPostingId: string,
    companyId: string,
    options?: ApplicantListOptions,
  ): Promise<PageResult<ApplicantRecord>>;
  findById(
    id: string,
    companyId: string,
  ): Promise<ApplicantDetails | null>;
  findByPostingAndEmail(
    jobPostingId: string,
    email: string,
    companyId: string,
  ): Promise<{ id: string } | null>;
  create(
    companyId: string,
    jobPostingId: string,
    input: {
      fullName: string;
      email: string;
      stageId: string;
      notes: string | null;
      cvKey: string | null;
      cvSize: number | null;
    },
  ): Promise<ApplicantRecord>;
  updateStage(
    id: string,
    companyId: string,
    stageId: string,
  ): Promise<ApplicantDetails>;
  clearCv(id: string, companyId: string): Promise<void>;
  listCvKeys(): Promise<string[]>;
}

export type AuditEntry = {
  actorId: string;
  companyId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  before?: Prisma.InputJsonValue | null;
  after?: Prisma.InputJsonValue | null;
};

export interface AuditLogWriter {
  write(entry: AuditEntry): Promise<void>;
  // Deletes all but the newest `keep` entries for the company and
  // returns how many were deleted. The stored log is capped, not
  // expired: the daily cron calls this with the retention cap.
  purgeBeyondLimit(companyId: string, keep: number): Promise<number>;
}

export type AuditHistoryEntry = {
  actorId: string;
  action: string;
  before: Prisma.InputJsonValue | null;
  after: Prisma.InputJsonValue | null;
  createdAt: Date;
};

export type CompanyAuditEntry = AuditHistoryEntry & {
  entity: string;
  entityId: string;
};

export interface AuditLogReader {
  listByEntity(
    entity: string,
    entityId: string,
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<AuditHistoryEntry>>;
  listByCompany(
    companyId: string,
    options: { limit?: number; page?: number; pageSize?: number },
  ): Promise<PageResult<CompanyAuditEntry>>;
}

// One stored error-log row: the code is the short reference the
// user reports, the digest the Next.js error digest when the row
// came from an error boundary.
export type ErrorLogEntry = {
  id: string;
  companyId: string;
  code: string;
  actorId: string | null;
  message: string;
  stack: string | null;
  context: string;
  digest: string | null;
  createdAt: Date;
};

export type NewErrorLogEntry = {
  companyId: string;
  actorId: string | null;
  code: string;
  message: string;
  stack: string | null;
  context: string;
  digest: string | null;
};

export interface ErrorLogWriter {
  write(entry: NewErrorLogEntry): Promise<ErrorLogEntry>;
  // Deletes all but the newest `keep` entries for the company and
  // returns how many were deleted. The stored log is capped, not
  // expired: the daily cron calls this with the retention cap.
  purgeBeyondLimit(companyId: string, keep: number): Promise<number>;
}

export interface ErrorLogReader {
  listByCompany(
    companyId: string,
    options: { limit?: number; page?: number; pageSize?: number },
  ): Promise<PageResult<ErrorLogEntry>>;
  // The newest row for one error digest since `since`, for the
  // error boundary's dedupe: reporting the same error twice
  // returns the code already stored.
  findRecentByDigest(
    companyId: string,
    digest: string,
    since: Date,
  ): Promise<ErrorLogEntry | null>;
}

export type AttendanceRecord = {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  checkedInAt: Date;
  checkedOutAt: Date | null;
  method: CheckInMethod;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
};

export type AttendanceInput = {
  employeeId: string;
  checkedInAt: Date;
  checkedOutAt: Date | null;
  method: CheckInMethod;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
};

export type AttendanceListOptions = {
  employeeIds?: string[];
  page?: number;
  pageSize?: number;
};

export type CheckInRow = {
  employeeId: string;
  checkedInAt: Date;
};

export interface AttendanceStore {
  listByDay(
    companyId: string,
    start: Date,
    end: Date,
    options?: AttendanceListOptions,
  ): Promise<PageResult<AttendanceRecord>>;
  // The month's check-ins, light rows only: the dashboard
  // aggregates present/absent days per employee from these.
  listCheckInsByRange(
    companyId: string,
    start: Date,
    end: Date,
  ): Promise<CheckInRow[]>;
  listByEmployee(
    companyId: string,
    employeeId: string,
    start: Date,
    end: Date,
  ): Promise<AttendanceRecord[]>;
  findOpen(
    companyId: string,
    employeeId: string,
    start: Date,
    end: Date,
  ): Promise<AttendanceRecord | null>;
  findById(id: string, companyId: string): Promise<AttendanceRecord | null>;
  create(companyId: string, input: AttendanceInput): Promise<AttendanceRecord>;
  update(
    id: string,
    companyId: string,
    input: { checkedInAt: Date; checkedOutAt: Date | null },
  ): Promise<AttendanceRecord>;
  delete(id: string, companyId: string): Promise<void>;
}

export type OfficeLocation = {
  officeLat: number | null;
  officeLng: number | null;
  officeRadiusM: number | null;
};

export type CompanyRecord = {
  id: string;
  name: string;
  employeeCodePrefix: string;
  officeLat: number | null;
  officeLng: number | null;
  officeRadiusM: number | null;
};

export type CompanyProfile = {
  id: string;
  name: string;
  employeeCodePrefix: string;
  timezone: string | null;
  officeLat: number | null;
  officeLng: number | null;
  officeRadiusM: number | null;
};

export type CompanyProfileInput = {
  name: string;
  timezone: string | null;
  employeeCodePrefix: string;
  officeLat: number | null;
  officeLng: number | null;
  officeRadiusM: number | null;
};

export interface CompanyStore {
  listIds(): Promise<string[]>;
  findById(companyId: string): Promise<CompanyRecord | null>;
  // Creates a company with a caller-chosen id, so the creator
  // can run the whole creation under the new company's context
  // (see company-creation.ts).
  create(input: {
    id: string;
    name: string;
    employeeCodePrefix: string;
    timezone: string | null;
  }): Promise<CompanyRecord>;
  findProfile(companyId: string): Promise<CompanyProfile | null>;
  updateProfile(
    companyId: string,
    input: CompanyProfileInput,
  ): Promise<void>;
  findTimezone(companyId: string): Promise<string | null>;
  findOffice(companyId: string): Promise<OfficeLocation | null>;
  findPayrollSettings(companyId: string): Promise<PayrollSettings>;
  updatePayrollSettings(
    companyId: string,
    settings: PayrollSettings,
  ): Promise<void>;
}

export type AllowanceInput = {
  name: string;
  amount: number;
};

export type SalaryRecord = {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  baseSalary: number;
  allowances: AllowanceInput[];
  effectiveFrom: Date;
};

export type SalaryInput = {
  baseSalary: number;
  allowances: AllowanceInput[];
  effectiveFrom: Date;
};

export interface SalaryStore {
  listByCompany(companyId: string): Promise<SalaryRecord[]>;
  // Salaries for one page of employees: the salaries page
  // looks them up by the employees it renders, never by the
  // whole company.
  listByEmployees(
    companyId: string,
    employeeIds: string[],
  ): Promise<SalaryRecord[]>;
  findByEmployee(
    employeeId: string,
    companyId: string,
  ): Promise<SalaryRecord | null>;
  upsert(
    employeeId: string,
    companyId: string,
    input: SalaryInput,
  ): Promise<SalaryRecord>;
}

export type PayrollRunRecord = {
  id: string;
  period: string;
  status: PayrollStatus;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  payslipCount: number;
  finalizedById: string | null;
  finalizedAt: Date | null;
  createdAt: Date;
};

export type PayslipRecord = {
  id: string;
  payrollRunId: string;
  period: string;
  runStatus: PayrollStatus;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  gross: number;
  pph21: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  net: number;
  breakdown: PayslipBreakdown;
  createdAt: Date;
};

export type NewPayslip = {
  employeeId: string;
  gross: number;
  pph21: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  net: number;
  breakdown: PayslipBreakdown;
};

export interface PayrollStore {
  listRunsByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PayrollRunRecord>>;
  findRunById(
    id: string,
    companyId: string,
  ): Promise<PayrollRunRecord | null>;
  findRunByPeriod(
    companyId: string,
    period: string,
  ): Promise<PayrollRunRecord | null>;
  createRun(
    companyId: string,
    period: string,
    createdById: string,
    payslips: NewPayslip[],
  ): Promise<PayrollRunRecord>;
  finalizeRun(
    id: string,
    companyId: string,
    finalizedById: string,
  ): Promise<PayrollRunRecord>;
  listPayslipsByRun(
    runId: string,
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PayslipRecord>>;
  listPayslipsByEmployee(
    companyId: string,
    employeeId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PayslipRecord>>;
  findPayslipById(
    id: string,
    companyId: string,
  ): Promise<PayslipRecord | null>;
}

export type ProposalRecord = {
  id: string;
  positionId: string;
  positionName: string;
  proposerId: string;
  proposerName: string | null;
  proposerEmail: string;
  proposerRole: Role;
  permissions: Record<Permission, boolean>;
  status: ProposalStatus;
  decidedById: string | null;
  decidedAt: Date | null;
  createdAt: Date;
};

export interface PositionPermissionStore {
  listByPosition(
    positionId: string,
    companyId: string,
  ): Promise<PositionPermissionRow[]>;
  // Replaces all rows for the position with the given map: one
  // row per permission, granted or not.
  upsertPermissions(
    companyId: string,
    positionId: string,
    permissions: Record<Permission, boolean>,
  ): Promise<void>;
}

export interface FeatureAccessProposalStore {
  create(input: {
    companyId: string;
    positionId: string;
    proposerId: string;
    proposerRole: Role;
    permissions: Record<Permission, boolean>;
  }): Promise<ProposalRecord>;
  listPendingByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<ProposalRecord>>;
  findById(id: string, companyId: string): Promise<ProposalRecord | null>;
  decide(
    id: string,
    companyId: string,
    status: ProposalStatus,
    decidedById: string,
  ): Promise<void>;
}
