// Accepting an invitation: the first sign-in of an invited person
// creates their User row from the invitation (role and company come
// from it), marks the invitation accepted, and links the matching
// employee record by email so the EMPLOYEE role sees its own record.
// An employee record's email alone never grants access: without a
// User row or a valid invitation, sign-in is refused upstream.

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
