"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EmploymentStatus, Role } from "@/generated/client";
import { Prisma } from "@/generated/client";
import { requireManageEmployees } from "@/lib/auth-helpers";
import { canAssignRole, canChangeUserRole } from "@/lib/access";
import { grantInvitation } from "@/lib/invitations";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAuditLogRepository,
  PrismaCompanyRepository,
  PrismaDepartmentRepository,
  PrismaEmployeeRepository,
  PrismaInvitationRepository,
  PrismaPositionRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { RecordNotFoundError } from "@/lib/repositories";
import {
  suggestEmployeeCode,
  validateDepartmentForm,
  validateEmployeeForm,
  validatePositionForm,
  type EmployeeFormValues,
} from "@/lib/employee-validation";

const EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  "ACTIVE",
  "ON_LEAVE",
  "RESIGNED",
];

function stores() {
  const client = createPrismaClient();
  return {
    employees: new PrismaEmployeeRepository(client),
    departments: new PrismaDepartmentRepository(client),
    positions: new PrismaPositionRepository(client),
    companies: new PrismaCompanyRepository(client),
    users: new PrismaUserRepository(client),
    invitations: new PrismaInvitationRepository(client),
    audit: new PrismaAuditLogRepository(client),
  };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readEmployeeValues(formData: FormData): EmployeeFormValues {
  return {
    fullName: text(formData, "fullName"),
    email: text(formData, "email"),
    departmentId: text(formData, "departmentId"),
    positionId: text(formData, "positionId"),
    joinDate: text(formData, "joinDate"),
    role: text(formData, "role"),
  };
}

export type EmployeeFormState = {
  ok: boolean;
  errors: Partial<Record<keyof EmployeeFormValues | "form", string>>;
  values: EmployeeFormValues;
};

function auditEmployee(
  record: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
    status: EmploymentStatus;
    joinDate: Date;
    department: { id: string; name: string };
    position: { id: string; name: string };
  },
) {
  return {
    employeeCode: record.employeeCode,
    fullName: record.fullName,
    email: record.email,
    status: record.status,
    joinDate: record.joinDate.toISOString(),
    department: record.department.name,
    position: record.position.name,
  };
}

export async function createEmployee(
  prevState: EmployeeFormState,
  formData: FormData,
): Promise<EmployeeFormState> {
  const { userId, role, companyId } = await requireManageEmployees();
  const values = readEmployeeValues(formData);
  const errors = validateEmployeeForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { employees, departments, positions, companies, users, invitations, audit } =
    stores();
  const department = await departments.findById(
    values.departmentId,
    companyId,
  );
  if (!department) {
    return {
      ok: false,
      errors: { departmentId: "notFound" },
      values,
    };
  }
  const position = await positions.findById(values.positionId, companyId);
  if (!position) {
    return { ok: false, errors: { positionId: "notFound" }, values };
  }
  if (await employees.findByEmail(companyId, values.email.trim())) {
    return {
      ok: false,
      errors: { email: "duplicateEmail" },
      values,
    };
  }
  // The role is granted with the employee record, so a new employee
  // can sign in with it right away. The hierarchy cannot be
  // reversed: the creator may only assign roles below their own.
  // If the person already has an account in this company, the role
  // changes that account instead; an account in another company is
  // left alone (the invitation could never move them).
  const targetRole: Role | null = values.role ? (values.role as Role) : null;
  if (targetRole && !canAssignRole(role, targetRole)) {
    return { ok: false, errors: { role: "notAllowed" }, values };
  }
  const existingUser = targetRole
    ? await users.findByEmail(values.email.trim())
    : null;
  if (
    existingUser &&
    existingUser.companyId === companyId &&
    targetRole &&
    !canChangeUserRole(role, existingUser.role, targetRole)
  ) {
    return { ok: false, errors: { role: "notAllowed" }, values };
  }
  // The code is assigned here, never taken from the form: the prefix
  // is a company setting, and the number is the next free one. If
  // two creates race on the same number, the unique constraint
  // rejects one and we retry with the next number.
  const company = await companies.findById(companyId);
  const prefix = company?.employeeCodePrefix ?? "EMP";
  const codes = await employees.listCodes(companyId);
  let created: Awaited<ReturnType<typeof employees.create>> | null = null;
  for (let attempt = 0; attempt < 3 && !created; attempt += 1) {
    const employeeCode = suggestEmployeeCode(prefix, codes);
    codes.push(employeeCode);
    try {
      created = await employees.create(companyId, {
        employeeCode,
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        departmentId: values.departmentId,
        positionId: values.positionId,
        joinDate: new Date(values.joinDate),
      });
    } catch (error) {
      const duplicate =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002";
      if (!duplicate) throw error;
    }
  }
  if (!created) {
    return { ok: false, errors: { form: "unknown" }, values };
  }
  if (targetRole) {
    if (existingUser && existingUser.companyId === companyId) {
      await users.setRole(existingUser.id, targetRole);
    } else if (!existingUser) {
      await grantInvitation(
        { invitations },
        { email: values.email.trim(), companyId, role: targetRole },
      );
    }
  }
  await audit.write({
    actorId: userId,
    companyId,
    action: "employee.create",
    entity: "Employee",
    entityId: created.id,
    after: { ...auditEmployee(created), role: targetRole },
  });
  redirect(`/app/employees/${created.id}`);
}

