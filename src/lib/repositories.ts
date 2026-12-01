import type { Prisma, Role } from "@/generated/client";

export type UserRecord = {
  id: string;
  email: string;
  role: Role;
  companyId: string | null;
  active: boolean;
};

export interface UserLookup {
  findByEmail(email: string): Promise<UserRecord | null>;
}

export type InvitationRecord = {
  id: string;
  email: string;
  expiresAt: Date;
};

export interface InvitationLookup {
  findValidByEmail(email: string): Promise<InvitationRecord | null>;
}

export interface EmployeeStore {
  countByCompany(companyId: string): Promise<number>;
}

export interface DepartmentStore {
  countByCompany(companyId: string): Promise<number>;
}

export interface LeaveRequestStore {
  countPendingByCompany(companyId: string): Promise<number>;
}

export type JobPostingRecord = {
  id: string;
  title: string;
  description: string;
  companyName: string;
};

export interface JobPostingStore {
  countPublishedByCompany(companyId: string): Promise<number>;
  listPublished(): Promise<JobPostingRecord[]>;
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
