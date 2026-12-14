/**
 * Who may create a café. Punchline sets cafés up for owners, so production can restrict self-serve
 * sign-up with OWNER_SIGNUP_ALLOWLIST: comma-separated emails or "@domain" entries. Unset or blank
 * means anyone signed in can create a café (the original behaviour, and the local default).
 */
export function canCreateShop(email: string, allowlist = process.env.OWNER_SIGNUP_ALLOWLIST): boolean {
  const entries = (allowlist ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (entries.length === 0) return true;
  const e = email.trim().toLowerCase();
  return entries.some((x) => (x.startsWith("@") ? e.endsWith(x) : e === x));
}
