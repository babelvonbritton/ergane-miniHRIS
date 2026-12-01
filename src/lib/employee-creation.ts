// Creating an employee record, shared by the employee form and
// the recruitment hire step so the two paths cannot drift. The
// caller validates the shape of its own fields first; this module
// does the database checks, assigns the code under the company
// prefix, grants the role, and writes the audit row.
import type { Role } from "@/generated/client";
import { canAssignRole, canChangeUserRole } from "./access";
import { grantInvitation } from "./invitations";
import { suggestEmployeeCode } from "./employee-validation";
import type {
  AuditLogWriter,
  CompanyStore,
  DepartmentStore,
  EmployeeRecord,
  EmployeeStore,
  InvitationLookup,
  PositionStore,
  UserLookup,
} from "./repositories";

export type CreateEmployeeDeps = {
  employees: EmployeeStore;
  departments: DepartmentStore;
  positions: PositionStore;
  companies: CompanyStore;
  users: UserLookup;
  invitations: InvitationLookup;
  audit: AuditLogWriter;
};

export type CreateEmployeeInput = {
  fullName: string;
  email: string;
  departmentId: string;
  positionId: string;
  joinDate: Date;
  role: Role | null;
};

export type CreateEmployeeError =
  | "departmentNotFound"
  | "positionNotFound"
  | "duplicateEmail"
  | "roleNotAllowed"
  | "unknown";

export type CreateEmployeeResult =
  | { ok: true; employee: EmployeeRecord }
  | { ok: false; error: CreateEmployeeError };

// The duplicate-code retry keys on the Prisma unique-constraint
// code, duck-typed so this module never imports the generated
// client at runtime (keeps it testable under vitest).
function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function auditEmployee(record: EmployeeRecord) {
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

export async function createEmployeeRecord(
  deps: CreateEmployeeDeps,
  context: { companyId: string; actorId: string; assignerRole: Role },
  input: CreateEmployeeInput,
): Promise<CreateEmployeeResult> {
  const { companyId, actorId, assignerRole } = context;
  const { employees, departments, positions, companies, users, invitations, audit } =
    deps;
  const department = await departments.findById(
    input.departmentId,
    companyId,
  );
  if (!department) return { ok: false, error: "departmentNotFound" };
  const position = await positions.findById(input.positionId, companyId);
  if (!position) return { ok: false, error: "positionNotFound" };
  if (await employees.findByEmail(companyId, input.email.trim())) {
    return { ok: false, error: "duplicateEmail" };
  }
  // The role is granted with the employee record, so a new employee
  // can sign in with it right away. The hierarchy cannot be
  // reversed: the creator may only assign roles below their own.
  // If the person already has an account in this company, the role
  // changes that account instead; an account in another company is
  // left alone (the invitation could never move them).
  const targetRole = input.role;
  if (targetRole && !canAssignRole(assignerRole, targetRole)) {
    return { ok: false, error: "roleNotAllowed" };
  }
  const existingUser = targetRole
    ? await users.findByEmail(input.email.trim())
    : null;
  if (
    existingUser &&
    existingUser.companyId === companyId &&
    targetRole &&
    !canChangeUserRole(assignerRole, existingUser.role, targetRole)
  ) {
    return { ok: false, error: "roleNotAllowed" };
  }
  // The code is assigned here, never taken from the form: the prefix
  // is a company setting, and the number is the next free one. If
  // two creates race on the same number, the unique constraint
  // rejects one and we retry with the next number.
  const company = await companies.findById(companyId);
  const prefix = company?.employeeCodePrefix ?? "EMP";
  const codes = await employees.listCodes(companyId);
  let created: EmployeeRecord | null = null;
  for (let attempt = 0; attempt < 3 && !created; attempt += 1) {
    const employeeCode = suggestEmployeeCode(prefix, codes);
    codes.push(employeeCode);
    try {
      created = await employees.create(companyId, {
        employeeCode,
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        departmentId: input.departmentId,
        positionId: input.positionId,
        joinDate: input.joinDate,
      });
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
    }
  }
  if (!created) return { ok: false, error: "unknown" };
  if (targetRole) {
    if (existingUser && existingUser.companyId === companyId) {
      await users.setRole(existingUser.id, targetRole);
    } else if (!existingUser) {
      await grantInvitation(
        { invitations },
        { email: input.email.trim(), companyId, role: targetRole },
      );
    }
  }
  await audit.write({
    actorId,
    companyId,
    action: "employee.create",
    entity: "Employee",
    entityId: created.id,
    after: { ...auditEmployee(created), role: targetRole },
  });
  return { ok: true, employee: created };
}
