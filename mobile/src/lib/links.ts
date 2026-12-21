/**
 * Which of the app's pages it draws itself and which its web view shows, and what an address from outside opens
 * (a tapped notification, a link in WhatsApp or an email). Pure: __tests__/links.test.ts.
 *
 * The app's pages keep the website's addresses (src/lib/dashboard-app.ts): "/" the home screen, /inbox the alerts,
 * /plants/<app> and /overall/<app> a client's plants, /overview the dashboard… Version 4.0.0 draws the home screen, the
 * plants and the alerts itself (native); every other page is the website's, in the web view, until it too is drawn by
 * the app (an over-the-air update moves it: add it here).
 */

/** The alerts' screens inside the app (the website's INBOX_BASE). */
export const INBOX = '/inbox';

/** The addresses whose pages open in the app (App Links, android.intentFilters in app.config.ts). */
const APP_HOSTS = new Set(['dashboard.floorbeat.in', 'dashboard.stage.floorbeat.in']);
/** The alerts' own address up to 2.0.0: its links (in messages already sent) open their page in the app's inbox. */
const OLD_ALERTS_HOSTS = new Set(['alerts.floorbeat.in', 'alerts.stage.floorbeat.in']);

const ALERT_ID = /^[A-Za-z0-9_-]{1,100}$/;

/** A path and query of the app ("/inbox/alerts/ntf-1?x=1"), checked: one leading slash, never another site. */
export function appPath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
  if (/[\\\u0000-\u001f]/.test(path)) return null;
  return path;
}

/** The path without its query or fragment. */
export function pathOnly(path: string): string {
  const cut = path.search(/[?#]/);
  const bare = cut >= 0 ? path.slice(0, cut) : path;
  return bare.length > 1 ? bare.replace(/\/+$/, '') : bare;
}

/** The alerts app's page ("/alerts/ntf-1", as the server names it; "/" its inbox) at its place in the app. */
export function inboxPath(path: string): string {
  if (path === INBOX || path.startsWith(`${INBOX}/`) || path.startsWith(`${INBOX}?`)) return path;
  if (path === '/' || path === '') return INBOX;
  return INBOX + path;
}

/** The page of an alert in the app, for a well-formed id. */
export function alertPage(id: string | null | undefined): string | null {
  return id && ALERT_ID.test(id) ? `${INBOX}/alerts/${id}` : null;
}

/** Whether the app draws this page itself (else the web view shows the website's). */
export function isNativePage(path: string): boolean {
  const p = pathOnly(path);
  if (p === '/' || p === INBOX || p.startsWith(`${INBOX}/`)) return true;
  return /^\/(plants|overall)\/(alerts|dashboard|stock|attendance)$/.test(p);
}

/**
 * What an address from outside opens in the app: one of the app's (dashboard.floorbeat.in, or the app's own
 * floorbeat:// scheme) as it is, one of the alerts' old address at its place in the inbox, a bare path as it is;
 * null for anything else (it is not the app's).
 */
export function pageOfLink(link: string | null | undefined): string | null {
  if (!link) return null;
  const text = link.trim();
  if (text.startsWith('/')) return appPath(text);
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^#]*)/i.exec(text);
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  const host = m[2].toLowerCase().replace(/:443$/, '');
  const rest = m[3] || '/';
  if (scheme === 'floorbeat') return appPath(`/${host}${rest === '/' ? '' : rest}`.replace(/^\/+$/, '/')) ?? '/';
  if (scheme !== 'https') return null;
  if (APP_HOSTS.has(host)) return appPath(rest.startsWith('/') ? rest : `/${rest}`);
  if (OLD_ALERTS_HOSTS.has(host)) {
    const q = rest.indexOf('?');
    const path = q >= 0 ? rest.slice(0, q) : rest;
    const query = q >= 0 ? rest.slice(q) : '';
    const page = appPath(path.startsWith('/') ? path : `/${path}`);
    return page ? inboxPath(pathOnly(page)) + query : INBOX;
  }
  return null;
}

/** A page opened with this parameter appears in place, without sliding in (app/(app)/_layout.tsx); never passed on. */
export const INSTANT_PARAM = 'instant';
