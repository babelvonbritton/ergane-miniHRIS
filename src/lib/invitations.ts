// Accepting an invitation: the first sign-in of an invited person
// creates their User row from the invitation (role and company come
// from it), marks the invitation accepted, and links the matching
// employee record by email so the EMPLOYEE role sees its own record.
// An employee record's email alone never grants access: without a
// User row or a valid invitation, sign-in is refused upstream.

import { randomUUID } from "node:crypto";
import type {
  EmployeeStore,
  InvitationLookup,
  UserLookup,
  UserRecord,
} from "./repositories";

export type InvitationDeps = {
  users: UserLookup;
  invitations: InvitationLookup;
  employees: Pick<EmployeeStore, "findByEmail" | "linkUser">;
};

// Granting access: the employee creation form assigns a role, and
// the grant is an invitation carrying it. An existing invitation
// for the same email and company gets its role refreshed (and a
// fresh 30-day expiry) instead of a second row; an invitation for
// another company is left alone.
export async function grantInvitation(
  deps: Pick<InvitationDeps, "invitations">,
  input: { email: string; companyId: string; role: UserRecord["role"] },
): Promise<void> {
  const existing = await deps.invitations.findValidByEmail(input.email);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  if (existing && existing.companyId === input.companyId) {
    await deps.invitations.updateRole(existing.id, input.role, expiresAt);
    return;
  }
  await deps.invitations.create({
    email: input.email,
    companyId: input.companyId,
    role: input.role,
    token: randomUUID(),
    expiresAt,
  });
}

export async function acceptInvitation(
  deps: InvitationDeps,
  email: string,
  name?: string,
): Promise<UserRecord | null> {
  const existing = await deps.users.findByEmail(email);
  if (existing) return existing;
  const invitation = await deps.invitations.findValidByEmail(email);
  if (!invitation) return null;
  const created = await deps.users.create({
    email,
    name: name ?? null,
    role: invitation.role,
    companyId: invitation.companyId,
  });
  await deps.invitations.accept(invitation.id);
  const employee = await deps.employees.findByEmail(
    invitation.companyId,
    email,
  );
  if (employee) {
    await deps.employees.linkUser(employee.id, invitation.companyId, created.id);
  }
  return created;
}