export async function updateEmployee(
  id: string,
  prevState: EmployeeFormState,
  formData: FormData,
): Promise<EmployeeFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const values = readEmployeeValues(formData);
  const errors = validateEmployeeForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { employees, departments, positions, audit } = stores();
  const before = await employees.findById(id, companyId);
  if (!before) {
    return { ok: false, errors: { form: "notFound" }, values };
  }
  const department = await departments.findById(
    values.departmentId,
    companyId,
  );
  if (!department) {
    return {
      ok: false,
      errors: { departmentId: "notFound" },
      values,
    };
  }
  const position = await positions.findById(values.positionId, companyId);
  if (!position) {
    return { ok: false, errors: { positionId: "notFound" }, values };
  }
  const byEmail = await employees.findByEmail(companyId, values.email.trim());
  if (byEmail && byEmail.id !== id) {
    return {
      ok: false,
      errors: { email: "duplicateEmail" },
      values,
    };
  }
  // The code never changes here: it is assigned at creation under
  // the company's prefix, and the prefix itself is a setting.
  const updated = await employees.update(id, companyId, {
    fullName: values.fullName.trim(),
    email: values.email.trim(),
    departmentId: values.departmentId,
    positionId: values.positionId,
    joinDate: new Date(values.joinDate),
  });
  await audit.write({
    actorId: userId,
    companyId,
    action: "employee.update",
    entity: "Employee",
    entityId: updated.id,
    before: auditEmployee(before),
    after: auditEmployee(updated),
  });
  redirect(`/app/employees/${updated.id}`);
}

export type StatusFormState = {
  ok: boolean;
  error?: string;
};

export async function setEmployeeStatus(
  id: string,
  prevState: StatusFormState,
  formData: FormData,
): Promise<StatusFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const status = text(formData, "status") as EmploymentStatus;
  if (!EMPLOYMENT_STATUSES.includes(status)) {
    return { ok: false, error: "invalid" };
  }
  const { employees, audit } = stores();
  const before = await employees.findById(id, companyId);
  if (!before) return { ok: false, error: "notFound" };
  if (before.status === status) return { ok: true };
  const updated = await employees.setStatus(id, companyId, status);
  await audit.write({
    actorId: userId,
    companyId,
    action: "employee.status",
    entity: "Employee",
    entityId: updated.id,
    before: { status: before.status },
    after: { status: updated.status },
  });
  revalidatePath(`/app/employees/${id}`);
  revalidatePath("/app/employees");
  return { ok: true };
}

export type OrgFormState = {
  ok: boolean;
  errors: { name?: string; departmentId?: string; form?: string };
  values: { name: string; departmentId: string };
};

export async function createDepartment(
  prevState: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const values = { name: text(formData, "name"), departmentId: "" };
  const errors = validateDepartmentForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { departments, audit } = stores();
  if (await departments.findByName(companyId, values.name.trim())) {
    return { ok: false, errors: { name: "duplicate" }, values };
  }
  const created = await departments.create(companyId, values.name.trim());
  await audit.write({
    actorId: userId,
    companyId,
    action: "department.create",
    entity: "Department",
    entityId: created.id,
    after: { name: created.name },
  });
  revalidatePath("/app/employees/organization");
  return { ok: true, errors: {}, values: { name: "", departmentId: "" } };
}

export async function renameDepartment(
  id: string,
  prevState: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const values = { name: text(formData, "name"), departmentId: "" };
  const errors = validateDepartmentForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { departments, audit } = stores();
  const before = await departments.findById(id, companyId);
  if (!before) {
    return { ok: false, errors: { form: "notFound" }, values };
  }
  const byName = await departments.findByName(companyId, values.name.trim());
  if (byName && byName.id !== id) {
    return { ok: false, errors: { name: "duplicate" }, values };
  }
  const updated = await departments.update(id, companyId, values.name.trim());
  await audit.write({
    actorId: userId,
    companyId,
    action: "department.update",
    entity: "Department",
    entityId: updated.id,
    before: { name: before.name },
    after: { name: updated.name },
  });
  revalidatePath("/app/employees/organization");
  return { ok: true, errors: {}, values };
}

