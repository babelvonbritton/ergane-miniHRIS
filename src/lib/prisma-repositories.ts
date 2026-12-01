import type { EmploymentStatus, PrismaClient } from "@/generated/client";
import type {
  AttendanceInput,
  AttendanceRecord,
  AttendanceStore,
  AuditEntry,
  AuditLogWriter,
  CompanyRecord,
  CompanyStore,
  DepartmentRecord,
  DepartmentStore,
  EmployeeFilters,
  EmployeeInput,
  EmployeeRecord,
  EmployeeStore,
  InvitationLookup,
  InvitationRecord,
  JobPostingRecord,
  JobPostingStore,
  LeaveRequestStore,
  NewUser,
  OfficeLocation,
  PositionRecord,
  PositionStore,
  UserLookup,
  UserRecord,
} from "./repositories";
import { RecordNotFoundError } from "./repositories";

export class PrismaUserRepository implements UserLookup {
  constructor(private readonly client: PrismaClient) {}

  findByEmail(email: string): Promise<UserRecord | null> {
    return this.client.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        role: true,
        companyId: true,
        active: true,
      },
    });
  }

  async create(input: NewUser): Promise<UserRecord> {
    const created = await this.client.user.create({
      data: {
        email: input.email,
        name: input.name,
        role: input.role,
        companyId: input.companyId,
        active: true,
      },
      select: {
        id: true,
        email: true,
        role: true,
        companyId: true,
        active: true,
      },
    });
    return created;
  }
}

export class PrismaInvitationRepository implements InvitationLookup {
  constructor(private readonly client: PrismaClient) {}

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

  async accept(id: string): Promise<void> {
    await this.client.invitation.update({
      where: { id },
      data: { acceptedAt: new Date() },
    });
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
  constructor(private readonly client: PrismaClient) {}

  countByCompany(companyId: string): Promise<number> {
    return this.client.employee.count({ where: { companyId } });
  }

  listByCompany(
    companyId: string,
    filters: EmployeeFilters,
  ): Promise<EmployeeRecord[]> {
    const query = filters.query?.trim();
    return this.client.employee.findMany({
      where: {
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
      },
      select: employeeSelect,
      orderBy: { fullName: "asc" },
    });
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
  constructor(private readonly client: PrismaClient) {}

  countByCompany(companyId: string): Promise<number> {
    return this.client.department.count({ where: { companyId } });
  }

  async listByCompany(companyId: string): Promise<DepartmentRecord[]> {
    const rows = await this.client.department.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        _count: { select: { employees: true, positions: true } },
      },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      employeeCount: row._count.employees,
      positionCount: row._count.positions,
    }));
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
  constructor(private readonly client: PrismaClient) {}

  async listByCompany(companyId: string): Promise<PositionRecord[]> {
    const rows = await this.client.position.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        departmentId: true,
        department: { select: { name: true } },
        _count: { select: { employees: true } },
      },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      departmentId: row.departmentId,
      departmentName: row.department?.name ?? null,
      employeeCount: row._count.employees,
    }));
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
  constructor(private readonly client: PrismaClient) {}

  countPendingByCompany(companyId: string): Promise<number> {
    return this.client.leaveRequest.count({
      where: { companyId, status: "PENDING" },
    });
  }
}

export class PrismaJobPostingRepository implements JobPostingStore {
  constructor(private readonly client: PrismaClient) {}

  countPublishedByCompany(companyId: string): Promise<number> {
    return this.client.jobPosting.count({
      where: { companyId, status: "PUBLISHED" },
    });
  }

  async listPublished(): Promise<JobPostingRecord[]> {
    const postings = await this.client.jobPosting.findMany({
      where: { status: "PUBLISHED" },
      include: { company: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    return postings.map((posting) => ({
      id: posting.id,
      title: posting.title,
      description: posting.description,
      companyName: posting.company.name,
    }));
  }
}

export class PrismaAuditLogRepository implements AuditLogWriter {
  constructor(private readonly client: PrismaClient) {}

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
  constructor(private readonly client: PrismaClient) {}

  async listByDay(
    companyId: string,
    start: Date,
    end: Date,
  ): Promise<AttendanceRecord[]> {
    const rows = await this.client.attendanceRecord.findMany({
      where: {
        companyId,
        checkedInAt: { gte: start, lt: end },
      },
      select: attendanceSelect,
      orderBy: { checkedInAt: "asc" },
    });
    return rows.map(toAttendanceRecord);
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
  constructor(private readonly client: PrismaClient) {}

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

  findOffice(companyId: string): Promise<OfficeLocation | null> {
    return this.client.company.findUnique({
      where: { id: companyId },
      select: { officeLat: true, officeLng: true, officeRadiusM: true },
    });
  }
}
