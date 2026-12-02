import { Prisma } from "@/generated/client";
import type {
  EmploymentStatus,
  LeaveStatus,
  PayrollStatus,
  PostingStatus,
  ProposalStatus,
  Role,
} from "@/generated/client";
import type {
  AllowanceInput,
  ApplicantDetails,
  ApplicantListOptions,
  ApplicantRecord,
  ApplicantStore,
  ApplicationStageRecord,
  ApplicationStageStore,
  AttendanceInput,
  AttendanceListOptions,
  AttendanceRecord,
  AttendanceStore,
  AuditEntry,
  AuditHistoryEntry,
  AuditLogReader,
  AuditLogWriter,
  CompanyAuditEntry,
  CompanyProfile,
  CompanyProfileInput,
  CompanyRecord,
  CompanyStore,
  CompanyUserRecord,
  DbClient,
  DepartmentRecord,
  DepartmentStore,
  EmployeeFilters,
  EmployeeInput,
  EmployeeRecord,
  EmployeeStore,
  EmployeeWithoutUser,
  ErrorLogEntry,
  ErrorLogReader,
  ErrorLogWriter,
  ExpiredPosting,
  FeatureAccessProposalStore,
  InvitationLookup,
  InvitationRecord,
  JobPostingDetails,
  JobPostingFilters,
  JobPostingInput,
  JobPostingRecord,
  JobPostingStore,
  PublishedPosting,
  LeaveFilters,
  LeaveRequestInput,
  LeaveRequestRecord,
  LeaveRequestStore,
  LeaveStore,
  LeaveTypeDetails,
  LeaveTypeRecord,
  MemberUserRecord,
  MembershipLookup,
  MembershipRecord,
  MembershipWithCompany,
  LeaveTypeStore,
  NewInvitation,
  NewErrorLogEntry,
  NewPayslip,
  NewUser,
  OfficeLocation,
  PayrollRunRecord,
  PayrollStore,
  PayslipRecord,
  PositionPermissionRow,
  PositionPermissionStore,
  PositionHolderRecord,
  PositionRecord,
  PositionStore,
  ProposalRecord,
  SalaryInput,
  SalaryRecord,
  SalaryStore,
  UserLookup,
  UserRecord,
} from "./repositories";
import {
  ProposalNotPendingError,
  RecordNotFoundError,
} from "./repositories";
import {
  ALL_PERMISSIONS,
  parsePermissionMap,
  type Permission,
} from "./permissions";
import {
  clampPage,
  PAGE_SIZE,
  pageCount,
  pageOffset,
  type PageResult,
  type PaginationOptions,
} from "./pagination";
import {
  resolvePayrollSettings,
  type PayrollSettings,
  type PayslipBreakdown,
} from "./payroll";

// One paging pattern for every list: with no page requested the
// whole list comes back (pickers and service callers need all
// of it); with a page, the count runs first, the page clamps
// into range, and only that page is fetched.
async function pageQuery<T>(
  find: (skip: number, take: number | undefined) => Promise<T[]>,
  count: () => Promise<number>,
  options?: PaginationOptions,
): Promise<PageResult<T>> {
  if (options?.page === undefined) {
    const items = await find(0, undefined);
    return { items, total: items.length, page: 1 };
  }
  const total = await count();
  const pageSize = options.pageSize ?? PAGE_SIZE;
  const page = clampPage(options.page, pageCount(total, pageSize));
  return {
    items: await find(pageOffset(page, pageSize), pageSize),
    total,
    page,
  };
}

export class PrismaUserRepository implements UserLookup {
  constructor(private readonly client: DbClient) {}

  findById(id: string): Promise<UserRecord | null> {
    return this.client.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        active: true,
      },
    });
  }

  findByEmail(email: string): Promise<UserRecord | null> {
    return this.client.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        active: true,
      },
    });
  }

  // The role comes from the membership in this company, and the
  // linked employee (if any) is the one in this company too.
  async findByEmailInCompany(
    email: string,
    companyId: string,
  ): Promise<MemberUserRecord | null> {
    const row = await this.client.user.findFirst({
      where: {
        email,
        memberships: { some: { companyId } },
      },
      select: {
        id: true,
        email: true,
        name: true,
        active: true,
        memberships: {
          where: { companyId },
          select: { role: true },
        },
      },
    });
    if (!row || row.memberships.length === 0) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.memberships[0].role,
      active: row.active,
    };
  }

  async listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<CompanyUserRecord>> {
    const where = { memberships: { some: { companyId } } };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.user.findMany({
          where,
          select: {
            id: true,
            email: true,
            name: true,
            active: true,
            memberships: {
              where: { companyId },
              select: { role: true },
            },
            employee: {
              select: {
                id: true,
                employeeCode: true,
                fullName: true,
                companyId: true,
                position: { select: { name: true } },
              },
            },
          },
          orderBy: { email: "asc" },
          skip,
          take,
        });
        return rows.map((row) => ({
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.memberships[0]?.role ?? "EMPLOYEE",
          active: row.active,
          // The account may hold an employee record in another
          // company; only this company's record counts here.
          employee:
            row.employee && row.employee.companyId === companyId
              ? {
                  id: row.employee.id,
                  employeeCode: row.employee.employeeCode,
                  fullName: row.employee.fullName,
                  positionName: row.employee.position.name,
                }
              : null,
        }));
      },
      () => this.client.user.count({ where }),
      pagination,
    );
  }

  async create(input: NewUser): Promise<UserRecord> {
    const created = await this.client.user.create({
      data: {
        email: input.email,
        name: input.name,
        active: true,
      },
      select: {
        id: true,
        email: true,
        name: true,
        active: true,
      },
    });
    return created;
  }

  async setActive(id: string, active: boolean): Promise<void> {
    await this.client.user.update({
      where: { id },
      data: { active },
    });
  }
}

