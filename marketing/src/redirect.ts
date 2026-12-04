export const SESSION_HINT_COOKIE = 'fb_home';

const FACTORY_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FACTORY_HOME_RE = /^\/factories\/[A-Za-z0-9_-]{1,64}$/;
const STAFF_HOME = '/internal';

export interface Origins {
  APP_ORIGIN: string;
  STAFF_ORIGIN: string;
  /** ".floorbeat.in" in production: each factory has its own address, <id>.floorbeat.in. */
  FACTORY_HOST_SUFFIX?: string;
}

/** One DNS label: a factory ID that can be its own address. */
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * A page of a factory: at its own address the address names the factory, so the page is plain
 * (https://factory-01.floorbeat.in/login, /, /energy); on the app it keeps /f/<id>… or /factories/<id>….
 */
export function factoryPage(factoryId: string, rest: string, origins: Origins, kind: 'f' | 'factories' = 'factories'): string {
  const origin = factoryOrigin(factoryId, origins);
  if (origin !== origins.APP_ORIGIN) return `${origin}${rest || '/'}`;
  return `${origin}/${kind}/${factoryId}${rest}`;
}

/** Where a factory's pages live: its own address in production (FACTORY_HOST_SUFFIX), else the app. */
export function factoryOrigin(factoryId: string, origins: Origins): string {
  const suffix = origins.FACTORY_HOST_SUFFIX?.trim();
  const id = factoryId.toLowerCase();
  if (suffix && LABEL_RE.test(id)) return `https://${id}${suffix.startsWith('.') ? '' : '.'}${suffix}`;
  return origins.APP_ORIGIN;
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * The FloorBeat app's address (dashboard.<suffix>: dashboard.floorbeat.in, dashboard.stage.floorbeat.in), where
 * everyone signs in now (an email and a password; the factory is asked only when the email fits more than one) and
 * lands on the list of their apps (the owner, 2026-12-04). Without factory addresses (a laptop), the app.
 */
export function appHome(origins: Origins): string {
  const suffix = origins.FACTORY_HOST_SUFFIX?.trim();
  if (!suffix) return `${origins.APP_ORIGIN}/`;
  return `https://dashboard${suffix.startsWith('.') ? '' : '.'}${suffix}/`;
}

/**
 * Where the website's sign-in addresses lead (the owner, 2026-12-04: "it is still asking factory id", "taken to
 * dashboard directly, not even the option of selecting apps"): /login (an old /login?factory=… link too) opens the
 * app's sign-in, an email and a password, which then shows the person's apps; /login/staff the staff console's.
 * Null for every other address (a factory's sign-in that lost its subdomain, /f/<id>/login: forwardTarget, to the
 * factory's address, which leads into the app at that factory, the page asked for kept).
 */
export function signInTarget(pathname: string, origins: Origins): string | null {
  const path = pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  if (path === '/login/staff') return `${origins.STAFF_ORIGIN}/internal/login`;
  if (path === '/login') return appHome(origins);
  return null;
}

/**
 * Where a signed-in visitor goes, from the hint cookie the app sets on the parent domain: to the app, to the list
 * of their apps (our staff: of the factories), for every kind of account (the owner, 2026-12-04: "for all type of
 * accounts"; until then a factory's dashboard, and our staff their console, which they open at its own address).
 * Only whitelisted values are accepted, so the cookie can never turn this site into an open redirect.
 */
export function signedInHome(cookieHeader: string | null, origins: Origins): string | null {
  const home = readCookie(cookieHeader, SESSION_HINT_COOKIE);
  if (!home) return null;
  if (home === STAFF_HOME || FACTORY_HOME_RE.test(home)) return appHome(origins);
  return null;
}

/**
 * Pages a signed-in visitor still sees instead of being sent to their dashboard: the ROI
 * calculator and the partners page are shared with prospects, and staff open them signed in;
 * the privacy policy and the terms are linked from the dashboard's sign-in page; the app page is
 * where a signed-in admin sends their workers.
 */
const ALWAYS_SHOWN = new Set(['/roi', '/partners', '/privacy', '/terms', '/security', '/app']);

export function alwaysShown(pathname: string): boolean {
  const path = pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  return ALWAYS_SHOWN.has(path);
}

/**
 * Dashboard and staff addresses that reach the website because they lost their subdomain, as
 * happens when a link is copied out of a phone's mail app ("floorbeat.in/f/factory-01/login"): the
 * same address on the right host, so they never end on "page not found". Only plain path segments
 * pass ([A-Za-z0-9_-], no "//", no dots), and the host is ours, so this cannot redirect elsewhere.
 */
const APP_PATH_RE = /^\/(?:f|factories)\/[A-Za-z0-9_-]{1,64}(?:\/[A-Za-z0-9_-]+)*\/?$/;
const APP_EXACT = new Set(['/reset-password', '/reset-password/']);
const STAFF_PATH_RE = /^\/internal(?:\/[A-Za-z0-9_-]+)*\/?$/;

export function forwardTarget(pathname: string, search: string, origins: Origins): string | null {
  if (APP_PATH_RE.test(pathname)) {
    const [, kind, id, ...rest] = pathname.split('/');
    const tail = rest.length ? `/${rest.join('/')}` : '';
    return `${factoryPage(id, tail, origins, kind as 'f' | 'factories')}${search}`;
  }
  if (APP_EXACT.has(pathname)) {
    // A factory account's reset link goes to its factory; a staff account's to the staff console
    // (production has no app address any more), or to the app on stage and dev, as before.
    const factory = new URLSearchParams(search).get('factory');
    if (factory && FACTORY_ID_RE.test(factory)) return `${factoryOrigin(factory, origins)}${pathname}${search}`;
    return `${origins.FACTORY_HOST_SUFFIX?.trim() ? origins.STAFF_ORIGIN : origins.APP_ORIGIN}${pathname}${search}`;
  }
  if (STAFF_PATH_RE.test(pathname)) return `${origins.STAFF_ORIGIN}${pathname}${search}`;
  return null;
}

/**
 * Short addresses people type or are told on the phone: where each goes (floorbeat.in/apk → the apps page,
 * which has the app's download). Any letter case, with or without a trailing slash; null for the rest.
 * The two apps' own downloads, from before they became one app (FloorBeat 3.0.0, 2026-11-27), lead to the one
 * app's: links to them were sent in emails and messages.
 */
const SHORT_LINKS: Record<string, string> = {
  '/apk': '/app', '/apks': '/app', '/download': '/app', '/downloads': '/app',
  '/downloads/floorbeat-alerts.apk': '/downloads/floorbeat.apk',
  '/downloads/floorbeat-dashboard.apk': '/downloads/floorbeat.apk',
};

export function shortLink(pathname: string): string | null {
  const path = pathname.toLowerCase().replace(/\/+$/, '');
  return Object.prototype.hasOwnProperty.call(SHORT_LINKS, path) ? SHORT_LINKS[path] : null;
}
