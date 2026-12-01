// User management: granting access to an existing employee,
// changing a user's role, deactivating and reactivating users,
// and revoking pending invitations. Every function verifies the
// company boundary and the assigner's rights before writing, and
// writes its own audit row, so the server actions stay thin.
import type { Role } from "@/generated/client";
import { canAssignRole, canChangeUserRole } from "./access";
import { grantInvitation } from "./invitations";
import type {
  AuditLogWriter,
  EmployeeStore,
  InvitationLookup,
  UserLookup,
} from "./repositories";

export type UserManagementDeps = {
  employees: Pick<EmployeeStore, "findById">;
  users: UserLookup;
  invitations: InvitationLookup;
  audit: AuditLogWriter;
};

export type UserManagementContext = {
  companyId: string;
  actorId: string;
  assignerRole: Role;
};

export type GrantAccessError =
  | "notFound"
  | "roleNotAllowed"
  | "selfNotAllowed"
  | "differentCompany";

export type GrantAccessResult =
  | { ok: true; mode: "invitation" | "role" }
  | { ok: false; error: GrantAccessError };

// Granting access to an employee with no linked user: the role
// goes on an invitation when the person has no account yet, and
// changes their existing account when they already have one in
// this company. An account in another company is left alone.
export async function grantAccessToEmployee(
  deps: UserManagementDeps,
  context: UserManagementContext,
  input: { employeeId: string; role: Role },
): Promise<GrantAccessResult> {
  const { companyId, actorId, assignerRole } = context;
  const { employees, users, invitations, audit } = deps;
  const employee = await employees.findById(input.employeeId, companyId);
  if (!employee) return { ok: false, error: "notFound" };
  if (!canAssignRole(assignerRole, input.role)) {
    return { ok: false, error: "roleNotAllowed" };
  }
  const existingUser = await users.findByEmail(employee.email);
  if (existingUser && existingUser.companyId === companyId) {
    if (existingUser.id === actorId) {
      return { ok: false, error: "selfNotAllowed" };
    }
    if (!canChangeUserRole(assignerRole, existingUser.role, input.role)) {
      return { ok: false, error: "roleNotAllowed" };
    }
    await users.setRole(existingUser.id, input.role);
    await audit.write({
      actorId,
      companyId,
      action: "user.grantAccess",
      entity: "Employee",
      entityId: employee.id,
      after: { email: employee.email, role: input.role },
    });
    return { ok: true, mode: "role" };
  }
  if (existingUser) return { ok: false, error: "differentCompany" };
  await grantInvitation(
    { invitations },
    { email: employee.email, companyId, role: input.role },
  );
  await audit.write({
    actorId,
    companyId,
    action: "user.grantAccess",
    entity: "Employee",
    entityId: employee.id,
    after: { email: employee.email, role: input.role },
  });
  return { ok: true, mode: "invitation" };
}

export type ChangeRoleError =
  | "notFound"
  | "roleNotAllowed"
  | "selfNotAllowed";

export type ChangeRoleResult =
  | { ok: true }
  | { ok: false; error: ChangeRoleError };

// Changing a role touches both ends: the role the user has now
// and the role they would get must both be assignable, so only
// C-Level can move a Director. Nobody changes their own role.
export async function changeUserRole(
  deps: Pick<UserManagementDeps, "users" | "audit">,
  context: UserManagementContext,
  input: { userId: string; role: Role },
): Promise<ChangeRoleResult> {
  const { companyId, actorId, assignerRole } = context;
  if (input.userId === actorId) {
    return { ok: false, error: "selfNotAllowed" };
  }
  const target = await deps.users.findById(input.userId);
  if (!target || target.companyId !== companyId) {
    return { ok: false, error: "notFound" };
  }
  if (!canChangeUserRole(assignerRole, target.role, input.role)) {
    return { ok: false, error: "roleNotAllowed" };
  }
  await deps.users.setRole(target.id, input.role);
  await deps.audit.write({
    actorId,
    companyId,
    action: "user.changeRole",
    entity: "User",
    entityId: target.id,
    before: { email: target.email, role: target.role },
    after: { email: target.email, role: input.role },
  });
  return { ok: true };
}

export type SetActiveError = "notFound" | "selfNotAllowed";

export type SetActiveResult =
  | { ok: true }
  | { ok: false; error: SetActiveError };

// Deactivating blocks sign-in (the registration crosscheck
// requires an active user); reactivating restores it. Nobody
// deactivates themselves.
export async function setUserActive(
  deps: Pick<UserManagementDeps, "users" | "audit">,
  context: UserManagementContext,
  input: { userId: string; active: boolean },
): Promise<SetActiveResult> {
  const { companyId, actorId } = context;
  if (input.userId === actorId) {
    return { ok: false, error: "selfNotAllowed" };
  }
  const target = await deps.users.findById(input.userId);
  if (!target || target.companyId !== companyId) {
    return { ok: false, error: "notFound" };
  }
  await deps.users.setActive(target.id, input.active);
  await deps.audit.write({
    actorId,
    companyId,
    action: "user.setActive",
    entity: "User",
    entityId: target.id,
    before: { email: target.email, active: target.active },
    after: { email: target.email, active: input.active },
  });
  return { ok: true };
}

export type RevokeInvitationResult =
  | { ok: true }
  | { ok: false; error: "notFound" };

export async function revokeInvitation(
  deps: Pick<UserManagementDeps, "invitations" | "audit">,
  context: UserManagementContext,
  input: { invitationId: string },
): Promise<RevokeInvitationResult> {
  const { companyId, actorId } = context;
  const invitation = await deps.invitations.findById(input.invitationId);
  if (!invitation || invitation.companyId !== companyId) {
    return { ok: false, error: "notFound" };
  }
  await deps.invitations.revoke(invitation.id);
  await deps.audit.write({
    actorId,
    companyId,
    action: "invitation.revoke",
    entity: "Invitation",
    entityId: invitation.id,
    before: { email: invitation.email, role: invitation.role },
  });
  return { ok: true };
}