export class PrismaCompanyMembershipRepository
  implements MembershipLookup
{
  constructor(private readonly client: DbClient) {}

  async listByUser(userId: string): Promise<MembershipWithCompany[]> {
    const rows = await this.client.companyMembership.findMany({
      where: { userId },
      select: {
        companyId: true,
        role: true,
        createdAt: true,
        company: { select: { name: true } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map((row) => ({
      companyId: row.companyId,
      companyName: row.company.name,
      role: row.role,
      createdAt: row.createdAt,
    }));
  }

  findByUserAndCompany(
    userId: string,
    companyId: string,
  ): Promise<MembershipRecord | null> {
    return this.client.companyMembership.findUnique({
      where: { userId_companyId: { userId, companyId } },
      select: {
        id: true,
        userId: true,
        companyId: true,
        role: true,
        createdAt: true,
      },
    });
  }

  async listByCompany(
    companyId: string,
  ): Promise<{ userId: string; role: Role; createdAt: Date }[]> {
    return this.client.companyMembership.findMany({
      where: { companyId },
      select: { userId: true, role: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }

  async create(input: {
    userId: string;
    companyId: string;
    role: Role;
  }): Promise<MembershipRecord> {
    return this.client.companyMembership.create({
      data: input,
      select: {
        id: true,
        userId: true,
        companyId: true,
        role: true,
        createdAt: true,
      },
    });
  }

  async setRole(
    userId: string,
    companyId: string,
    role: Role,
  ): Promise<void> {
    await this.client.companyMembership.update({
      where: { userId_companyId: { userId, companyId } },
      data: { role },
    });
  }
}

export class PrismaInvitationRepository implements InvitationLookup {
  constructor(private readonly client: DbClient) {}

  findById(id: string): Promise<InvitationRecord | null> {
    return this.client.invitation.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
        companyId: true,
        expiresAt: true,
      },
    });
  }

  findValidByEmail(email: string): Promise<InvitationRecord | null> {
    return this.client.invitation.findFirst({
      where: { email, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        email: true,
        role: true,
        companyId: true,
        expiresAt: true,
      },
    });
  }

  findValidByEmailAndCompany(
    email: string,
    companyId: string,
  ): Promise<InvitationRecord | null> {
    return this.client.invitation.findFirst({
      where: { email, companyId, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        email: true,
        role: true,
        companyId: true,
        expiresAt: true,
      },
    });
  }

  async create(input: NewInvitation): Promise<InvitationRecord> {
    return this.client.invitation.create({
      data: {
        email: input.email,
        companyId: input.companyId,
        role: input.role,
        token: input.token,
        expiresAt: input.expiresAt,
      },
      select: {
        id: true,
        email: true,
        role: true,
        companyId: true,
        expiresAt: true,
      },
    });
  }

  async updateRole(
    id: string,
    role: Role,
    expiresAt: Date,
  ): Promise<void> {
    await this.client.invitation.update({
      where: { id },
      data: { role, expiresAt },
    });
  }

  async accept(id: string): Promise<void> {
    await this.client.invitation.update({
      where: { id },
      data: { acceptedAt: new Date() },
    });
  }

  // Pending invitations only: unaccepted and not yet expired,
  // soonest to expire first.
  async listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<InvitationRecord>> {
    const where = {
      companyId,
      acceptedAt: null,
      expiresAt: { gt: new Date() },
    };
    return pageQuery(
      (skip, take) =>
        this.client.invitation.findMany({
          where,
          select: {
            id: true,
            email: true,
            role: true,
            companyId: true,
            expiresAt: true,
          },
          orderBy: { expiresAt: "asc" },
          skip,
          take,
        }),
      () => this.client.invitation.count({ where }),
      pagination,
    );
  }

  async revoke(id: string): Promise<void> {
    await this.client.invitation.delete({ where: { id } });
  }
}

const employeeSelect = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  status: true,
  joinDate: true,
  userId: true,
  department: { select: { id: true, name: true } },
  position: { select: { id: true, name: true } },
} as const;

export class PrismaEmployeeRepository implements EmployeeStore {
  constructor(private readonly client: DbClient) {}

  countByCompany(companyId: string): Promise<number> {
    return this.client.employee.count({ where: { companyId } });
  }

  async listByCompany(
    companyId: string,
    filters: EmployeeFilters,
  ): Promise<PageResult<EmployeeRecord>> {
    const query = filters.query?.trim();
    const where: Prisma.EmployeeWhereInput = {
      companyId,
      status: filters.status,
      departmentId: filters.departmentId,
      ...(query
        ? {
            OR: [
              { fullName: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
              { employeeCode: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    return pageQuery(
      (skip, take) =>
        this.client.employee.findMany({
          where,
          select: employeeSelect,
          orderBy: { fullName: "asc" },
          skip,
          take,
        }),
      () => this.client.employee.count({ where }),
      { page: filters.page, pageSize: filters.pageSize },
    );
  }

  listWithoutUser(companyId: string): Promise<EmployeeWithoutUser[]> {
    return this.client.employee.findMany({
      where: { companyId, userId: null },
      select: { id: true, employeeCode: true, fullName: true },
      orderBy: { fullName: "asc" },
    });
  }

  async listHoldersByPosition(
    positionId: string,
    companyId: string,
  ): Promise<PositionHolderRecord[]> {
    const rows = await this.client.employee.findMany({
      where: { companyId, positionId },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        user: {
          select: {
            memberships: {
              where: { companyId },
              select: { role: true },
            },
          },
        },
      },
      orderBy: { fullName: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      employeeCode: row.employeeCode,
      fullName: row.fullName,
      role: row.user?.memberships[0]?.role ?? null,
    }));
  }

  findById(id: string, companyId: string): Promise<EmployeeRecord | null> {
    return this.client.employee.findFirst({
      where: { id, companyId },
      select: employeeSelect,
    });
  }

  findByUserId(
    userId: string,
    companyId: string,
  ): Promise<EmployeeRecord | null> {
    return this.client.employee.findFirst({
      where: { userId, companyId },
      select: employeeSelect,
    });
  }

  findByCode(
    companyId: string,
    employeeCode: string,
  ): Promise<{ id: string } | null> {
    return this.client.employee.findFirst({
      where: { companyId, employeeCode },
      select: { id: true },
    });
  }

  findByEmail(
    companyId: string,
    email: string,
  ): Promise<{ id: string } | null> {
    return this.client.employee.findFirst({
      where: { companyId, email },
      select: { id: true },
    });
  }

  async listCodes(companyId: string): Promise<string[]> {
    const rows = await this.client.employee.findMany({
      where: { companyId },
      select: { employeeCode: true },
    });
    return rows.map((row) => row.employeeCode);
  }

  create(companyId: string, input: EmployeeInput): Promise<EmployeeRecord> {
    return this.client.employee.create({
      data: { companyId, ...input },
      select: employeeSelect,
    });
  }

  async update(
    id: string,
    companyId: string,
    input: Omit<EmployeeInput, "employeeCode">,
  ): Promise<EmployeeRecord> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Employee");
    return this.client.employee.update({
      where: { id },
      data: input,
      select: employeeSelect,
    });
  }

  async setStatus(
    id: string,
    companyId: string,
    status: EmploymentStatus,
  ): Promise<EmployeeRecord> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Employee");
    return this.client.employee.update({
      where: { id },
      data: { status },
      select: employeeSelect,
    });
  }

  async linkUser(
    id: string,
    companyId: string,
    userId: string,
  ): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Employee");
    await this.client.employee.update({
      where: { id },
      data: { userId },
    });
  }
}

export class PrismaDepartmentRepository implements DepartmentStore {
  constructor(private readonly client: DbClient) {}

  countByCompany(companyId: string): Promise<number> {
    return this.client.department.count({ where: { companyId } });
  }

  async listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<DepartmentRecord>> {
    const where = { companyId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.department.findMany({
          where,
          select: {
            id: true,
            name: true,
            _count: { select: { employees: true, positions: true } },
          },
          orderBy: { name: "asc" },
          skip,
          take,
        });
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          employeeCount: row._count.employees,
          positionCount: row._count.positions,
        }));
      },
      () => this.client.department.count({ where }),
      pagination,
    );
  }

  findById(
    id: string,
    companyId: string,
  ): Promise<{ id: string; name: string } | null> {
    return this.client.department.findFirst({
      where: { id, companyId },
      select: { id: true, name: true },
    });
  }

  findByName(
    companyId: string,
    name: string,
  ): Promise<{ id: string } | null> {
    return this.client.department.findFirst({
      where: { companyId, name },
      select: { id: true },
    });
  }

  create(
    companyId: string,
    name: string,
  ): Promise<{ id: string; name: string }> {
    return this.client.department.create({
      data: { companyId, name },
      select: { id: true, name: true },
    });
  }

  async update(
    id: string,
    companyId: string,
    name: string,
  ): Promise<{ id: string; name: string }> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Department");
    return this.client.department.update({
      where: { id },
      data: { name },
      select: { id: true, name: true },
    });
  }

  async delete(id: string, companyId: string): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Department");
    await this.client.department.delete({ where: { id } });
  }
}

