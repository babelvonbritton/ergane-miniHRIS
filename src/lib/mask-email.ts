// The signed-in email in the app header is shown masked, like a
// secret: the first two characters of the local part, then the
// full domain. "alzamakbar2510@gmail.com" becomes
// "al•••@gmail.com".
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  const local = at === -1 ? email : email.slice(0, at);
  const domain = at === -1 ? "" : email.slice(at);
  const shown = local.slice(0, 2);
  return `${shown}•••${domain}`;
}
