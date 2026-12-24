/**
 * The FloorBeat app: ONE app (the owner, 2026-11-27: "when user open that app, i want to show three apps inside
 * it: alerts, dashboard, IMS", "it is like making ps5 homescreen"), at dashboard.floorbeat.in (lib/hosts.ts),
 * one address for every factory. Installed on an iPhone's Home Screen (public/dashboard-app.webmanifest) or as
 * the Android app (android/app, which was FloorBeat Alerts: an update of it, so its alerts never stop).
 *
 * It opens on its home screen, its root (/), in the phone app, the iPhone's Home Screen app and a computer's
 * browser alike (the owner: "same in pwa and desktop"): a tile for each of the person's apps, each saying something
 * live. Signed in, the address is the person's own factory (middleware.ts): /overview the dashboard (its other pages
 * at their plain addresses, /energy…), /inbox their alerts (the alerts app's screens), /ims the stock (FloorBeat IMS).
 */
import { TEAM_BASE, staffTeamBase } from '@/lib/attendance-app';
import { isShown, pageOn, type Display } from '@/lib/display';
import { safeNextPath } from '@/lib/auth-redirect';
import { isWorkerRole, workerApp } from '@/lib/worker-access';

export const DASHBOARD_APP_NAME = 'FloorBeat';
/** The Android app's package (android/app: the alerts app's package, which has the phone's push) and where it is downloaded. */
export const DASHBOARD_ANDROID_APP_ID = 'in.floorbeat.alerts';
export const DASHBOARD_APK_URL = 'https://floorbeat.in/downloads/floorbeat.apk';

/** The app's home screen, where it opens: its root. */
export const APP_HOME = '/';
/** The dashboard's overview inside the app (a factory's own address has it at its root). */
export const APP_OVERVIEW = '/overview';
/**
 * A client with several plants (the owner, 2026-12-20: "new pages: just coming aftr the 4 apps, showing cards for
 * different plants, and one card of overall summary"): each app's tile opens that app's page of cards, one per plant
 * and one Overall (/plants/<app>); the Overall card opens that app's every-plant summary (/overall/<app>).
 */
export function plantsHref(app: AppTile): string {
  return `/plants/${app}`;
}
export function overallHref(app: AppTile): string {
  return `/overall/${app}`;
}

/** The app an address of the cards or Overall pages is for ("/plants/stock" → 'stock'); null for any other. */
export function plantCardsApp(segment: string | null | undefined): AppTile | null {
  return segment === 'alerts' || segment === 'dashboard' || segment === 'stock' || segment === 'attendance' ? segment : null;
}

/** Where the alerts' screens are inside the app (on alerts.floorbeat.in they are at its root). */
export const INBOX_BASE = '/inbox';

/**
 * The apps inside the app, in the order the home screen shows them. `attendance` is the Team app (the owner,
 * 2026-12-18: "one more app for attendance and team management"): its tile says "Team", its addresses and
 * switch say attendance.
 */
export type AppTile = 'alerts' | 'dashboard' | 'stock' | 'attendance';

/** Where each tile opens. */
export const TILE_HREF: Record<AppTile, string> = { alerts: INBOX_BASE, dashboard: APP_OVERVIEW, stock: '/ims/stock', attendance: TEAM_BASE };

/**
 * The tiles a person's home screen has: the alerts unless our staff switched the Alerts app off for the factory,
 * the dashboard always, the stock where the IMS is on, the Team app where attendance is on (display.js
 * 'alerts_app', 'ims' and 'attendance', set on ops).
 */
export function appTiles(display: Display | null | undefined): AppTile[] {
  const tiles: AppTile[] = [];
  if (isShown(display, 'alerts_app')) tiles.push('alerts');
  tiles.push('dashboard');
  if (pageOn(display, 'ims')) tiles.push('stock');
  if (pageOn(display, 'attendance')) tiles.push('attendance');
  return tiles;
}

/**
 * The tiles of `tiles` that somebody signed in as `role` gets: all of them, or, for a worker, their alerts and the
 * Team app alone (lib/worker-access.ts; the owner, 2026-12-24: "workers -> having access to alert app, teams app").
 */