export class PrismaPositionRepository implements PositionStore {
  constructor(private readonly client: DbClient) {}

  async listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PositionRecord>> {
    const where = { companyId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.position.findMany({
          where,
          select: {
            id: true,
            name: true,
            departmentId: true,
            department: { select: { name: true } },
            _count: { select: { employees: true } },
          },
          orderBy: { name: "asc" },
          skip,
          take,
        });
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          departmentId: row.departmentId,
          departmentName: row.department?.name ?? null,
          employeeCount: row._count.employees,
        }));
      },
      () => this.client.position.count({ where }),
      pagination,
    );
  }

  findById(
    id: string,
    companyId: string,
  ): Promise<{ id: string; name: string; departmentId: string | null } | null> {
    return this.client.position.findFirst({
      where: { id, companyId },
      select: { id: true, name: true, departmentId: true },
    });
  }

  findByName(
    companyId: string,
    name: string,
  ): Promise<{ id: string } | null> {
    return this.client.position.findFirst({
      where: { companyId, name },
      select: { id: true },
    });
  }

  create(
    companyId: string,
    name: string,
    departmentId: string | null,
  ): Promise<{ id: string; name: string }> {
    return this.client.position.create({
      data: { companyId, name, departmentId },
      select: { id: true, name: true },
    });
  }

  async update(
    id: string,
    companyId: string,
    name: string,
    departmentId: string | null,
  ): Promise<{ id: string; name: string }> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Position");
    return this.client.position.update({
      where: { id },
      data: { name, departmentId },
      select: { id: true, name: true },
    });
  }

  async delete(id: string, companyId: string): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Position");
    await this.client.position.delete({ where: { id } });
  }
}

export class PrismaLeaveRequestRepository implements LeaveRequestStore {
  constructor(private readonly client: DbClient) {}

  countPendingByCompany(companyId: string): Promise<number> {
    return this.client.leaveRequest.count({
      where: { companyId, status: "PENDING" },
    });
  }
}

export class PrismaJobPostingRepository implements JobPostingStore {
  constructor(private readonly client: DbClient) {}

  countPublishedByCompany(companyId: string): Promise<number> {
    return this.client.jobPosting.count({
      where: {
        companyId,
        status: "PUBLISHED",
        OR: [{ closesAt: null }, { closesAt: { gt: new Date() } }],
      },
    });
  }

  async listPublished(
    pagination?: PaginationOptions,
  ): Promise<PageResult<JobPostingRecord>> {
    const where = {
      status: "PUBLISHED" as const,
      OR: [{ closesAt: null }, { closesAt: { gt: new Date() } }],
    };
    return pageQuery(
      async (skip, take) => {
        const postings = await this.client.jobPosting.findMany({
          where,
          include: { company: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          skip,
          take,
        });
        return postings.map((posting) => ({
          id: posting.id,
          title: posting.title,
          description: posting.description,
          responsibilities: posting.responsibilities,
          requirements: posting.requirements,
          salaryMin: posting.salaryMin,
          salaryMax: posting.salaryMax,
          closesAt: posting.closesAt,
          companyName: posting.company.name,
        }));
      },
      () => this.client.jobPosting.count({ where }),
      pagination,
    );
  }

  async findPublishedById(id: string): Promise<PublishedPosting | null> {
    const posting = await this.client.jobPosting.findFirst({
      where: {
        id,
        status: "PUBLISHED",
        OR: [{ closesAt: null }, { closesAt: { gt: new Date() } }],
      },
      include: { company: { select: { name: true } } },
    });
    return posting
      ? {
          id: posting.id,
          companyId: posting.companyId,
          title: posting.title,
          description: posting.description,
          responsibilities: posting.responsibilities,
          requirements: posting.requirements,
          salaryMin: posting.salaryMin,
          salaryMax: posting.salaryMax,
          closesAt: posting.closesAt,
          companyName: posting.company.name,
        }
      : null;
  }

  async listByCompany(
    companyId: string,
    filters: JobPostingFilters = {},
  ): Promise<PageResult<JobPostingDetails>> {
    const where = {
      companyId,
      ...(filters.status ? { status: filters.status } : {}),
    };
    return pageQuery(
      async (skip, take) => {
        const postings = await this.client.jobPosting.findMany({
          where,
          include: { _count: { select: { applicants: true } } },
          orderBy: { createdAt: "desc" },
          skip,
          take,
        });
        return postings.map((posting) => toJobPostingDetails(posting));
      },
      () => this.client.jobPosting.count({ where }),
      { page: filters.page, pageSize: filters.pageSize },
    );
  }

  async findById(
    id: string,
    companyId: string,
  ): Promise<JobPostingDetails | null> {
    const posting = await this.client.jobPosting.findFirst({
      where: { id, companyId },
      include: { _count: { select: { applicants: true } } },
    });
    return posting ? toJobPostingDetails(posting) : null;
  }

  async create(
    companyId: string,
    input: JobPostingInput,
  ): Promise<JobPostingDetails> {
    const posting = await this.client.jobPosting.create({
      data: { companyId, ...input },
      include: { _count: { select: { applicants: true } } },
    });
    return toJobPostingDetails(posting);
  }

  async update(
    id: string,
    companyId: string,
    input: JobPostingInput,
  ): Promise<JobPostingDetails> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("JobPosting");
    const posting = await this.client.jobPosting.update({
      where: { id },
      data: { ...input },
      include: { _count: { select: { applicants: true } } },
    });
    return toJobPostingDetails(posting);
  }

  // Postings past their closing date that are not closed yet. A
  // posting that failed to close on a previous purge run stays
  // PUBLISHED, so it is returned again until it closes.
  async listExpired(
    companyId: string,
    now: Date,
  ): Promise<ExpiredPosting[]> {
    const postings = await this.client.jobPosting.findMany({
      where: {
        companyId,
        status: { not: "CLOSED" },
        closesAt: { lt: now },
      },
      include: {
        applicants: { select: { id: true, cvKey: true } },
      },
    });
    return postings.map((posting) => ({
      id: posting.id,
      companyId: posting.companyId,
      applicants: posting.applicants,
    }));
  }

  async close(id: string, companyId: string): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("JobPosting");
    await this.client.jobPosting.update({
      where: { id },
      data: { status: "CLOSED" },
    });
  }
}

type JobPostingDetailsRow = {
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
  createdAt: Date;
  _count: { applicants: number };
};

function toJobPostingDetails(row: JobPostingDetailsRow): JobPostingDetails {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    responsibilities: row.responsibilities,
    requirements: row.requirements,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    closesAt: row.closesAt,
    status: row.status,
    isDemo: row.isDemo,
    applicantCount: row._count.applicants,
    createdAt: row.createdAt,
  };
}

const applicantSelect = {
  id: true,
  fullName: true,
  email: true,
  stageId: true,
  notes: true,
  cvKey: true,
  cvSize: true,
  createdAt: true,
  stage: { select: { name: true } },
  jobPosting: { select: { id: true, title: true } },
} as const;

type ApplicantRow = {
  id: string;
  fullName: string;
  email: string;
  stageId: string;
  notes: string | null;
  cvKey: string | null;
  cvSize: number | null;
  createdAt: Date;
  stage: { name: string };
  jobPosting: { id: string; title: string };
};

