/**
 * The Team app's own addresses (components/attendance-app). Its screens live under a base:
 *   /attendance                      the factory's own people, in the FloorBeat app (dashboard.floorbeat.in)
 *   /factories/<id>/attendance       our staff, for the factory they picked
 *   /attendance-app                  the app's inner address (a local run without the app's host)
 * and are: its root (today), /workers, /workers/<id> (a worker's month), /to-fix, /month, /leaves. The middleware serves
 * the first two from the third (middleware.ts). Pure: tested in lib/__tests__/attendance-app.test.ts.
 */

/** Where the Team app is for the factory's own people. */
export const TEAM_BASE = '/attendance';
/** The app's inner address, which the middleware serves the others from. */
export const TEAM_INNER = '/attendance-app';

/** Where the Team app is for our staff, for one factory. */
export function staffTeamBase(factoryId: string): string {
  return `/factories/${encodeURIComponent(factoryId)}/attendance`;
}

/** The bottom bar's tabs. */
export type TeamTab = 'today' | 'workers' | 'to-fix' | 'month' | 'leaves';

/** One of the app's pages: each is a single component drawn from what the phone already holds. */
export type TeamPage =
  | { page: 'today' }
  | { page: 'workers' }
  | { page: 'worker'; workerId: string }
  | { page: 'to-fix' }
  | { page: 'month' }
  | { page: 'leaves' };

const BASE_RE = /^(?:\/factories\/[^/]+)?\/attendance(?:-app)?(?=\/|$)/;

/** The base an address of the app is under; null for an address that is not the app's. */
export function teamBaseOf(pathname: string | null | undefined): string | null {
  return BASE_RE.exec((pathname ?? '').split(/[?#]/)[0])?.[0] ?? null;
}

/** An address of the app without its base: "/attendance/workers" → "/workers", "/attendance" → "/"; null when it is not the app's. */
export function teamPath(pathname: string | null | undefined): string | null {
  const path = (pathname ?? '').split(/[?#]/)[0];
  const base = teamBaseOf(path);
  if (base === null) return null;
  return path.slice(base.length).replace(/\/+$/, '') || '/';
}

/** Which page an address is, so the shell can draw it the moment it is asked for; null for any other address. */
export function teamPageOf(pathname: string | null | undefined): TeamPage | null {
  const p = teamPath(pathname);
  if (p === null) return null;
  if (p === '/') return { page: 'today' };
  if (p === '/workers') return { page: 'workers' };
  if (p === '/to-fix') return { page: 'to-fix' };
  if (p === '/month') return { page: 'month' };
  if (p === '/leaves') return { page: 'leaves' };
  const worker = /^\/workers\/([^/]+)$/.exec(p);
  if (!worker) return null;
  try {
    return { page: 'worker', workerId: decodeURIComponent(worker[1]) };
  } catch {
    return null;
  }
}

/** The tab a page belongs to: a worker's month is under Workers. */
export function teamTabOf(page: TeamPage | null): TeamTab {
  if (!page) return 'today';
  return page.page === 'worker' ? 'workers' : page.page;
}

/** An address of the app ('/', '/workers', '/workers/w1?month=2026-11') under its base. */
export function teamHref(base: string, to: string): string {
  const b = base.replace(/\/+$/, '');
  if (to === '/' || to === '') return b || '/';
  return to.startsWith('?') ? `${b}${to}` : `${b}${to.startsWith('/') ? to : `/${to}`}`;
}

/** A worker's month, at the month asked for (this month when none is). */
export function workerHref(base: string, workerId: string, month?: string | null): string {
  return teamHref(base, `/workers/${encodeURIComponent(workerId)}${month ? `?month=${encodeURIComponent(month)}` : ''}`);
}