export function tilesFor(tiles: readonly AppTile[], role: string | null | undefined): AppTile[] {
  return isWorkerRole(role) ? tiles.filter((tile) => workerApp(tile)) : [...tiles];
}

/**
 * A plant's heading: its organisation's name, then its own (the owner, 2026-12-20: "it should show, Inani marbels -
 * Main plant in the heading, do string concatenation"): "Inani Marbles - Main Plant". A factory under no organisation,
 * or one whose name already says its organisation, by its own name.
 */
export function plantTitle(factory: { name?: string | null; company?: { name: string } | null }, factoryId: string): string {
  const own = factory.name?.trim() || factoryId;
  const org = factory.company?.name?.trim();
  if (!org || own.toLowerCase().startsWith(org.toLowerCase())) return own;
  return `${org} - ${own}`;
}

/**
 * The home screen's title: the client's organisation alone, with one plant or several (the owner, 2026-12-21: "this
 * page is main page, here only organisation name - Inani Marbels should come, in both the cases where only one or more
 * than one plant is there"); a factory under no organisation by its own name. Inside an app the plant's heading stays
 * (plantTitle). Our staff, who opened one factory among many, see that factory's heading: the organisation alone would
 * not say which of its plants they opened.
 */
export function homeTitle(factory: { name?: string | null; company?: { name: string } | null }, factoryId: string, { staff = false }: { staff?: boolean } = {}): string {
  const org = factory.company?.name?.trim();
  if (org && !staff) return org;
  return plantTitle(factory, factoryId);
}

/** Where /home goes: nowhere (it shows the tiles) with two or more, straight to the one app with one. */
export function homeTarget(tiles: readonly AppTile[]): string | null {
  return tiles.length === 1 ? TILE_HREF[tiles[0]] : null;
}

/**
 * Our staff belong to no factory: in the app they pick one (its root lists the factories), then its home screen of
 * apps, as its own people have it (the owner, 2026-11-27: "in desktop too i need list of apps in the next step"),
 * at the factory's long address. Its "All apps" leads back there, not to the list.
 */
export function staffAppsHref(factoryId: string): string {
  return `/factories/${encodeURIComponent(factoryId)}/apps`;
}

/**
 * The tiles our staff get for a factory: its own people's, the alerts only while its Alerts page is on (for our staff
 * the alerts are that page: they have no inbox of their own).
 */
export function staffTiles(display: Display | null | undefined): AppTile[] {
  return appTiles(display).filter((tile) => tile !== 'alerts' || pageOn(display, 'alerts'));
}

/** The pages of our staff's Alerts app for a factory: its alerts, a day's stops, their settings. */
export type StaffAlertsPage = 'alerts' | 'stops' | 'settings';

/**
 * The Alerts app for our staff, for one factory (the owner, 2026-11-28: a separate app, not the dashboard's page):
 * the factory's alerts at /factories/<id>/inbox, the Stop summary at …/inbox/stops, their settings at …/inbox/settings.
 */
export function staffAlertsHref(factoryId: string, page: StaffAlertsPage = 'alerts'): string {
  const base = `/factories/${encodeURIComponent(factoryId)}/inbox`;
  return page === 'alerts' ? base : `${base}/${page}`;
}

/** Where a tile opens for our staff: the factory's Alerts app, its dashboard, its Stock app, its Team app (as its people have them). */
export function staffTileHref(tile: AppTile, factoryId: string): string {
  const base = `/factories/${encodeURIComponent(factoryId)}`;
  if (tile === 'alerts') return staffAlertsHref(factoryId);
  if (tile === 'stock') return `${base}/ims/stock`;
  if (tile === 'attendance') return staffTeamBase(factoryId);
  return base;
}

/** The Alerts' settings inside the app: a factory's admins have the factory's alert settings there too. */
export const INBOX_SETTINGS = `${INBOX_BASE}/settings`;