function toApplicantRecord(row: ApplicantRow): ApplicantRecord {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    stageId: row.stageId,
    stageName: row.stage.name,
    notes: row.notes,
    cvKey: row.cvKey,
    cvSize: row.cvSize,
    createdAt: row.createdAt,
  };
}

function toApplicantDetails(row: ApplicantRow): ApplicantDetails {
  return {
    ...toApplicantRecord(row),
    jobPostingId: row.jobPosting.id,
    jobPostingTitle: row.jobPosting.title,
  };
}

export class PrismaApplicationStageRepository
  implements ApplicationStageStore
{
  constructor(private readonly client: DbClient) {}

  listByCompany(companyId: string): Promise<ApplicationStageRecord[]> {
    return this.client.applicationStage.findMany({
      where: { companyId },
      select: { id: true, name: true, order: true },
      orderBy: { order: "asc" },
    });
  }

  findById(
    id: string,
    companyId: string,
  ): Promise<ApplicationStageRecord | null> {
    return this.client.applicationStage.findFirst({
      where: { id, companyId },
      select: { id: true, name: true, order: true },
    });
  }

  findByName(
    companyId: string,
    name: string,
  ): Promise<ApplicationStageRecord | null> {
    return this.client.applicationStage.findFirst({
      where: { companyId, name },
      select: { id: true, name: true, order: true },
    });
  }

  async create(
    companyId: string,
    input: { name: string; order: number },
  ): Promise<ApplicationStageRecord> {
    return this.client.applicationStage.create({
      data: { companyId, ...input },
      select: { id: true, name: true, order: true },
    });
  }
}

export class PrismaApplicantRepository implements ApplicantStore {
  constructor(private readonly client: DbClient) {}

  async listByPosting(
    jobPostingId: string,
    companyId: string,
    options?: ApplicantListOptions,
  ): Promise<PageResult<ApplicantRecord>> {
    const where = {
      jobPostingId,
      companyId,
      stageId: options?.stageId,
    };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.applicant.findMany({
          where,
          select: applicantSelect,
          orderBy: { createdAt: "asc" },
          skip,
          take,
        });
        return rows.map(toApplicantRecord);
      },
      () => this.client.applicant.count({ where }),
      { page: options?.page, pageSize: options?.pageSize },
    );
  }

  async findById(
    id: string,
    companyId: string,
  ): Promise<ApplicantDetails | null> {
    const row = await this.client.applicant.findFirst({
      where: { id, companyId },
      select: applicantSelect,
    });
    return row ? toApplicantDetails(row) : null;
  }

  async findByPostingAndEmail(
    jobPostingId: string,
    email: string,
    companyId: string,
  ): Promise<{ id: string } | null> {
    return this.client.applicant.findFirst({
      where: { jobPostingId, email, companyId },
      select: { id: true },
    });
  }

  async create(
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
  ): Promise<ApplicantRecord> {
    const row = await this.client.applicant.create({
      data: { companyId, jobPostingId, ...input },
      select: applicantSelect,
    });
    return toApplicantRecord(row);
  }

  async updateStage(
    id: string,
    companyId: string,
    stageId: string,
  ): Promise<ApplicantDetails> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Applicant");
    const row = await this.client.applicant.update({
      where: { id },
      data: { stageId },
      select: applicantSelect,
    });
    return toApplicantDetails(row);
  }

  async clearCv(id: string, companyId: string): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("Applicant");
    await this.client.applicant.update({
      where: { id },
      data: { cvKey: null, cvSize: null },
    });
  }

  async listCvKeys(): Promise<string[]> {
    const rows = await this.client.applicant.findMany({
      where: { cvKey: { not: null } },
      select: { cvKey: true },
    });
    return rows.map((row) => row.cvKey as string);
  }
}

export class PrismaAuditLogRepository
  implements AuditLogWriter, AuditLogReader
{
  constructor(private readonly client: DbClient) {}

  async write(entry: AuditEntry): Promise<void> {
    await this.client.auditLog.create({
      data: {
        actorId: entry.actorId,
        companyId: entry.companyId ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        before: entry.before ?? undefined,
        after: entry.after ?? undefined,
      },
    });
  }

  // Keeps the newest `keep` entries (newest first, id as the
  // tie-break for rows created in the same millisecond) and
  // deletes the rest. Entries without a company are never
  // purged: the cap is per company.
  async purgeBeyondLimit(
    companyId: string,
    keep: number,
  ): Promise<number> {
    const total = await this.client.auditLog.count({
      where: { companyId },
    });
    if (total <= keep) return 0;
    const kept = await this.client.auditLog.findMany({
      where: { companyId },
      select: { id: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: keep,
    });
    const result = await this.client.auditLog.deleteMany({
      where: {
        companyId,
        id: { notIn: kept.map((row) => row.id) },
      },
    });
    return result.count;
  }

  async listByEntity(
    entity: string,
    entityId: string,
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<AuditHistoryEntry>> {
    const where = { entity, entityId, companyId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.auditLog.findMany({
          where,
          select: {
            actorId: true,
            action: true,
            before: true,
            after: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          skip,
          take,
        });
        return rows.map((row) => ({
          actorId: row.actorId,
          action: row.action,
          before: (row.before as AuditHistoryEntry["before"]) ?? null,
          after: (row.after as AuditHistoryEntry["after"]) ?? null,
          createdAt: row.createdAt,
        }));
      },
      () => this.client.auditLog.count({ where }),
      pagination,
    );
  }

  async listByCompany(
    companyId: string,
    options: { limit?: number; page?: number; pageSize?: number },
  ): Promise<PageResult<CompanyAuditEntry>> {
    const where = { companyId };
    const select = {
      actorId: true,
      action: true,
      entity: true,
      entityId: true,
      before: true,
      after: true,
      createdAt: true,
    };
    const orderBy = [{ createdAt: "desc" }, { id: "desc" }] as const;
    const toEntry = (row: {
      actorId: string;
      action: string;
      entity: string;
      entityId: string;
      before: unknown;
      after: unknown;
      createdAt: Date;
    }): CompanyAuditEntry => ({
      actorId: row.actorId,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId,
      before: (row.before as CompanyAuditEntry["before"]) ?? null,
      after: (row.after as CompanyAuditEntry["after"]) ?? null,
      createdAt: row.createdAt,
    });
    // A limit without a page is the export and the preview: the
    // newest N entries, no paging involved.
    if (options.page === undefined) {
      const rows = await this.client.auditLog.findMany({
        where,
        select,
        orderBy: [...orderBy],
        take: options.limit,
      });
      const items = rows.map(toEntry);
      return { items, total: items.length, page: 1 };
    }
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.auditLog.findMany({
          where,
          select,
          orderBy: [...orderBy],
          skip,
          take,
        });
        return rows.map(toEntry);
      },
      () => this.client.auditLog.count({ where }),
      options,
    );
  }
}

