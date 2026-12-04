/**
 * Every address leads into the one FloorBeat app (dashboard.floorbeat.in: its sign-in, an email and a password, the
 * factory asked only when the email fits more than one; then the person's apps), for every kind of account (the
 * owner, 2026-12-04: "rest place I need the new signin flow and pages, for all type of accounts"). Only the staff
 * console (ops.floorbeat.in and the other staff addresses) keeps its own sign-in and pages, and alerts.floorbeat.in
 * stays the Alerts app (iPhones that added it to the Home Screen get their alerts through it).
 * Pure: the middleware redirects to `<the app's address><path>` (middleware.ts).
 */
import { safeNextPath } from '@/lib/auth-redirect';

const decode = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

/** A factory ID as the app's addresses take it (lower case: a factory's own address is). */
const FACTORY_ID_RE = /^[a-z0-9_-]{1,64}$/;

/** A factory's pages that stay on its own address: signing up, "forgot password", a password reset link. */
const STAYS = /^\/(signup|forgot-password|reset-password)\/?$/;

/**
 * Where a page of a factory's own address (<factory>.floorbeat.in) is in the app: at the factory's long address
 * (there the factory's own people get the plain one, our staff that factory): its root, the factory's apps; its
 * sign-in, the app's sign-in and then the page asked for (`?next=`). Null for what stays on the factory's address
 * (STAYS, and the staff console's address, which is refused there), and for an ID no factory can have.
 */
export function factoryAddressTarget(factoryId: string, pathname: string, search: string): string | null {
  const id = factoryId.toLowerCase();
  if (!FACTORY_ID_RE.test(id)) return null;
  if (pathname === '/internal' || pathname.startsWith('/internal/')) return null;
  const apps = `/factories/${id}/apps`;
  let page = pathname;
  const inner = pathname.match(/^\/(f|factories)\/([^/]+)(\/.*)?$/);
  if (inner) {
    // another factory's long address here: this factory's apps (its own is the same page)
    if (decode(inner[2]).toLowerCase() !== id) return apps;
    page = inner[3] ?? '/';
  }
  if (STAYS.test(page)) return null;
  if (/^\/login\/?$/.test(page)) {
    // the page asked for, as one of this address's own (/energy, or an older /factories/<id>/energy)
    const next = safeNextPath(new URLSearchParams(search).get('next'));
    if (!next || /^\/login\/?(?:[?#]|$)/.test(next)) return apps;
    const at = next.search(/[?#]/);
    return factoryAddressTarget(id, at === -1 ? next : next.slice(0, at), at === -1 ? '' : next.slice(at)) ?? apps;
  }
  if (page === '/' || page === '') return apps;
  return `/factories/${id}${page}${search}`;
}

/** Where a page of the stock app's own address (ims.floorbeat.in) is in the app: its Stock (/ims/stock, /ims/add). */
export function imsAddressTarget(pathname: string, search: string): string {
  const page = pathname.replace(/^\/ims-app(?=\/|$)/, '') || '/';
  if (/^\/reset-password\/?$/.test(page)) return `/reset-password${search}`;
  const screen = page.match(/^\/(stock|add)(\/.*)?$/);
  if (screen) return `/ims/${screen[1]}${screen[2] ?? ''}${search}`;
  return '/ims/stock';
}