/**
 * Where the factory's people find the alert settings (the dashboard's Alerts page is our staff's): the app's Alerts
 * settings, here on the app's address, else at the app's address (a factory's own address: an old email's link).
 */
export function alertsSettingsUrl(onAppAddress: boolean, appHost: string | null | undefined): string {
  return onAppAddress || !appHost ? INBOX_SETTINGS : `https://${appHost}${INBOX_SETTINGS}`;
}

/** An alert's page (as the alerts app names it: /, /alerts/<id>, /settings) at its address inside the app. */
export function inboxHref(path: string): string {
  return path === '/' || path === '' ? INBOX_BASE : `${INBOX_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * Where the app goes once signed in: the page named in ?next= (one of this site's), else the address
 * the sign-in was shown at (it loads afresh, signed in), never a sign-in page of its own; else its home screen.
 */
export function afterDashboardSignIn(next: string | null | undefined, here: string | null | undefined = null): string {
  const usable = (path: string | null | undefined) => {
    const safe = safeNextPath(path);
    return safe && !/^\/(?:(?:login|signup|forgot-password)\/?(?:[?#]|$)|f\/|dashboard-app(?:[/?#]|$))/.test(safe) ? safe : null;
  };
  return usable(next) ?? usable(here) ?? APP_HOME;
}

/** The apps of the FloorBeat app, its home screen included: what a move between them shows at once (components/dashboard-app/app-switch.tsx). */
export type AppKind = 'home' | AppTile;

/**
 * Which of the FloorBeat app's apps an address of it opens (a pathname, a query or hash after it ignored): the home
 * screen (/, our staff's /factories/<id>/apps), the alerts (/inbox…, …/inbox…), the stock (/ims, /ims/stock|add…,
 * …/ims/stock|add…), the Team app (/attendance…, …/attendance…) or the dashboard (any other page of a factory). Null
 * for an address that is none of them: signing in, the staff console, the API, the routes the middleware serves them from.
 */
export function appOfPath(path: string): AppKind | null {
  const p = (path.split(/[?#]/)[0] || '/').replace(/(.)\/+$/, '$1');
  if (/^\/(?:login|signup|forgot-password|reset-password|f|internal|admin|api|dashboard-app|alerts-app|ims-app|attendance-app|_next|devices)(?:\/|$)/.test(p)) return null;
  // the home screen, and a client's plant cards and Overall pages, which look like it (2026-12-20)
  if (p === '/' || /^\/(?:plants|overall)(?:\/[^/]+)?$/.test(p)) return 'home';
  const staff = /^\/factories\/[^/]+(\/.*)?$/.exec(p);
  if (p === '/factories' || (p.startsWith('/factories/') && !staff)) return null;
  const rest = staff ? (staff[1] ?? '') : p;
  if (staff && rest === '/apps') return 'home';
  if (rest === '/inbox' || rest.startsWith('/inbox/')) return 'alerts';
  if ((!staff && rest === '/ims') || /^\/ims\/(?:stock|add)(?:\/|$)/.test(rest)) return 'stock';
  if (rest === '/attendance' || rest.startsWith('/attendance/')) return 'attendance';
  return 'dashboard';
}

/** A screen of the FloorBeat app as its skeleton draws it: one of the apps, or a client's plant cards or Overall page. */
export type ScreenKind = AppKind | 'plants' | 'overall';

/**
 * The screen an address opens, for the skeleton shown the moment it is tapped (components/dashboard-app/app-switch.tsx):
 * a client's page of plant cards ("/plants/stock") and its Overall page ("/overall/stock") each in their own shape (the
 * owner, 2026-12-21: "as soon as i click on any app, i should redirect to plant selection page, call the api async but
 * atleast show skeleton"); any other address as appOfPath says.
 */
export function screenOfPath(path: string): ScreenKind | null {
  const p = (path.split(/[?#]/)[0] || '/').replace(/(.)\/+$/, '$1');
  if (/^\/plants\/[^/]+$/.test(p)) return 'plants';
  if (/^\/overall\/[^/]+$/.test(p)) return 'overall';
  return appOfPath(path);
}