export class PrismaErrorLogRepository
  implements ErrorLogWriter, ErrorLogReader
{
  constructor(private readonly client: DbClient) {}

  async write(entry: NewErrorLogEntry): Promise<ErrorLogEntry> {
    const row = await this.client.errorLog.create({
      data: {
        companyId: entry.companyId,
        actorId: entry.actorId,
        code: entry.code,
        message: entry.message,
        stack: entry.stack,
        context: entry.context,
        digest: entry.digest,
      },
    });
    return toErrorLogEntry(row);
  }

  // Keeps the newest `keep` entries (newest first, id as the
  // tie-break for rows created in the same millisecond) and
  // deletes the rest.
  async purgeBeyondLimit(
    companyId: string,
    keep: number,
  ): Promise<number> {
    const total = await this.client.errorLog.count({
      where: { companyId },
    });
    if (total <= keep) return 0;
    const kept = await this.client.errorLog.findMany({
      where: { companyId },
      select: { id: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: keep,
    });
    const result = await this.client.errorLog.deleteMany({
      where: {
        companyId,
        id: { notIn: kept.map((row) => row.id) },
      },
    });
    return result.count;
  }

  async listByCompany(
    companyId: string,
    options: { limit?: number; page?: number; pageSize?: number },
  ): Promise<PageResult<ErrorLogEntry>> {
    const where = { companyId };
    const select = {
      id: true,
      companyId: true,
      code: true,
      actorId: true,
      message: true,
      stack: true,
      context: true,
      digest: true,
      createdAt: true,
    };
    const orderBy = [{ createdAt: "desc" }, { id: "desc" }] as const;
    // A limit without a page is the export and the preview: the
    // newest N entries, no paging involved.
    if (options.page === undefined) {
      const rows = await this.client.errorLog.findMany({
        where,
        select,
        orderBy: [...orderBy],
        take: options.limit,
      });
      const items = rows.map(toErrorLogEntry);
      return { items, total: items.length, page: 1 };
    }
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.errorLog.findMany({
          where,
          select,
          orderBy: [...orderBy],
          skip,
          take,
        });
        return rows.map(toErrorLogEntry);
      },
      () => this.client.errorLog.count({ where }),
      options,
    );
  }

  async findRecentByDigest(
    companyId: string,
    digest: string,
    since: Date,
  ): Promise<ErrorLogEntry | null> {
    const row = await this.client.errorLog.findFirst({
      where: { companyId, digest, createdAt: { gte: since } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return row ? toErrorLogEntry(row) : null;
  }
}

function toErrorLogEntry(row: {
  id: string;
  companyId: string;
  code: string;
  actorId: string | null;
  message: string;
  stack: string | null;
  context: string;
  digest: string | null;
  createdAt: Date;
}): ErrorLogEntry {
  return {
    id: row.id,
    companyId: row.companyId,
    code: row.code,
    actorId: row.actorId,
    message: row.message,
    stack: row.stack,
    context: row.context,
    digest: row.digest,
    createdAt: row.createdAt,
  };
}

const leaveRequestSelect = {
  id: true,
  employeeId: true,
  leaveTypeId: true,
  startDate: true,
  endDate: true,
  reason: true,
  status: true,
  approvedById: true,
  recordedById: true,
  recordedAt: true,
  createdAt: true,
  updatedAt: true,
  employee: { select: { employeeCode: true, fullName: true } },
  leaveType: { select: { name: true } },
} as const;

type LeaveRequestRow = {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  startDate: Date;
  endDate: Date;
  reason: string | null;
  status: LeaveStatus;
  approvedById: string | null;
  recordedById: string | null;
  recordedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  employee: { employeeCode: string; fullName: string };
  leaveType: { name: string };
};

function toLeaveRequestRecord(row: LeaveRequestRow): LeaveRequestRecord {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeCode: row.employee.employeeCode,
    employeeName: row.employee.fullName,
    leaveTypeId: row.leaveTypeId,
    leaveTypeName: row.leaveType.name,
    startDate: row.startDate,
    endDate: row.endDate,
    reason: row.reason,
    status: row.status,
    approvedById: row.approvedById,
    recordedById: row.recordedById,
    recordedAt: row.recordedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaLeaveRepository implements LeaveStore {
  constructor(private readonly client: DbClient) {}

  async listByCompany(
    companyId: string,
    filters: LeaveFilters,
  ): Promise<PageResult<LeaveRequestRecord>> {
    const where = {
      companyId,
      status: filters.status,
      employeeId: filters.employeeId,
    };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.leaveRequest.findMany({
          where,
          select: leaveRequestSelect,
          orderBy: { startDate: "desc" },
          skip,
          take,
        });
        return rows.map(toLeaveRequestRecord);
      },
      () => this.client.leaveRequest.count({ where }),
      { page: filters.page, pageSize: filters.pageSize },
    );
  }

  async listInRange(
    companyId: string,
    start: Date,
    end: Date,
  ): Promise<LeaveRequestRecord[]> {
    const rows = await this.client.leaveRequest.findMany({
      where: {
        companyId,
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: leaveRequestSelect,
      orderBy: { startDate: "desc" },
    });
    return rows.map(toLeaveRequestRecord);
  }

  async listByEmployee(
    companyId: string,
    employeeId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<LeaveRequestRecord>> {
    const where = { companyId, employeeId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.leaveRequest.findMany({
          where,
          select: leaveRequestSelect,
          orderBy: { startDate: "desc" },
          skip,
          take,
        });
        return rows.map(toLeaveRequestRecord);
      },
      () => this.client.leaveRequest.count({ where }),
      pagination,
    );
  }

  async findById(
    id: string,
    companyId: string,
  ): Promise<LeaveRequestRecord | null> {
    const row = await this.client.leaveRequest.findFirst({
      where: { id, companyId },
      select: leaveRequestSelect,
    });
    return row ? toLeaveRequestRecord(row) : null;
  }

  async create(
    companyId: string,
    input: LeaveRequestInput,
  ): Promise<LeaveRequestRecord> {
    const row = await this.client.leaveRequest.create({
      data: { companyId, ...input },
      select: leaveRequestSelect,
    });
    return toLeaveRequestRecord(row);
  }

  async decide(
    id: string,
    companyId: string,
    status: LeaveStatus,
    approvedById: string,
  ): Promise<LeaveRequestRecord> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("LeaveRequest");
    const row = await this.client.leaveRequest.update({
      where: { id },
      data: { status, approvedById },
      select: leaveRequestSelect,
    });
    return toLeaveRequestRecord(row);
  }

  // Cancelling keeps the record: the request stays visible as
  // CANCELLED, so the history and the audit trail stay complete.
  async cancel(
    id: string,
    companyId: string,
  ): Promise<LeaveRequestRecord> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("LeaveRequest");
    const row = await this.client.leaveRequest.update({
      where: { id },
      data: { status: "CANCELLED" },
      select: leaveRequestSelect,
    });
    return toLeaveRequestRecord(row);
  }
}

export class PrismaLeaveTypeRepository implements LeaveTypeStore {
  constructor(private readonly client: DbClient) {}

