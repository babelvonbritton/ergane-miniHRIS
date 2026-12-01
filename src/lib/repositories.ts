import type {
  CheckInMethod,
  EmploymentStatus,
  LeaveStatus,
  PayrollStatus,
  PostingStatus,
  Prisma,
  Role,
} from "@/generated/client";
import type { PayrollSettings, PayslipBreakdown } from "./payroll";

export type UserRecord = {
  id: string;
  email: string;
  role: Role;
  companyId: string | null;
  active: boolean;
};

export type NewUser = {
  email: string;
  name: string | null;
  role: Role;
  companyId: string;
};

export interface UserLookup {
  findById(id: string): Promise<{ id: string; name: string | null; email: string } | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  create(input: NewUser): Promise<UserRecord>;
  setRole(id: string, role: Role): Promise<void>;
}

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
  findValidByEmail(email: string): Promise<InvitationRecord | null>;
  create(input: NewInvitation): Promise<InvitationRecord>;
  updateRole(id: string, role: Role, expiresAt: Date): Promise<void>;
  accept(id: string): Promise<void>;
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

export interface EmployeeStore {
  countByCompany(companyId: string): Promise<number>;
  listByCompany(
    companyId: string,
    filters: EmployeeFilters,
  ): Promise<EmployeeRecord[]>;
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
  listByCompany(companyId: string): Promise<DepartmentRecord[]>;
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
  listByCompany(companyId: string): Promise<PositionRecord[]>;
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
};

export interface LeaveStore {
  listByCompany(
    companyId: string,
    filters: LeaveFilters,
  ): Promise<LeaveRequestRecord[]>;
  listByEmployee(
    companyId: string,
    employeeId: string,
  ): Promise<LeaveRequestRecord[]>;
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
  listByCompany(companyId: string): Promise<LeaveTypeRecord[]>;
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
  listPublished(): Promise<JobPostingRecord[]>;
  findPublishedById(id: string): Promise<PublishedPosting | null>;
  listByCompany(
    companyId: string,
    filters?: JobPostingFilters,
  ): Promise<JobPostingDetails[]>;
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
  listExpired(now: Date): Promise<ExpiredPosting[]>;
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

export interface ApplicantStore {
  listByPosting(jobPostingId: string): Promise<ApplicantRecord[]>;
  findById(
    id: string,
    companyId: string,
  ): Promise<ApplicantDetails | null>;
  findByPostingAndEmail(
    jobPostingId: string,
    email: string,
  ): Promise<{ id: string } | null>;
  create(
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
  updateNotes(
    id: string,
    companyId: string,
    notes: string | null,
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
}

export type AuditHistoryEntry = {
  actorId: string;
  action: string;
  before: Prisma.InputJsonValue | null;
  after: Prisma.InputJsonValue | null;
  createdAt: Date;
};

export interface AuditLogReader {
  listByEntity(
    entity: string,
    entityId: string,
  ): Promise<AuditHistoryEntry[]>;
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

export interface AttendanceStore {
  listByDay(
    companyId: string,
    start: Date,
    end: Date,
  ): Promise<AttendanceRecord[]>;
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

export interface CompanyStore {
  findById(companyId: string): Promise<CompanyRecord | null>;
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
  listRunsByCompany(companyId: string): Promise<PayrollRunRecord[]>;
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
  ): Promise<PayslipRecord[]>;
  listPayslipsByEmployee(
    companyId: string,
    employeeId: string,
  ): Promise<PayslipRecord[]>;
  findPayslipById(
    id: string,
    companyId: string,
  ): Promise<PayslipRecord | null>;
}
