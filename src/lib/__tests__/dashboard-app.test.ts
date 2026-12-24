/**
 * The FloorBeat app (the dashboard on a phone): its address (lib/hosts.ts), where it goes once signed
 * in (lib/dashboard-app.ts), and a session it cannot renew (app/api/auth/session-restore/route.ts):
 * back to the address asked for, where the sign-in shows in place.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  afterDashboardSignIn, alertsSettingsUrl, APP_HOME, APP_OVERVIEW, appTiles, DASHBOARD_ANDROID_APP_ID, DASHBOARD_APK_URL, DASHBOARD_APP_NAME, homeTarget,
  INBOX_BASE, INBOX_SETTINGS, inboxHref, staffAlertsHref, staffAppsHref, staffTileHref, staffTiles, TILE_HREF, tilesFor,
} from '@/lib/dashboard-app';
import { imsFactoryOf } from '@/lib/staff-factory';
import { RESERVED_SUBDOMAINS, dashboardAppHost, isAlertsAppHost, isDashboardAppHost, isFactorySubdomain } from '@/lib/hosts';

const { GET } = await import('@/app/api/auth/session-restore/route');

describe('the app\'s address', () => {
  it('dashboard.<suffix>, in every environment', () => {
    expect(dashboardAppHost('.floorbeat.in')).toBe('dashboard.floorbeat.in');
    expect(dashboardAppHost('stage.floorbeat.in')).toBe('dashboard.stage.floorbeat.in');
    expect(dashboardAppHost('')).toBeNull();
    expect(dashboardAppHost(undefined)).toBeNull();
  });

  it('is told from every other address, whatever the port or the letter case', () => {
    expect(isDashboardAppHost('dashboard.floorbeat.in', '.floorbeat.in')).toBe(true);
    expect(isDashboardAppHost('DASHBOARD.floorbeat.in:443', '.floorbeat.in')).toBe(true);
    expect(isDashboardAppHost('dashboard.stage.floorbeat.in', '.stage.floorbeat.in')).toBe(true);
    expect(isDashboardAppHost('dashboard.floorbeat.in', '.stage.floorbeat.in')).toBe(false);
    for (const other of ['alerts.floorbeat.in', 'shree-mills.floorbeat.in', 'floorbeat.in', 'dashboard.example.com']) {
      expect(isDashboardAppHost(other, '.floorbeat.in'), other).toBe(false);
    }
    expect(isDashboardAppHost(null, '.floorbeat.in')).toBe(false);
    expect(isDashboardAppHost('dashboard.floorbeat.in', '')).toBe(false);
    expect(isAlertsAppHost('dashboard.floorbeat.in', '.floorbeat.in')).toBe(false);
  });

  it('a local run names its own', () => {
    expect(isDashboardAppHost('dashboard.localhost:3105', '', 'dashboard.localhost')).toBe(true);
    expect(isDashboardAppHost('localhost:3105', '', 'dashboard.localhost')).toBe(false);
  });

  it('no factory can take it', () => {
    expect(RESERVED_SUBDOMAINS.has('dashboard')).toBe(true);
    expect(isFactorySubdomain('dashboard')).toBe(false);
  });

  it('the app\'s name and its Android package: the alerts app\'s, which the one app updates (its push stays)', () => {
    expect(DASHBOARD_APP_NAME).toBe('FloorBeat');
    expect(DASHBOARD_ANDROID_APP_ID).toBe('in.floorbeat.alerts');
    expect(DASHBOARD_APK_URL).toBe('https://floorbeat.in/downloads/floorbeat.apk');
  });
});

describe('once signed in', () => {
  it('the page asked for, else the address the sign-in showed at, else home', () => {
    expect(afterDashboardSignIn('/support?ticket=tkt-1', '/')).toBe('/support?ticket=tkt-1');
    expect(afterDashboardSignIn(null, '/alerts?x=1')).toBe('/alerts?x=1');
    expect(afterDashboardSignIn(null)).toBe('/');   // the home screen
    expect(afterDashboardSignIn(undefined, undefined)).toBe(APP_HOME);
  });

  it('never a sign-in page, the app\'s inner address or another site', () => {
    for (const bad of ['/login', '/login?next=%2Fx', '/signup/', '/forgot-password', '/f/shree-mills/login', '/dashboard-app/login', '/dashboard-app', '//evil.example', 'https://evil.example/']) {
      expect(afterDashboardSignIn(bad, '/alerts'), bad).toBe('/alerts');
      expect(afterDashboardSignIn(null, bad), bad).toBe('/');
    }
    expect(afterDashboardSignIn('/login-history')).toBe('/login-history');   // a page of the factory's, were there one
  });
});

describe('a session the app cannot renew', () => {
  beforeEach(() => {
    vi.stubEnv('FACTORY_HOST_SUFFIX', '.floorbeat.in');
    vi.stubEnv('API_INTERNAL_URL', 'http://api.test');
    vi.stubEnv('NODE_ENV', 'production');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const restore = (next: string | null, cookie?: string) => {
    const url = `https://dashboard.floorbeat.in/api/auth/session-restore${next ? `?next=${encodeURIComponent(next)}` : ''}`;
    return GET(new NextRequest(url, { headers: { host: 'dashboard.floorbeat.in', ...(cookie ? { cookie } : {}) } }));
  };

  it('no session left: back to the address asked for, where the sign-in shows in place', async () => {
    expect((await restore('/alerts')).headers.get('location')).toBe('https://dashboard.floorbeat.in/alerts');
    expect((await restore(null)).headers.get('location')).toBe('https://dashboard.floorbeat.in/');
  });

  it('a renewal the server refuses: back there with the session cookies cleared', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    const res = await restore('/support?ticket=tkt-1', 'esp_refresh=r-old');
    expect(res.headers.get('location')).toBe('https://dashboard.floorbeat.in/support?ticket=tkt-1');
    expect(res.headers.get('set-cookie')).toMatch(/esp_refresh=;[^,]*Max-Age=0/i);
  });
});

describe('the home screen of apps (one app: alerts, dashboard, stock)', () => {
  it('opens at the app\'s root; the dashboard\'s overview is /overview, the alerts /inbox, the stock /ims', () => {
    expect(APP_HOME).toBe('/');
    expect(APP_OVERVIEW).toBe('/overview');
    expect(INBOX_BASE).toBe('/inbox');
    // the stock opens on Available stock, the Team app (attendance) on today
    expect(TILE_HREF).toEqual({ alerts: '/inbox', dashboard: '/overview', stock: '/ims/stock', attendance: '/attendance' });
  });

  it('a tile for each app the factory has: alerts unless switched off, the dashboard always, the stock where the IMS is on', () => {
    expect(appTiles({ ims: true })).toEqual(['alerts', 'dashboard', 'stock']);
    expect(appTiles({})).toEqual(['alerts', 'dashboard']);   // the IMS needs an explicit on (an app page)
    expect(appTiles(null)).toEqual(['alerts', 'dashboard']);
    expect(appTiles({ alerts_app: false, ims: true })).toEqual(['dashboard', 'stock']);
    expect(appTiles({ alerts_app: false, ims: false })).toEqual(['dashboard']);
  });

  it('a worker gets their alerts and the Team app, where the factory has them: never the dashboard, never the stock (the owner, 2026-12-24)', () => {
    const all = appTiles({ ims: true, attendance: true });
    expect(all).toEqual(['alerts', 'dashboard', 'stock', 'attendance']);
    expect(tilesFor(all, 'employee')).toEqual(['alerts', 'attendance']);
    expect(tilesFor(appTiles({}), 'employee')).toEqual(['alerts']);                              // no Team app at this factory: one app, opened straight away
    expect(tilesFor(appTiles({ alerts_app: false, attendance: true }), 'employee')).toEqual(['attendance']);
    expect(tilesFor(appTiles({ alerts_app: false, ims: true }), 'employee')).toEqual([]);         // nothing of theirs is on
    // everybody else gets every tile: the factory's admin, its operator, and whoever the role is not known of
    for (const role of ['admin', 'operator', 'super_admin', undefined, null]) expect(tilesFor(all, role)).toEqual(all);
    expect(tilesFor(all, 'admin')).not.toBe(all);                                                // a list of its own
  });

  it('a fourth tile, the Team app, only where our staff switched attendance on for the factory (2026-12-18)', () => {
    expect(appTiles({ ims: true, attendance: true })).toEqual(['alerts', 'dashboard', 'stock', 'attendance']);
    expect(appTiles({ attendance: true })).toEqual(['alerts', 'dashboard', 'attendance']);
    expect(appTiles({ ims: true, attendance: false })).toEqual(['alerts', 'dashboard', 'stock']);
    expect(appTiles({ ims: true })).toEqual(['alerts', 'dashboard', 'stock']);   // said nothing: off (an app page)
    expect(appTiles({ alerts_app: false, attendance: true })).toEqual(['dashboard', 'attendance']);
    expect(homeTarget(['alerts', 'dashboard', 'stock', 'attendance'])).toBeNull();
    expect(homeTarget(['attendance'])).toBe('/attendance');
  });

  it('with one app only, the home screen opens it', () => {
    expect(homeTarget(['dashboard'])).toBe('/overview');
    expect(homeTarget(['alerts', 'dashboard'])).toBeNull();
    expect(homeTarget(['alerts', 'dashboard', 'stock'])).toBeNull();
  });

  it('an alert\'s page (as the alerts app names it) at its address inside the app', () => {
    expect(inboxHref('/')).toBe('/inbox');
    expect(inboxHref('')).toBe('/inbox');
    expect(inboxHref('/alerts/ntf-1')).toBe('/inbox/alerts/ntf-1');
    expect(inboxHref('/settings')).toBe('/inbox/settings');
    expect(inboxHref('settings')).toBe('/inbox/settings');
  });
});

describe('our staff: the factories, then a factory\'s list of apps (2026-11-27)', () => {
  it('a factory\'s apps at its long address, where its "All apps" leads too', () => {
    expect(staffAppsHref('shree-mills')).toBe('/factories/shree-mills/apps');
  });

  it('the tiles its own people have; the alerts only while its Alerts page is on (our staff\'s alerts are that page)', () => {
    expect(staffTiles({ ims: true })).toEqual(['alerts', 'dashboard', 'stock']);
    expect(staffTiles({})).toEqual(['alerts', 'dashboard']);
    expect(staffTiles({ alerts: false, ims: true })).toEqual(['dashboard', 'stock']);
    expect(staffTiles({ alerts_app: false })).toEqual(['dashboard']);   // as the factory's people see it
  });

  it('each tile opens the factory\'s own: its Alerts app, its dashboard, its Stock app', () => {
    expect(staffTileHref('alerts', 'shree-mills')).toBe('/factories/shree-mills/inbox');   // an app, not the dashboard's page (2026-11-28)
    expect(staffTileHref('dashboard', 'shree-mills')).toBe('/factories/shree-mills');
    expect(staffTileHref('stock', 'shree-mills')).toBe('/factories/shree-mills/ims/stock');
  });

  it('the Team app for our staff: the factory\'s own, at its long address, while attendance is on for it', () => {
    expect(staffTiles({ ims: true, attendance: true })).toEqual(['alerts', 'dashboard', 'stock', 'attendance']);
    expect(staffTiles({ alerts: false, attendance: true })).toEqual(['dashboard', 'attendance']);
    expect(staffTiles({})).not.toContain('attendance');
    expect(staffTileHref('attendance', 'shree-mills')).toBe('/factories/shree-mills/attendance');
    expect(staffTileHref('attendance', 'a b')).toBe('/factories/a%20b/attendance');
  });

  it('the Alerts app\'s pages for our staff: the factory\'s alerts, a day\'s stops, their settings', () => {
    expect(staffAlertsHref('shree-mills')).toBe('/factories/shree-mills/inbox');
    expect(staffAlertsHref('shree-mills', 'alerts')).toBe('/factories/shree-mills/inbox');
    expect(staffAlertsHref('shree-mills', 'stops')).toBe('/factories/shree-mills/inbox/stops');
    expect(staffAlertsHref('shree-mills', 'settings')).toBe('/factories/shree-mills/inbox/settings');
    expect(staffAlertsHref('a b', 'stops')).toBe('/factories/a%20b/inbox/stops');
  });
});

describe('where the factory\'s people find the alert settings (the Alerts\' Settings, 2026-11-27)', () => {
  it('on the app\'s address, its own Alerts\' Settings; elsewhere (a factory\'s own address, an email\'s link) the app\'s', () => {
    expect(INBOX_SETTINGS).toBe('/inbox/settings');
    expect(alertsSettingsUrl(true, 'dashboard.floorbeat.in')).toBe('/inbox/settings');
    expect(alertsSettingsUrl(false, 'dashboard.floorbeat.in')).toBe('https://dashboard.floorbeat.in/inbox/settings');
    expect(alertsSettingsUrl(false, 'dashboard.stage.floorbeat.in')).toBe('https://dashboard.stage.floorbeat.in/inbox/settings');
    expect(alertsSettingsUrl(false, null)).toBe('/inbox/settings');   // no app address known (a laptop)
  });
});

describe('which factory the Stock app works on', () => {
  it('a factory account\'s own, whatever the header says', () => {
    expect(imsFactoryOf({ role: 'employee', factory_id: 'shree-mills' }, null)).toBe('shree-mills');
    expect(imsFactoryOf({ role: 'admin', factory_id: 'shree-mills' }, 'other-mill')).toBe('shree-mills');
  });

  it('our staff: the factory their address named; none without one', () => {
    expect(imsFactoryOf({ role: 'super_admin', factory_id: null }, 'shree-mills')).toBe('shree-mills');
    expect(imsFactoryOf({ role: 'internal_viewer', factory_id: null }, 'shree-mills')).toBe('shree-mills');
    expect(imsFactoryOf({ role: 'super_admin', factory_id: null }, null)).toBeNull();
    expect(imsFactoryOf({ role: 'super_admin' }, '')).toBeNull();
  });

  it('anyone else: none', () => {
    expect(imsFactoryOf({ role: 'employee', factory_id: null }, 'shree-mills')).toBeNull();
    expect(imsFactoryOf(null, 'shree-mills')).toBeNull();
    expect(imsFactoryOf(undefined, 'shree-mills')).toBeNull();
  });
});
