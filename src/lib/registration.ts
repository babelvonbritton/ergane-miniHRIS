import type { InvitationLookup, UserLookup } from "./repositories";

export type RegistrationDeps = {
  users: UserLookup;
  invitations: InvitationLookup;
};

export async function checkRegistration(
  deps: RegistrationDeps,
  email: string,
): Promise<boolean> {
  const user = await deps.users.findByEmail(email);
  if (user?.active) return true;
  const invitation = await deps.invitations.findValidByEmail(email);
  return invitation !== null;
}
