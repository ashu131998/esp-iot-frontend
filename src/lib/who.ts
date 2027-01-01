/**
 * Who did something, as a page says it (the owner, 2026-12-31: "why my email is being shown?"). An account has no name of its
 * own, only what its person signs in with, and for many that is an email address: it is nobody else's business, and it is
 * said that an admin did it. A worker's sign-in comes from the server under that worker's name (query-api doer.js). Pure.
 */
import type { Translate } from '@/lib/i18n/translate';

/** Their name, or "Admin" for an email address; null when nobody is known. */
export function whoDid(name: string | null | undefined, t: Translate): string | null {
  const said = name?.trim();
  if (!said) return null;
  return said.includes('@') ? t('Admin') : said;
}
