// Accepting an invitation: the first sign-in of an invited person
// creates their User row from the invitation (role and company
// become a membership), marks the invitation accepted, and links
// the matching employee record by email so the EMPLOYEE role sees
// its own record. An employee record's email alone never grants
// access: without a User row or a valid invitation, sign-in is
// refused upstream.

import { randomUUID } from "node:crypto";
import type { Role } from "@/generated/client";
import type {
  EmployeeStore,
  InvitationLookup,
  MembershipLookup,
  UserLookup,
  UserRecord,
} from "./repositories";

export type InvitationDeps = {
  users: UserLookup;
  invitations: InvitationLookup;
  memberships: MembershipLookup;
  employees: Pick<EmployeeStore, "findByEmail" | "linkUser">;
};

// Granting access: the employee creation form assigns a role, and
// the grant is an invitation carrying it. An existing invitation
// for the same email and company gets its role refreshed (and a
// fresh 30-day expiry) instead of a second row; an invitation for
// another company is a different row and is left alone.
export async function grantInvitation(
  deps: Pick<InvitationDeps, "invitations">,
  input: { email: string; companyId: string; role: Role },
): Promise<void> {
  const existing = await deps.invitations.findValidByEmailAndCompany(
    input.email,
    input.companyId,
  );
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  if (existing) {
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

// The caller runs this inside a transaction (see auth.ts): the
// user, the membership, and the invitation accept land together,
// so a failed accept never leaves a half-created account.
export async function acceptInvitation(
  deps: InvitationDeps,
  email: string,
  name?: string,
): Promise<UserRecord | null> {
  const existing = await deps.users.findByEmail(email);
  if (existing) return existing;
  const invitation = await deps.invitations.findValidByEmail(email);
  if (!invitation) return null;
  const created = await deps.users.create({ email, name: name ?? null });
  await deps.memberships.create({
    userId: created.id,
    companyId: invitation.companyId,
    role: invitation.role,
  });
  await deps.invitations.accept(invitation.id);
  const employee = await deps.employees.findByEmail(
    invitation.companyId,
    email,
  );
  if (employee) {
    await deps.employees.linkUser(
      employee.id,
      invitation.companyId,
      created.id,
    );
  }
  return created;
}