  async listByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<LeaveTypeRecord>> {
    const where = { companyId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.leaveType.findMany({
          where,
          select: {
            id: true,
            name: true,
            defaultDays: true,
            _count: { select: { requests: true } },
          },
          orderBy: { name: "asc" },
          skip,
          take,
        });
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          defaultDays: row.defaultDays,
          requestCount: row._count.requests,
        }));
      },
      () => this.client.leaveType.count({ where }),
      pagination,
    );
  }

  findById(
    id: string,
    companyId: string,
  ): Promise<LeaveTypeDetails | null> {
    return this.client.leaveType.findFirst({
      where: { id, companyId },
      select: { id: true, name: true, defaultDays: true },
    });
  }

  findByName(
    companyId: string,
    name: string,
  ): Promise<{ id: string } | null> {
    return this.client.leaveType.findFirst({
      where: { companyId, name },
      select: { id: true },
    });
  }

  create(
    companyId: string,
    name: string,
    defaultDays: number,
  ): Promise<LeaveTypeDetails> {
    return this.client.leaveType.create({
      data: { companyId, name, defaultDays },
      select: { id: true, name: true, defaultDays: true },
    });
  }

  async update(
    id: string,
    companyId: string,
    name: string,
    defaultDays: number,
  ): Promise<LeaveTypeDetails> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("LeaveType");
    return this.client.leaveType.update({
      where: { id },
      data: { name, defaultDays },
      select: { id: true, name: true, defaultDays: true },
    });
  }

  async delete(id: string, companyId: string): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("LeaveType");
    await this.client.leaveType.delete({ where: { id } });
  }
}

const attendanceSelect = {
  id: true,
  employeeId: true,
  checkedInAt: true,
  checkedOutAt: true,
  method: true,
  lat: true,
  lng: true,
  accuracy: true,
  employee: { select: { employeeCode: true, fullName: true } },
} as const;

type AttendanceRow = {
  id: string;
  employeeId: string;
  checkedInAt: Date;
  checkedOutAt: Date | null;
  method: "WEB" | "GPS";
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  employee: { employeeCode: string; fullName: string };
};

function toAttendanceRecord(row: AttendanceRow): AttendanceRecord {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeCode: row.employee.employeeCode,
    employeeName: row.employee.fullName,
    checkedInAt: row.checkedInAt,
    checkedOutAt: row.checkedOutAt,
    method: row.method,
    lat: row.lat,
    lng: row.lng,
    accuracy: row.accuracy,
  };
}

export class PrismaAttendanceRepository implements AttendanceStore {
  constructor(private readonly client: DbClient) {}

  async listByDay(
    companyId: string,
    start: Date,
    end: Date,
    options?: AttendanceListOptions,
  ): Promise<PageResult<AttendanceRecord>> {
    const where = {
      companyId,
      checkedInAt: { gte: start, lt: end },
      ...(options?.employeeIds
        ? { employeeId: { in: options.employeeIds } }
        : {}),
    };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.attendanceRecord.findMany({
          where,
          select: attendanceSelect,
          orderBy: { checkedInAt: "asc" },
          skip,
          take,
        });
        return rows.map(toAttendanceRecord);
      },
      () => this.client.attendanceRecord.count({ where }),
      { page: options?.page, pageSize: options?.pageSize },
    );
  }

  async listCheckInsByRange(
    companyId: string,
    start: Date,
    end: Date,
  ): Promise<{ employeeId: string; checkedInAt: Date }[]> {
    return this.client.attendanceRecord.findMany({
      where: {
        companyId,
        checkedInAt: { gte: start, lt: end },
      },
      select: { employeeId: true, checkedInAt: true },
      orderBy: { checkedInAt: "asc" },
    });
  }

  async listByEmployee(
    companyId: string,
    employeeId: string,
    start: Date,
    end: Date,
  ): Promise<AttendanceRecord[]> {
    const rows = await this.client.attendanceRecord.findMany({
      where: {
        companyId,
        employeeId,
        checkedInAt: { gte: start, lt: end },
      },
      select: attendanceSelect,
      orderBy: { checkedInAt: "desc" },
    });
    return rows.map(toAttendanceRecord);
  }

  async findOpen(
    companyId: string,
    employeeId: string,
    start: Date,
    end: Date,
  ): Promise<AttendanceRecord | null> {
    const row = await this.client.attendanceRecord.findFirst({
      where: {
        companyId,
        employeeId,
        checkedInAt: { gte: start, lt: end },
        checkedOutAt: null,
      },
      select: attendanceSelect,
      orderBy: { checkedInAt: "desc" },
    });
    return row ? toAttendanceRecord(row) : null;
  }

  async findById(
    id: string,
    companyId: string,
  ): Promise<AttendanceRecord | null> {
    const row = await this.client.attendanceRecord.findFirst({
      where: { id, companyId },
      select: attendanceSelect,
    });
    return row ? toAttendanceRecord(row) : null;
  }

  async create(
    companyId: string,
    input: AttendanceInput,
  ): Promise<AttendanceRecord> {
    const row = await this.client.attendanceRecord.create({
      data: { companyId, ...input },
      select: attendanceSelect,
    });
    return toAttendanceRecord(row);
  }

  async update(
    id: string,
    companyId: string,
    input: { checkedInAt: Date; checkedOutAt: Date | null },
  ): Promise<AttendanceRecord> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("AttendanceRecord");
    const row = await this.client.attendanceRecord.update({
      where: { id },
      data: input,
      select: attendanceSelect,
    });
    return toAttendanceRecord(row);
  }

  async delete(id: string, companyId: string): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("AttendanceRecord");
    await this.client.attendanceRecord.delete({ where: { id } });
  }
}

export class PrismaCompanyRepository implements CompanyStore {
  constructor(private readonly client: DbClient) {}

  async listIds(): Promise<string[]> {
    const rows = await this.client.company.findMany({
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  findById(companyId: string): Promise<CompanyRecord | null> {
    return this.client.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        employeeCodePrefix: true,
        officeLat: true,
        officeLng: true,
        officeRadiusM: true,
      },
    });
  }

  async create(input: {
    id: string;
    name: string;
    employeeCodePrefix: string;
    timezone: string | null;
  }): Promise<CompanyRecord> {
    const created = await this.client.company.create({
      data: {
        id: input.id,
        name: input.name,
        employeeCodePrefix: input.employeeCodePrefix,
        settings:
          input.timezone === null
            ? Prisma.JsonNull
            : { timezone: input.timezone },
      },
      select: {
        id: true,
        name: true,
        employeeCodePrefix: true,
        officeLat: true,
        officeLng: true,
        officeRadiusM: true,
      },
    });
    return created;
  }

  findOffice(companyId: string): Promise<OfficeLocation | null> {
    return this.client.company.findUnique({
      where: { id: companyId },
      select: { officeLat: true, officeLng: true, officeRadiusM: true },
    });
  }

  // The timezone lives under Company.settings.timezone, next to
  // the payroll formula, so it needs no schema change.
  private static timezoneFromSettings(
    settings: unknown,
  ): string | null {
    if (typeof settings !== "object" || settings === null) return null;
    const timezone = (settings as Record<string, unknown>).timezone;
    return typeof timezone === "string" ? timezone : null;
  }

