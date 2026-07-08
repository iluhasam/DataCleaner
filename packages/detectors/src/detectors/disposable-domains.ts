/**
 * Curated set of common disposable / temporary email domains (MVP subset).
 * Extend as needed; a fuller list can be loaded from config later without code changes.
 */
export const DISPOSABLE_DOMAINS: ReadonlySet<string> = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.info",
  "10minutemail.com",
  "tempmail.com",
  "temp-mail.org",
  "trashmail.com",
  "throwawaymail.com",
  "yopmail.com",
  "getnada.com",
  "dispostable.com",
  "maildrop.cc",
  "fakeinbox.com",
  "sharklasers.com",
  "grr.la",
  "spam4.me",
  "mytemp.email",
  "mailnesia.com",
  "mohmal.com",
  "emailondeck.com",
]);

export function isDisposableDomain(email: string): boolean {
  const at = email.lastIndexOf("@");
  if (at === -1) return false;
  return DISPOSABLE_DOMAINS.has(email.slice(at + 1).toLowerCase());
}
