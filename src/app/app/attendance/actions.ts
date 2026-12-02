"use server";

import { revalidatePath } from "next/cache";
import { requireAccess, requirePermission } from "@/lib/auth-helpers";
import { dayRange, parseWallTimeInZone } from "@/lib/attendance";
import { distanceMeters, isWithinRadius } from "@/lib/geo";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAttendanceRepository,
  PrismaAuditLogRepository,
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
} from "@/lib/prisma-repositories";
import type { AttendanceRecord } from "@/lib/repositories";
import { enterTenantContext } from "@/lib/tenant-context";

function stores() {
  const client = createPrismaClient();
  return {
    employees: new PrismaEmployeeRepository(client),
    attendance: new PrismaAttendanceRepository(client),
    companies: new PrismaCompanyRepository(client),
    audit: new PrismaAuditLogRepository(client),
  };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function auditAttendance(record: AttendanceRecord) {
  return {
    employeeCode: record.employeeCode,
    employeeName: record.employeeName,
    checkedInAt: record.checkedInAt.toISOString(),
    checkedOutAt: record.checkedOutAt?.toISOString() ?? null,
    method: record.method,
  };
}

export type CheckState = {
  ok: boolean;
  error?: string;
  distance?: number;
  radius?: number;
};

type Location = {
  method: "WEB" | "GPS";
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
};

async function readLocation(
  companies: PrismaCompanyRepository,
  formData: FormData,
  companyId: string,
): Promise<
  | { location: Location }
  | { error: string; distance?: number; radius?: number }
> {
  const method = text(formData, "method") === "GPS" ? "GPS" : "WEB";
  if (method === "WEB") {
    return { location: { method, lat: null, lng: null, accuracy: null } };
  }
  const lat = Number(text(formData, "lat"));
  const lng = Number(text(formData, "lng"));
  const accuracy = Number(text(formData, "accuracy"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { error: "invalidLocation" };
  }
  const office = await companies.findOffice(companyId);
  if (!office || office.officeLat === null || office.officeLng === null) {
    return { error: "noOffice" };
  }
  const radius = office.officeRadiusM ?? 100;
  const distance = Math.round(
    distanceMeters(lat, lng, office.officeLat, office.officeLng),
  );
  if (!isWithinRadius(lat, lng, office.officeLat, office.officeLng, radius)) {
    return { error: "outsideRadius", distance, radius };
  }
  return {
    location: {
      method,
      lat,
      lng,
      accuracy: Number.isFinite(accuracy) ? accuracy : null,
    },
  };
}

export async function checkIn(
  prevState: CheckState,
  formData: FormData,
): Promise<CheckState> {
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  if (!permissions.has("attendance.self.checkIn"))
    return { ok: false, error: "notAllowed" };
  const { employees, attendance, companies, audit } = stores();
  const own = await employees.findByUserId(userId, companyId);
  if (!own) return { ok: false, error: "noRecord" };
  const { start, end } = dayRange(new Date());
  const open = await attendance.findOpen(companyId, own.id, start, end);
  if (open) return { ok: false, error: "alreadyCheckedIn" };
  const location = await readLocation(companies, formData, companyId);
  if ("error" in location) {
    return {
      ok: false,
      error: location.error,
      distance: location.distance,
      radius: location.radius,
    };
  }
  const created = await attendance.create(companyId, {
    employeeId: own.id,
    checkedInAt: new Date(),
    checkedOutAt: null,
    method: location.location.method,
    lat: location.location.lat,
    lng: location.location.lng,
    accuracy: location.location.accuracy,
  });
  await audit.write({
    actorId: userId,
    companyId,
    action: "attendance.checkIn",
    entity: "AttendanceRecord",
    entityId: created.id,
    after: auditAttendance(created),
  });
  revalidatePath("/app/attendance");
  return { ok: true };
}

export async function checkOut(
  prevState: CheckState,
  formData: FormData,
): Promise<CheckState> {
  const { userId, companyId, permissions } = await requireAccess();
  enterTenantContext({ userId, companyId });
  if (!permissions.has("attendance.self.checkOut"))
    return { ok: false, error: "notAllowed" };
  const { employees, attendance, companies, audit } = stores();
  const own = await employees.findByUserId(userId, companyId);
  if (!own) return { ok: false, error: "noRecord" };
  const { start, end } = dayRange(new Date());
  const open = await attendance.findOpen(companyId, own.id, start, end);
  if (!open) return { ok: false, error: "notCheckedIn" };
  const location = await readLocation(companies, formData, companyId);
  if ("error" in location) {
    return {
      ok: false,
      error: location.error,
      distance: location.distance,
      radius: location.radius,
    };
  }
  const updated = await attendance.update(open.id, companyId, {
    checkedInAt: open.checkedInAt,
    checkedOutAt: new Date(),
  });
  await audit.write({
    actorId: userId,
    companyId,
    action: "attendance.checkOut",
    entity: "AttendanceRecord",
    entityId: updated.id,
    before: auditAttendance(open),
    after: auditAttendance(updated),
  });
  revalidatePath("/app/attendance");
  return { ok: true };
}

export type AttendanceFormValues = {
  employeeId: string;
  date: string;
  inTime: string;
  outTime: string;
};

export type AttendanceFormState = {
  ok: boolean;
  errors: Partial<
    Record<keyof AttendanceFormValues | "form", string>
  >;
  values: AttendanceFormValues;
};

function readAttendanceValues(formData: FormData): AttendanceFormValues {
  return {
    employeeId: text(formData, "employeeId"),
    date: text(formData, "date"),
    inTime: text(formData, "inTime"),
    outTime: text(formData, "outTime"),
  };
}

export async function recordAttendance(
  prevState: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const { userId, companyId } = await requirePermission("attendance.records.create");
  enterTenantContext({ userId, companyId });
  const values = readAttendanceValues(formData);
  const errors: AttendanceFormState["errors"] = {};
  if (!values.employeeId) errors.employeeId = "required";
  if (!values.date || Number.isNaN(Date.parse(values.date)))
    errors.date = "required";
  // The submitted date and time are wall times in the company
  // timezone; the stored instant is their UTC equivalent.
  const { companies } = stores();
  const timezone = (await companies.findTimezone(companyId)) ?? "UTC";
  const checkedInAt = parseWallTimeInZone(
    values.date,
    values.inTime,
    timezone,
  );
  if (!checkedInAt) errors.inTime = "required";
  let checkedOutAt: Date | null = null;
  if (values.outTime) {
    checkedOutAt = parseWallTimeInZone(values.date, values.outTime, timezone);
    if (!checkedOutAt) errors.outTime = "invalid";
    else if (checkedInAt && checkedOutAt <= checkedInAt)
      errors.outTime = "beforeIn";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { employees, attendance, audit } = stores();
  const employee = await employees.findById(values.employeeId, companyId);
  if (!employee) {
    return { ok: false, errors: { employeeId: "notFound" }, values };
  }
  if (!checkedOutAt && checkedInAt) {
    const { start, end } = dayRange(checkedInAt);
    const open = await attendance.findOpen(
      companyId,
      values.employeeId,
      start,
      end,
    );
    if (open) {
      return { ok: false, errors: { form: "alreadyCheckedIn" }, values };
    }
  }
  const created = await attendance.create(companyId, {
    employeeId: values.employeeId,
    checkedInAt: checkedInAt as Date,
    checkedOutAt,
    method: "WEB",
    lat: null,
    lng: null,
    accuracy: null,
  });
  await audit.write({
    actorId: userId,
    companyId,
    action: "attendance.record",
    entity: "AttendanceRecord",
    entityId: created.id,
    after: auditAttendance(created),
  });
  revalidatePath("/app/attendance/history");
  revalidatePath("/app/attendance");
  return {
    ok: true,
    errors: {},
    values: { employeeId: "", date: values.date, inTime: "", outTime: "" },
  };
}

export async function updateAttendance(
  id: string,
  prevState: AttendanceFormState,
  formData: FormData,
): Promise<AttendanceFormState> {
  const { userId, companyId } = await requirePermission("attendance.records.edit");
  enterTenantContext({ userId, companyId });
  const values = readAttendanceValues(formData);
  const errors: AttendanceFormState["errors"] = {};
  if (!values.date || Number.isNaN(Date.parse(values.date)))
    errors.date = "required";
  // The submitted date and time are wall times in the company
  // timezone; the stored instant is their UTC equivalent.
  const { companies } = stores();
  const timezone = (await companies.findTimezone(companyId)) ?? "UTC";
  const checkedInAt = parseWallTimeInZone(
    values.date,
    values.inTime,
    timezone,
  );
  if (!checkedInAt) errors.inTime = "required";
  let checkedOutAt: Date | null = null;
  if (values.outTime) {
    checkedOutAt = parseWallTimeInZone(values.date, values.outTime, timezone);
    if (!checkedOutAt) errors.outTime = "invalid";
    else if (checkedInAt && checkedOutAt <= checkedInAt)
      errors.outTime = "beforeIn";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { attendance, audit } = stores();
  const before = await attendance.findById(id, companyId);
  if (!before) {
    return { ok: false, errors: { form: "notFound" }, values };
  }
  const updated = await attendance.update(id, companyId, {
    checkedInAt: checkedInAt as Date,
    checkedOutAt,
  });
  await audit.write({
    actorId: userId,
    companyId,
    action: "attendance.update",
    entity: "AttendanceRecord",
    entityId: updated.id,
    before: auditAttendance(before),
    after: auditAttendance(updated),
  });
  revalidatePath("/app/attendance/history");
  revalidatePath("/app/attendance");
  return { ok: true, errors: {}, values };
}

export async function deleteAttendance(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const { userId, companyId } = await requirePermission("attendance.records.delete");
  enterTenantContext({ userId, companyId });
  const { attendance, audit } = stores();
  const before = await attendance.findById(id, companyId);
  if (!before) return { ok: false, error: "notFound" };
  await attendance.delete(id, companyId);
  await audit.write({
    actorId: userId,
    companyId,
    action: "attendance.delete",
    entity: "AttendanceRecord",
    entityId: id,
    before: auditAttendance(before),
  });
  revalidatePath("/app/attendance/history");
  revalidatePath("/app/attendance");
  return { ok: true };
}