  async findProfile(companyId: string): Promise<CompanyProfile | null> {
    const row = await this.client.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        employeeCodePrefix: true,
        settings: true,
        officeLat: true,
        officeLng: true,
        officeRadiusM: true,
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      employeeCodePrefix: row.employeeCodePrefix,
      timezone: PrismaCompanyRepository.timezoneFromSettings(row.settings),
      officeLat: row.officeLat,
      officeLng: row.officeLng,
      officeRadiusM: row.officeRadiusM,
    };
  }

  async findTimezone(companyId: string): Promise<string | null> {
    const row = await this.client.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });
    if (!row) return null;
    return PrismaCompanyRepository.timezoneFromSettings(row.settings);
  }

  async updateProfile(
    companyId: string,
    input: CompanyProfileInput,
  ): Promise<void> {
    const row = await this.client.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });
    if (!row) throw new RecordNotFoundError("Company");
    const current =
      typeof row.settings === "object" && row.settings !== null
        ? { ...(row.settings as Record<string, unknown>) }
        : {};
    if (input.timezone) current.timezone = input.timezone;
    else delete current.timezone;
    await this.client.company.update({
      where: { id: companyId },
      data: {
        name: input.name,
        employeeCodePrefix: input.employeeCodePrefix,
        officeLat: input.officeLat,
        officeLng: input.officeLng,
        officeRadiusM: input.officeRadiusM,
        settings: current as Prisma.InputJsonValue,
      },
    });
  }

  // Payroll settings live under Company.settings.payroll, merged
  // over the defaults, so a company that never opened the
  // settings page still pays on the standard formula.
  async findPayrollSettings(companyId: string): Promise<PayrollSettings> {
    const row = await this.client.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });
    const settings =
      typeof row?.settings === "object" && row.settings !== null
        ? (row.settings as Record<string, unknown>).payroll
        : null;
    return resolvePayrollSettings(settings);
  }

  async updatePayrollSettings(
    companyId: string,
    settings: PayrollSettings,
  ): Promise<void> {
    const row = await this.client.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });
    if (!row) throw new RecordNotFoundError("Company");
    const current =
      typeof row.settings === "object" && row.settings !== null
        ? (row.settings as Record<string, unknown>)
        : {};
    await this.client.company.update({
      where: { id: companyId },
      data: {
        settings: {
          ...current,
          payroll: settings,
        } as Prisma.InputJsonValue,
      },
    });
  }
}

const salarySelect = {
  employeeId: true,
  baseSalary: true,
  allowances: true,
  effectiveFrom: true,
  employee: { select: { employeeCode: true, fullName: true } },
} as const;

type SalaryRow = {
  employeeId: string;
  baseSalary: number;
  allowances: unknown;
  effectiveFrom: Date;
  employee: { employeeCode: string; fullName: string };
};

function toSalaryRecord(row: SalaryRow): SalaryRecord {
  return {
    employeeId: row.employeeId,
    employeeCode: row.employee.employeeCode,
    employeeName: row.employee.fullName,
    baseSalary: row.baseSalary,
    allowances: Array.isArray(row.allowances)
      ? (row.allowances as AllowanceInput[])
      : [],
    effectiveFrom: row.effectiveFrom,
  };
}

export class PrismaSalaryRepository implements SalaryStore {
  constructor(private readonly client: DbClient) {}

  async listByCompany(companyId: string): Promise<SalaryRecord[]> {
    const rows = await this.client.employeeSalary.findMany({
      where: { companyId },
      select: salarySelect,
      orderBy: { employee: { employeeCode: "asc" } },
    });
    return rows.map(toSalaryRecord);
  }

  async listByEmployees(
    companyId: string,
    employeeIds: string[],
  ): Promise<SalaryRecord[]> {
    const rows = await this.client.employeeSalary.findMany({
      where: { companyId, employeeId: { in: employeeIds } },
      select: salarySelect,
      orderBy: { employee: { employeeCode: "asc" } },
    });
    return rows.map(toSalaryRecord);
  }

  async findByEmployee(
    employeeId: string,
    companyId: string,
  ): Promise<SalaryRecord | null> {
    const row = await this.client.employeeSalary.findFirst({
      where: { employeeId, companyId },
      select: salarySelect,
    });
    return row ? toSalaryRecord(row) : null;
  }

  async upsert(
    employeeId: string,
    companyId: string,
    input: SalaryInput,
  ): Promise<SalaryRecord> {
    const employee = await this.client.employee.findFirst({
      where: { id: employeeId, companyId },
      select: { id: true },
    });
    if (!employee) throw new RecordNotFoundError("Employee");
    const row = await this.client.employeeSalary.upsert({
      where: { employeeId },
      update: {
        baseSalary: input.baseSalary,
        allowances: input.allowances as Prisma.InputJsonValue,
        effectiveFrom: input.effectiveFrom,
      },
      create: {
        companyId,
        employeeId,
        baseSalary: input.baseSalary,
        allowances: input.allowances as Prisma.InputJsonValue,
        effectiveFrom: input.effectiveFrom,
      },
      select: salarySelect,
    });
    return toSalaryRecord(row);
  }
}

const payrollRunSelect = {
  id: true,
  period: true,
  status: true,
  totalGross: true,
  totalDeductions: true,
  totalNet: true,
  finalizedById: true,
  finalizedAt: true,
  createdAt: true,
  _count: { select: { payslips: true } },
} as const;

type PayrollRunRow = {
  id: string;
  period: string;
  status: PayrollStatus;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  finalizedById: string | null;
  finalizedAt: Date | null;
  createdAt: Date;
  _count: { payslips: number };
};

function toPayrollRunRecord(row: PayrollRunRow): PayrollRunRecord {
  return {
    id: row.id,
    period: row.period,
    status: row.status,
    totalGross: row.totalGross,
    totalDeductions: row.totalDeductions,
    totalNet: row.totalNet,
    payslipCount: row._count.payslips,
    finalizedById: row.finalizedById,
    finalizedAt: row.finalizedAt,
    createdAt: row.createdAt,
  };
}

const payslipSelect = {
  id: true,
  payrollRunId: true,
  gross: true,
  pph21: true,
  bpjsKesehatan: true,
  bpjsKetenagakerjaan: true,
  net: true,
  breakdown: true,
  createdAt: true,
  payrollRun: { select: { period: true, status: true } },
  employee: { select: { id: true, employeeCode: true, fullName: true } },
} as const;

type PayslipRow = {
  id: string;
  payrollRunId: string;
  gross: number;
  pph21: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  net: number;
  breakdown: unknown;
  createdAt: Date;
  payrollRun: { period: string; status: PayrollStatus };
  employee: { id: string; employeeCode: string; fullName: string };
};

function toPayslipRecord(row: PayslipRow): PayslipRecord {
  return {
    id: row.id,
    payrollRunId: row.payrollRunId,
    period: row.payrollRun.period,
    runStatus: row.payrollRun.status,
    employeeId: row.employee.id,
    employeeCode: row.employee.employeeCode,
    employeeName: row.employee.fullName,
    gross: row.gross,
    pph21: row.pph21,
    bpjsKesehatan: row.bpjsKesehatan,
    bpjsKetenagakerjaan: row.bpjsKetenagakerjaan,
    net: row.net,
    breakdown: row.breakdown as PayslipBreakdown,
    createdAt: row.createdAt,
  };
}

export class PrismaPayrollRepository implements PayrollStore {
  constructor(private readonly client: DbClient) {}

