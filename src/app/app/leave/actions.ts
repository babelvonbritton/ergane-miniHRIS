"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { LeaveStatus } from "@/generated/client";
import { requireAccess, requirePermission } from "@/lib/auth-helpers";
import { parseUtcDate } from "@/lib/leave";
import {
  validateLeaveForm,
  validateLeaveTypeForm,
  type LeaveFormValues,
  type LeaveTypeFormValues,
} from "@/lib/leave-validation";
import { logError } from "@/lib/error-log";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAuditLogRepository,
  PrismaEmployeeRepository,
  PrismaErrorLogRepository,
  PrismaLeaveRepository,
  PrismaLeaveTypeRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { RecordNotFoundError } from "@/lib/repositories";
import type { LeaveRequestRecord } from "@/lib/repositories";

export type { LeaveFormValues, LeaveTypeFormValues } from "@/lib/leave-validation";
import { enterTenantContext } from "@/lib/tenant-context";

function stores() {
  const client = createPrismaClient();
  return {
    users: new PrismaUserRepository(client),
    employees: new PrismaEmployeeRepository(client),
    leave: new PrismaLeaveRepository(client),
    leaveTypes: new PrismaLeaveTypeRepository(client),
    audit: new PrismaAuditLogRepository(client),
    errorLog: new PrismaErrorLogRepository(client),
  };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function auditLeave(record: LeaveRequestRecord) {
  return {
    employeeCode: record.employeeCode,
    employeeName: record.employeeName,
    leaveType: record.leaveTypeName,
    startDate: record.startDate.toISOString(),
    endDate: record.endDate.toISOString(),
    reason: record.reason,
    status: record.status,
  };
}

export type LeaveFormState = {
  ok: boolean;
  errors: Partial<Record<keyof LeaveFormValues | "form", string>>;
  values: LeaveFormValues;
};

function readLeaveValues(formData: FormData): LeaveFormValues {
  return {
    employeeId: text(formData, "employeeId"),
    leaveTypeId: text(formData, "leaveTypeId"),
    startDate: text(formData, "startDate"),
    endDate: text(formData, "endDate"),
    reason: text(formData, "reason"),
  };
}

export async function requestLeave(
  prevState: LeaveFormState,
  formData: FormData,
): Promise<LeaveFormState> {
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  const values = readLeaveValues(formData);
  const forOthers = Boolean(values.employeeId);
  if (
    forOthers
      ? !permissions.has("leave.requests.requestForOthers")
      : !permissions.has("leave.requests.request")
  ) {
    return { ok: false, errors: { form: "notAllowed" }, values };
  }
  const errors = validateLeaveForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const startDate = parseUtcDate(values.startDate) as Date;
  const endDate = parseUtcDate(values.endDate) as Date;
  const { employees, leave, leaveTypes, audit } = stores();
  let employeeId = values.employeeId;
  if (!forOthers) {
    const own = await employees.findByUserId(userId, companyId);
    if (!own) {
      return { ok: false, errors: { form: "noRecord" }, values };
    }
    employeeId = own.id;
  }
  const employee = await employees.findById(employeeId, companyId);
  if (!employee) {
    return { ok: false, errors: { employeeId: "notFound" }, values };
  }
  const leaveType = await leaveTypes.findById(values.leaveTypeId, companyId);
  if (!leaveType) {
    return { ok: false, errors: { leaveTypeId: "notFound" }, values };
  }
  const limitErrors = validateLeaveForm(values, leaveType.defaultDays);
  if (limitErrors.endDate) {
    return { ok: false, errors: { endDate: limitErrors.endDate }, values };
  }
  const created = await leave.create(companyId, {
    employeeId,
    leaveTypeId: values.leaveTypeId,
    startDate,
    endDate,
    reason: values.reason.trim() || null,
    recordedById: forOthers ? userId : null,
    recordedAt: forOthers ? new Date() : null,
  });
  await audit.write({
    actorId: userId,
    companyId,
    action: "leave.request",
    entity: "LeaveRequest",
    entityId: created.id,
    after: auditLeave(created),
  });
  redirect(`/app/leave/${created.id}`);
}

export async function decideLeave(
  id: string,
  decision: "approve" | "reject",
): Promise<{ ok: boolean; error?: string }> {
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  if (!permissions.has("leave.requests.decide"))
    return { ok: false, error: "notAllowed" };
  const { leave, audit } = stores();
  const before = await leave.findById(id, companyId);
  if (!before) return { ok: false, error: "notFound" };
  if (before.status !== "PENDING") return { ok: false, error: "notPending" };
  const status: LeaveStatus =
    decision === "approve" ? "APPROVED" : "REJECTED";
  // approvedById holds whoever decided the request, approve or
  // reject, so the detail page can name the decider without
  // reading the audit log back.
  const updated = await leave.decide(id, companyId, status, userId);
  await audit.write({
    actorId: userId,
    companyId,
    action: "leave.decide",
    entity: "LeaveRequest",
    entityId: updated.id,
    before: auditLeave(before),
    after: auditLeave(updated),
  });
  revalidatePath(`/app/leave/${id}`);
  revalidatePath("/app/leave");
  return { ok: true };
}

export async function cancelLeave(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  const { employees, leave, audit } = stores();
  const before = await leave.findById(id, companyId);
  if (!before) return { ok: false, error: "notFound" };
  const own = await employees.findByUserId(userId, companyId);
  const isRequester = own?.id === before.employeeId;
  if (
    isRequester
      ? !permissions.has("leave.requests.cancelOwn")
      : !permissions.has("leave.requests.cancelOthers")
  ) {
    return { ok: false, error: "notAllowed" };
  }
  if (before.status !== "PENDING") return { ok: false, error: "notPending" };
  const cancelled = await leave.cancel(id, companyId);
  await audit.write({
    actorId: userId,
    companyId,
    action: "leave.cancel",
    entity: "LeaveRequest",
    entityId: id,
    before: auditLeave(before),
    after: auditLeave(cancelled),
  });
  redirect("/app/leave");
}

export type LeaveTypeFormState = {
  ok: boolean;
  errors: Partial<Record<keyof LeaveTypeFormValues | "form", string>>;
  values: LeaveTypeFormValues;
};

function readLeaveTypeValues(formData: FormData): LeaveTypeFormValues {
  return {
    name: text(formData, "name"),
    defaultDays: text(formData, "defaultDays"),
  };
}

export async function createLeaveType(
  prevState: LeaveTypeFormState,
  formData: FormData,
): Promise<LeaveTypeFormState> {
  const { userId, companyId } = await requirePermission("leave.types.manage");
  enterTenantContext({ userId, companyId });
  const values = readLeaveTypeValues(formData);
  const errors = validateLeaveTypeForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { leaveTypes, audit } = stores();
  if (await leaveTypes.findByName(companyId, values.name.trim())) {
    return { ok: false, errors: { name: "duplicate" }, values };
  }
  const created = await leaveTypes.create(
    companyId,
    values.name.trim(),
    Number(values.defaultDays.trim()),
  );
  await audit.write({
    actorId: userId,
    companyId,
    action: "leaveType.create",
    entity: "LeaveType",
    entityId: created.id,
    after: { name: created.name, defaultDays: created.defaultDays },
  });
  revalidatePath("/app/leave/types");
  return { ok: true, errors: {}, values: { name: "", defaultDays: "" } };
}

export async function renameLeaveType(
  id: string,
  prevState: LeaveTypeFormState,
  formData: FormData,
): Promise<LeaveTypeFormState> {
  const { userId, companyId } = await requirePermission("leave.types.manage");
  enterTenantContext({ userId, companyId });
  const values = readLeaveTypeValues(formData);
  const errors = validateLeaveTypeForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { leaveTypes, audit } = stores();
  const before = await leaveTypes.findById(id, companyId);
  if (!before) {
    return { ok: false, errors: { form: "notFound" }, values };
  }
  const byName = await leaveTypes.findByName(companyId, values.name.trim());
  if (byName && byName.id !== id) {
    return { ok: false, errors: { name: "duplicate" }, values };
  }
  const updated = await leaveTypes.update(
    id,
    companyId,
    values.name.trim(),
    Number(values.defaultDays.trim()),
  );
  await audit.write({
    actorId: userId,
    companyId,
    action: "leaveType.update",
    entity: "LeaveType",
    entityId: updated.id,
    before: { name: before.name, defaultDays: before.defaultDays },
    after: { name: updated.name, defaultDays: updated.defaultDays },
  });
  revalidatePath("/app/leave/types");
  return { ok: true, errors: {}, values };
}

export async function deleteLeaveType(
  id: string,
): Promise<LeaveTypeFormState> {
  const { userId, companyId } = await requirePermission("leave.types.manage");
  enterTenantContext({ userId, companyId });
  const { leaveTypes, audit, errorLog } = stores();
  const { items: rows } = await leaveTypes.listByCompany(companyId);
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) {
    return {
      ok: false,
      errors: { form: "notFound" },
      values: { name: "", defaultDays: "" },
    };
  }
  if (row.requestCount > 0) {
    return {
      ok: false,
      errors: { form: "inUse" },
      values: { name: "", defaultDays: "" },
    };
  }
  try {
    await leaveTypes.delete(id, companyId);
  } catch (error) {
    if (error instanceof RecordNotFoundError) {
      return {
        ok: false,
        errors: { form: "notFound" },
        values: { name: "", defaultDays: "" },
      };
    }
    await logError(errorLog, { context: "leave.deleteLeaveType", error });
    throw error;
  }
  await audit.write({
    actorId: userId,
    companyId,
    action: "leaveType.delete",
    entity: "LeaveType",
    entityId: id,
    before: { name: row.name, defaultDays: row.defaultDays },
  });
  revalidatePath("/app/leave/types");
  return { ok: true, errors: {}, values: { name: "", defaultDays: "" } };
}