export async function deleteDepartment(id: string): Promise<OrgFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const { departments, audit } = stores();
  const rows = await departments.listByCompany(companyId);
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) {
    return {
      ok: false,
      errors: { form: "notFound" },
      values: { name: "", departmentId: "" },
    };
  }
  if (row.employeeCount > 0 || row.positionCount > 0) {
    return {
      ok: false,
      errors: { form: "inUse" },
      values: { name: "", departmentId: "" },
    };
  }
  try {
    await departments.delete(id, companyId);
  } catch (error) {
    if (error instanceof RecordNotFoundError) {
      return {
        ok: false,
        errors: { form: "notFound" },
        values: { name: "", departmentId: "" },
      };
    }
    throw error;
  }
  await audit.write({
    actorId: userId,
    companyId,
    action: "department.delete",
    entity: "Department",
    entityId: id,
    before: { name: row.name },
  });
  revalidatePath("/app/employees/organization");
  return { ok: true, errors: {}, values: { name: "", departmentId: "" } };
}

export async function createPosition(
  prevState: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const values = {
    name: text(formData, "name"),
    departmentId: text(formData, "departmentId"),
  };
  const errors = validatePositionForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { departments, positions, audit } = stores();
  const departmentId = values.departmentId || null;
  if (
    departmentId &&
    !(await departments.findById(departmentId, companyId))
  ) {
    return { ok: false, errors: { departmentId: "notFound" }, values };
  }
  if (await positions.findByName(companyId, values.name.trim())) {
    return { ok: false, errors: { name: "duplicate" }, values };
  }
  const created = await positions.create(
    companyId,
    values.name.trim(),
    departmentId,
  );
  await audit.write({
    actorId: userId,
    companyId,
    action: "position.create",
    entity: "Position",
    entityId: created.id,
    after: { name: created.name },
  });
  revalidatePath("/app/employees/organization");
  return { ok: true, errors: {}, values: { name: "", departmentId: "" } };
}

export async function renamePosition(
  id: string,
  prevState: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const values = {
    name: text(formData, "name"),
    departmentId: text(formData, "departmentId"),
  };
  const errors = validatePositionForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const { departments, positions, audit } = stores();
  const before = await positions.findById(id, companyId);
  if (!before) {
    return { ok: false, errors: { form: "notFound" }, values };
  }
  const departmentId = values.departmentId || null;
  if (
    departmentId &&
    !(await departments.findById(departmentId, companyId))
  ) {
    return { ok: false, errors: { departmentId: "notFound" }, values };
  }
  const byName = await positions.findByName(companyId, values.name.trim());
  if (byName && byName.id !== id) {
    return { ok: false, errors: { name: "duplicate" }, values };
  }
  const updated = await positions.update(
    id,
    companyId,
    values.name.trim(),
    departmentId,
  );
  await audit.write({
    actorId: userId,
    companyId,
    action: "position.update",
    entity: "Position",
    entityId: updated.id,
    before: { name: before.name },
    after: { name: updated.name },
  });
  revalidatePath("/app/employees/organization");
  return { ok: true, errors: {}, values };
}

export async function deletePosition(id: string): Promise<OrgFormState> {
  const { userId, companyId } = await requireManageEmployees();
  const { positions, audit } = stores();
  const rows = await positions.listByCompany(companyId);
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) {
    return {
      ok: false,
      errors: { form: "notFound" },
      values: { name: "", departmentId: "" },
    };
  }
  if (row.employeeCount > 0) {
    return {
      ok: false,
      errors: { form: "inUse" },
      values: { name: "", departmentId: "" },
    };
  }
  try {
    await positions.delete(id, companyId);
  } catch (error) {
    if (error instanceof RecordNotFoundError) {
      return {
        ok: false,
        errors: { form: "notFound" },
        values: { name: "", departmentId: "" },
      };
    }
    throw error;
  }
  await audit.write({
    actorId: userId,
    companyId,
    action: "position.delete",
    entity: "Position",
    entityId: id,
    before: { name: row.name },
  });
  revalidatePath("/app/employees/organization");
  return { ok: true, errors: {}, values: { name: "", departmentId: "" } };
}