  async listRunsByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PayrollRunRecord>> {
    const where = { companyId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.payrollRun.findMany({
          where,
          select: payrollRunSelect,
          orderBy: { period: "desc" },
          skip,
          take,
        });
        return rows.map(toPayrollRunRecord);
      },
      () => this.client.payrollRun.count({ where }),
      pagination,
    );
  }

  async findRunById(
    id: string,
    companyId: string,
  ): Promise<PayrollRunRecord | null> {
    const row = await this.client.payrollRun.findFirst({
      where: { id, companyId },
      select: payrollRunSelect,
    });
    return row ? toPayrollRunRecord(row) : null;
  }

  async findRunByPeriod(
    companyId: string,
    period: string,
  ): Promise<PayrollRunRecord | null> {
    const row = await this.client.payrollRun.findFirst({
      where: { companyId, period },
      select: payrollRunSelect,
    });
    return row ? toPayrollRunRecord(row) : null;
  }

  // One nested create: a single statement, so the run and its
  // payslips are atomic without a transaction of their own.
  // The caller wraps this with the audit write in a
  // transaction; the caller owns the transaction, never the
  // repository.
  async createRun(
    companyId: string,
    period: string,
    createdById: string,
    payslips: NewPayslip[],
  ): Promise<PayrollRunRecord> {
    const totalGross = payslips.reduce((sum, slip) => sum + slip.gross, 0);
    const totalDeductions = payslips.reduce(
      (sum, slip) =>
        sum + slip.pph21 + slip.bpjsKesehatan + slip.bpjsKetenagakerjaan,
      0,
    );
    const totalNet = payslips.reduce((sum, slip) => sum + slip.net, 0);
    const created = await this.client.payrollRun.create({
      data: {
        companyId,
        period,
        status: "DRAFT",
        totalGross,
        totalDeductions,
        totalNet,
        createdById,
        payslips: {
          create: payslips.map((slip) => ({
            companyId,
            employeeId: slip.employeeId,
            gross: slip.gross,
            pph21: slip.pph21,
            bpjsKesehatan: slip.bpjsKesehatan,
            bpjsKetenagakerjaan: slip.bpjsKetenagakerjaan,
            net: slip.net,
            breakdown: slip.breakdown as Prisma.InputJsonValue,
          })),
        },
      },
      select: payrollRunSelect,
    });
    return toPayrollRunRecord(created);
  }

  async finalizeRun(
    id: string,
    companyId: string,
    finalizedById: string,
  ): Promise<PayrollRunRecord> {
    const existing = await this.findRunById(id, companyId);
    if (!existing) throw new RecordNotFoundError("PayrollRun");
    const row = await this.client.payrollRun.update({
      where: { id },
      data: {
        status: "FINALIZED",
        finalizedById,
        finalizedAt: new Date(),
      },
      select: payrollRunSelect,
    });
    return toPayrollRunRecord(row);
  }

  async listPayslipsByRun(
    runId: string,
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PayslipRecord>> {
    const where = { payrollRunId: runId, companyId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.payslip.findMany({
          where,
          select: payslipSelect,
          orderBy: { employee: { employeeCode: "asc" } },
          skip,
          take,
        });
        return rows.map(toPayslipRecord);
      },
      () => this.client.payslip.count({ where }),
      pagination,
    );
  }

  async listPayslipsByEmployee(
    companyId: string,
    employeeId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<PayslipRecord>> {
    const where = { employeeId, companyId };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.payslip.findMany({
          where,
          select: payslipSelect,
          orderBy: { payrollRun: { period: "desc" } },
          skip,
          take,
        });
        return rows.map(toPayslipRecord);
      },
      () => this.client.payslip.count({ where }),
      pagination,
    );
  }

  async findPayslipById(
    id: string,
    companyId: string,
  ): Promise<PayslipRecord | null> {
    const row = await this.client.payslip.findFirst({
      where: { id, companyId },
      select: payslipSelect,
    });
    return row ? toPayslipRecord(row) : null;
  }
}

const proposalSelect = {
  id: true,
  positionId: true,
  proposerId: true,
  proposerRole: true,
  levels: true,
  status: true,
  decidedById: true,
  decidedAt: true,
  createdAt: true,
  position: { select: { name: true } },
  proposer: { select: { name: true, email: true } },
};

type ProposalRow = Prisma.FeatureAccessProposalGetPayload<{
  select: typeof proposalSelect;
}>;

function toProposalRecord(row: ProposalRow): ProposalRecord {
  return {
    id: row.id,
    positionId: row.positionId,
    positionName: row.position.name,
    proposerId: row.proposerId,
    proposerName: row.proposer.name,
    proposerEmail: row.proposer.email,
    proposerRole: row.proposerRole,
    permissions: parsePermissionMap(row.levels, row.proposerRole),
    status: row.status,
    decidedById: row.decidedById,
    decidedAt: row.decidedAt,
    createdAt: row.createdAt,
  };
}

export class PrismaPositionPermissionRepository
  implements PositionPermissionStore
{
  constructor(private readonly client: DbClient) {}

  async listByPosition(
    positionId: string,
    companyId: string,
  ): Promise<PositionPermissionRow[]> {
    const rows = await this.client.positionPermission.findMany({
      where: { companyId, positionId },
      select: { permission: true, granted: true },
      orderBy: { permission: "asc" },
    });
    return rows.map((row) => ({
      permission: row.permission as Permission,
      granted: row.granted,
    }));
  }

  // The caller wraps this in the transaction that also marks
  // the proposal decided and writes the audit rows; the
  // repository never opens a transaction of its own.
  async upsertPermissions(
    companyId: string,
    positionId: string,
    permissions: Record<Permission, boolean>,
  ): Promise<void> {
    await this.client.positionPermission.deleteMany({
      where: { companyId, positionId },
    });
    await this.client.positionPermission.createMany({
      data: ALL_PERMISSIONS.map((permission) => ({
        companyId,
        positionId,
        permission,
        granted: permissions[permission],
      })),
    });
  }
}

export class PrismaFeatureAccessProposalRepository
  implements FeatureAccessProposalStore
{
  constructor(private readonly client: DbClient) {}

  async create(input: {
    companyId: string;
    positionId: string;
    proposerId: string;
    proposerRole: Role;
    permissions: Record<Permission, boolean>;
  }): Promise<ProposalRecord> {
    const row = await this.client.featureAccessProposal.create({
      data: {
        companyId: input.companyId,
        positionId: input.positionId,
        proposerId: input.proposerId,
        proposerRole: input.proposerRole,
        levels: input.permissions,
      },
      select: proposalSelect,
    });
    return toProposalRecord(row);
  }

  async listPendingByCompany(
    companyId: string,
    pagination?: PaginationOptions,
  ): Promise<PageResult<ProposalRecord>> {
    const where = { companyId, status: "PENDING" as const };
    return pageQuery(
      async (skip, take) => {
        const rows = await this.client.featureAccessProposal.findMany({
          where,
          select: proposalSelect,
          orderBy: { createdAt: "asc" },
          skip,
          take,
        });
        return rows.map(toProposalRecord);
      },
      () => this.client.featureAccessProposal.count({ where }),
      pagination,
    );
  }

  async findById(
    id: string,
    companyId: string,
  ): Promise<ProposalRecord | null> {
    const row = await this.client.featureAccessProposal.findFirst({
      where: { id, companyId },
      select: proposalSelect,
    });
    return row ? toProposalRecord(row) : null;
  }

  async decide(
    id: string,
    companyId: string,
    status: ProposalStatus,
    decidedById: string,
  ): Promise<void> {
    const existing = await this.findById(id, companyId);
    if (!existing) throw new RecordNotFoundError("FeatureAccessProposal");
    // The mark is guarded on the status: two approvers racing
    // each other both pass the service's PENDING check, but only
    // the first update lands, and the second sees zero rows.
    const result = await this.client.featureAccessProposal.updateMany({
      where: { id, status: "PENDING" },
      data: { status, decidedById, decidedAt: new Date() },
    });
    if (result.count === 0) throw new ProposalNotPendingError();
  }
}
