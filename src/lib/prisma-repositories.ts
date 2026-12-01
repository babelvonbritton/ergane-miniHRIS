import type { PrismaClient } from "@/generated/client";
import type {
  AuditEntry,
  AuditLogWriter,
  DepartmentStore,
  EmployeeStore,
  InvitationLookup,
  InvitationRecord,
  JobPostingRecord,
  JobPostingStore,
  LeaveRequestStore,
  UserLookup,
  UserRecord,
} from "./repositories";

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
}

export class PrismaInvitationRepository implements InvitationLookup {
  constructor(private readonly client: PrismaClient) {}

  findValidByEmail(email: string): Promise<InvitationRecord | null> {
    return this.client.invitation.findFirst({
      where: { email, expiresAt: { gt: new Date() } },
      select: { id: true, email: true, expiresAt: true },
    });
  }
}

export class PrismaEmployeeRepository implements EmployeeStore {
  constructor(private readonly client: PrismaClient) {}

  countByCompany(companyId: string): Promise<number> {
    return this.client.employee.count({ where: { companyId } });
  }
}

export class PrismaDepartmentRepository implements DepartmentStore {
  constructor(private readonly client: PrismaClient) {}

  countByCompany(companyId: string): Promise<number> {
    return this.client.department.count({ where: { companyId } });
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
