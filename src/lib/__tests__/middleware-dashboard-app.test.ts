import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PLAIN_LINKS_HEADER } from '@/lib/factory-links';
import { APP_HOME, TILE_HREF, afterDashboardSignIn, staffAlertsHref, staffAppsHref, staffTileHref } from '@/lib/dashboard-app';
import { STAFF_FACTORY_HEADER } from '@/lib/staff-factory';
import { WORKER_HEADER } from '@/lib/worker-access';
import { middleware } from '@/middleware';

/**
 * The FloorBeat app's address, the dashboard on a phone (middleware.ts + lib/hosts.ts):
 * dashboard.floorbeat.in is one address for every factory. Signed out, the address asked for shows the
 * sign-in in place; signed in, it is the person's own factory at plain addresses, served from
 * /factories/<id>/… inside with links marked plain; our staff pick a factory and use its long
 * addresses; the staff console is not served there.
 */
const SECRET = 'middleware-dashboard-app-test-secret-32';

async function session(role: string, factoryId: string | null = null, companyId: string | null = null) {
  return new SignJWT({ typ: 'access', role, factory_id: factoryId, username: 'u', ...(companyId ? { company_id: companyId } : {}) })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('u1')
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(SECRET));
}

type Who = { role?: string; factoryId?: string | null; companyId?: string | null; refresh?: boolean; headers?: Record<string, string> };

async function visit(url: string, { role, factoryId = null, companyId = null, refresh = false, headers = {} }: Who = {}) {
  const cookies = [];
  if (role) cookies.push(`esp_access=${await session(role, factoryId, companyId)}`);
  if (refresh) cookies.push('esp_refresh=r1');
  const res = await middleware(new NextRequest(new URL(url), { headers: { ...headers, ...(cookies.length ? { cookie: cookies.join('; ') } : {}) } }));
  const location = res.headers.get('location');
  const rewrite = res.headers.get('x-middleware-rewrite');
  const local = (u: string) => new URL(u).href.replace(new URL(u).origin, '');
  return {
    status: res.status,
    location,
    to: location ? local(location) : null,
    served: rewrite ? local(rewrite) : null,
    // what the page is told: the header the middleware passes on, and whether the browser's own copy got through
    plain: res.headers.get(`x-middleware-request-${PLAIN_LINKS_HEADER}`),
    staffFactory: res.headers.get(`x-middleware-request-${STAFF_FACTORY_HEADER}`),
    worker: res.headers.get(`x-middleware-request-${WORKER_HEADER}`),
    passed: (res.headers.get('x-middleware-override-headers') ?? '').split(','),
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_ACCESS_SECRET', SECRET);
  vi.stubEnv('FACTORY_HOST_SUFFIX', '.floorbeat.in');
  vi.stubEnv('INTERNAL_STAFF_HOSTNAMES', 'ops.floorbeat.in,admin.floorbeat.in,superadmin.floorbeat.in');
  vi.stubEnv('MARKETING_URL', 'https://floorbeat.in');
  vi.stubEnv('NODE_ENV', 'production');
});
afterEach(() => vi.unstubAllEnvs());

const APP = 'https://dashboard.floorbeat.in';
// somebody of the factory who has every app of it: its operator (its admin has the same, and the Team page besides)
const member = { role: 'operator', factoryId: 'shree-mills' };
// a worker: their alerts and the Team app, nothing else (the owner, 2026-12-24)
const worker = { role: 'employee', factoryId: 'shree-mills' };
const owner = { role: 'admin', factoryId: 'shree-mills' };
const staff = { role: 'super_admin', factoryId: null };

describe('signed out', () => {
  it('the address asked for shows the sign-in in place', async () => {
    expect(await visit(`${APP}/`)).toMatchObject({ status: 200, to: null, served: '/dashboard-app/login' });
    expect((await visit(`${APP}/alerts`)).served).toBe('/dashboard-app/login');
    expect((await visit(`${APP}/support?ticket=tkt-1`)).served).toBe('/dashboard-app/login?ticket=tkt-1');
    expect((await visit(`${APP}/factories/shree-mills/energy`)).served).toBe('/dashboard-app/login');
  });

  it('a session that may still be renewed is renewed first', async () => {
    expect((await visit(`${APP}/alerts`, { refresh: true })).to).toBe('/api/auth/session-restore?next=%2Falerts');
  });

  it('a factory\'s or the console\'s sign-in address is the app\'s own, at /; the reset page needs no sign-in', async () => {
    for (const path of ['/login', '/signup', '/forgot-password', '/f/shree-mills/login', '/internal/login', '/internal']) {
      expect(await visit(`${APP}${path}`), path).toMatchObject({ status: 307, to: '/' });
    }
    expect(await visit(`${APP}/reset-password?token=t`)).toMatchObject({ status: 200, to: null, served: null });
    expect((await visit(`${APP}/dashboard-app/login`)).to).toBe('/');
  });
});

describe('someone of a factory, signed in', () => {
  it('the app opens on its home screen of apps; the dashboard is their own factory at plain addresses, its links marked plain', async () => {
    expect(await visit(`${APP}/`, member)).toMatchObject({ status: 200, to: null, served: '/dashboard-app/home/shree-mills' });
    expect((await visit(`${APP}/home`, member)).to).toBe('/');   // an old link to the home screen
    expect(await visit(`${APP}/overview`, member)).toMatchObject({ status: 200, to: null, served: '/factories/shree-mills', plain: '1' });
    expect((await visit(`${APP}/overview?from=2026-11-01`, member)).served).toBe('/factories/shree-mills?from=2026-11-01');
    expect((await visit(`${APP}/alerts`, member)).served).toBe('/factories/shree-mills/alerts');
    expect((await visit(`${APP}/machines/loom-3?from=2026-11-01`, member)).served).toBe('/factories/shree-mills/machines/loom-3?from=2026-11-01');
    expect((await visit(`${APP}/support`, member)).served).toBe('/factories/shree-mills/support');
  });

  it('a long address of their factory becomes the plain one; another factory\'s, a sign-in page or the console: home', async () => {
    expect((await visit(`${APP}/factories/shree-mills/energy?x=1`, member)).to).toBe('/energy?x=1');
    expect((await visit(`${APP}/factories/Shree-Mills`, member)).to).toBe('/overview');   // the overview's long address
    expect((await visit(`${APP}/factories/other-mill/energy?x=1`, member)).to).toBe('/');
    expect((await visit(`${APP}/f/shree-mills/login`, member)).to).toBe('/');
    for (const path of ['/login', '/signup', '/internal', '/internal/boards', '/dashboard-app/factories']) {
      expect((await visit(`${APP}${path}`, member)).to, path).toBe('/');
    }
  });

  it('their alerts are the alerts app\'s screens, at /inbox', async () => {
    expect((await visit(`${APP}/inbox`, member)).served).toBe('/alerts-app');
    expect((await visit(`${APP}/inbox/`, member)).served).toMatch(/^\/alerts-app\/?$/);
    expect((await visit(`${APP}/inbox/alerts`, member)).served).toBe('/alerts-app');
    expect((await visit(`${APP}/inbox/alerts/ntf-1`, member)).served).toBe('/alerts-app/alerts/ntf-1');
    expect((await visit(`${APP}/inbox/settings`, member)).served).toBe('/alerts-app/settings');
    expect((await visit(`${APP}/inbox/stops`, member)).served).toBe('/alerts-app/stops');   // the Stop summary tab (2026-12-18)
    // their inner address is never shown here
    expect((await visit(`${APP}/alerts-app/settings`, member)).to).toBe('/inbox/settings');
    expect((await visit(`${APP}/alerts-app`, member)).to).toBe('/inbox');
    // the dashboard's own Alerts page stays the dashboard's
    expect((await visit(`${APP}/alerts`, member)).served).toBe('/factories/shree-mills/alerts');
  });

  it('their stock is an app of its own, the IMS app\'s screens, at /ims (2026-11-27: not inside the dashboard)', async () => {
    expect(await visit(`${APP}/ims/stock`, member)).toMatchObject({ status: 200, to: null, served: '/ims-app/stock', plain: null });
    expect((await visit(`${APP}/ims/stock?row=R03`, member)).served).toBe('/ims-app/stock?row=R03');
    expect((await visit(`${APP}/ims/add`, owner)).served).toBe('/ims-app/add');
    // /ims opens on the stock; the IMS app's own home and sign-in are not this app's
    expect((await visit(`${APP}/ims`, member)).to).toBe('/ims/stock');
    expect((await visit(`${APP}/ims/`, member)).to).toMatch(/^\/ims\/stock\/?$/);   // the request's slash kept, as for /inbox/
    expect((await visit(`${APP}/ims/login`, member)).to).toBe('/');
    // the inner address is never shown; a long one of their factory becomes the plain one
    expect((await visit(`${APP}/ims-app/add`, member)).to).toBe('/ims/add');
    expect((await visit(`${APP}/ims-app`, member)).to).toBe('/ims');
    expect((await visit(`${APP}/factories/shree-mills/ims/stock`, member)).to).toBe('/ims/stock');
    // signed out: the app's sign-in in place; our staff: no stock of their own here
    expect((await visit(`${APP}/ims/stock`)).served).toBe('/dashboard-app/login');
    expect((await visit(`${APP}/ims/stock`, staff)).to).toBe('/');
  });

  it('the Team app (attendance) is an app of its own too, at /attendance (2026-12-18)', async () => {
    expect(await visit(`${APP}/attendance`, member)).toMatchObject({ status: 200, to: null, served: '/attendance-app', plain: null, staffFactory: null });
    expect((await visit(`${APP}/attendance/`, member)).served).toMatch(/^\/attendance-app\/?$/);
    expect((await visit(`${APP}/attendance/workers`, owner)).served).toBe('/attendance-app/workers');
    expect((await visit(`${APP}/attendance/workers/wkr-1a2b?month=2026-11`, owner)).served).toBe('/attendance-app/workers/wkr-1a2b?month=2026-11');
    expect((await visit(`${APP}/attendance/to-fix`, member)).served).toBe('/attendance-app/to-fix');
    expect((await visit(`${APP}/attendance/month`, member)).served).toBe('/attendance-app/month');
    // the inner address is never shown; a long one of their factory becomes the plain one
    expect((await visit(`${APP}/attendance-app/workers`, member)).to).toBe('/attendance/workers');
    expect((await visit(`${APP}/attendance-app`, member)).to).toBe('/attendance');
    expect((await visit(`${APP}/factories/shree-mills/attendance/month`, member)).to).toBe('/attendance/month');
    expect((await visit(`${APP}/factories/other-mill/attendance`, member)).to).toBe('/');
    // signed out: the app's sign-in in place; our staff: no factory of their own here
    expect((await visit(`${APP}/attendance`)).served).toBe('/dashboard-app/login');
    expect((await visit(`${APP}/attendance`, staff)).to).toBe('/');
    // the dashboard's own Team page is another thing, and stays where it was
    expect((await visit(`${APP}/team`, owner)).served).toBe('/factories/shree-mills/team');
  });

  it('signed out, the home screen and the alerts show the app\'s sign-in in place', async () => {
    for (const path of ['/', '/inbox', '/inbox/alerts/ntf-1', '/overview']) {
      expect((await visit(`${APP}${path}`)).served, path).toBe('/dashboard-app/login');
    }
  });

  it('the Team page is for its admins', async () => {
    expect((await visit(`${APP}/team`, member)).to).toBe('/');
    expect((await visit(`${APP}/team`, owner)).served).toBe('/factories/shree-mills/team');
  });

  it('an account of no factory that is not staff sees the sign-in', async () => {
    expect((await visit(`${APP}/`, { role: 'employee', factoryId: null })).served).toBe('/dashboard-app/login');
  });
});

describe('a worker\'s sign-in opens their alerts and the Team app, nothing else (the owner, 2026-12-24)', () => {
  it('their home screen, their alerts, the Team app and their own devices', async () => {
    expect(await visit(`${APP}/`, worker)).toMatchObject({ status: 200, to: null, served: '/dashboard-app/home/shree-mills' });
    // the home screen is told it is a worker's, from the session itself (its tiles: their two apps)
    const home = await visit(`${APP}/`, worker);
    expect(home.passed).toContain(WORKER_HEADER);
    expect(home.worker).toBe('1');
    expect((await visit(`${APP}/inbox`, worker)).served).toBe('/alerts-app');
    expect((await visit(`${APP}/inbox/alerts/ntf-1`, worker)).served).toBe('/alerts-app/alerts/ntf-1');
    expect((await visit(`${APP}/inbox/settings`, worker)).served).toBe('/alerts-app/settings');
    expect((await visit(`${APP}/attendance`, worker)).served).toBe('/attendance-app');
    expect((await visit(`${APP}/attendance/workers/wkr-1a2b?month=2026-11`, worker)).served).toBe('/attendance-app/workers/wkr-1a2b?month=2026-11');
    expect((await visit(`${APP}/devices`, worker)).served).toBe('/dashboard-app/devices');
  });

  it('every page of the dashboard leads to their home screen', async () => {
    for (const path of [
      '/overview', '/overview?from=2026-11-01', '/alerts', '/machines/loom-3', '/energy', '/results', '/support', '/support?ticket=tkt-1', '/team', '/wifi',
      '/configuration', '/shift-reports', '/maintenance', '/cameras', '/some-page-to-come',
    ]) {
      expect(await visit(`${APP}${path}`, worker), path).toMatchObject({ status: 307, to: '/', served: null });
    }
  });

  it('so does the stock', async () => {
    for (const path of ['/ims', '/ims/', '/ims/stock', '/ims/stock?row=R03', '/ims/add', '/ims/login']) {
      expect(await visit(`${APP}${path}`, worker), path).toMatchObject({ status: 307, served: null });
      expect((await visit(`${APP}${path}`, worker)).to, path).toMatch(/^\/$/);
    }
  });

  it('a long address of their factory becomes the plain one, which then leads home; their two apps stay where they are', async () => {
    expect((await visit(`${APP}/factories/shree-mills/energy`, worker)).to).toBe('/energy');
    expect((await visit(`${APP}/energy`, worker)).to).toBe('/');
    expect((await visit(`${APP}/factories/shree-mills/ims/stock`, worker)).to).toBe('/ims/stock');
    expect((await visit(`${APP}/ims/stock`, worker)).to).toBe('/');
    expect((await visit(`${APP}/factories/shree-mills/attendance/month`, worker)).to).toBe('/attendance/month');
    expect((await visit(`${APP}/attendance/month`, worker)).served).toBe('/attendance-app/month');
    expect((await visit(`${APP}/factories/other-mill/energy`, worker)).to).toBe('/');
  });

  it('the plant cards of their two apps, and of no other', async () => {
    expect((await visit(`${APP}/plants/alerts`, worker)).served).toBe('/dashboard-app/plants/alerts');
    expect((await visit(`${APP}/plants/attendance`, worker)).served).toBe('/dashboard-app/plants/attendance');
    expect((await visit(`${APP}/overall/attendance`, worker)).served).toBe('/dashboard-app/overall/attendance');
    for (const path of ['/plants', '/plants/dashboard', '/plants/stock', '/overall', '/overall/dashboard', '/overall/stock']) {
      expect((await visit(`${APP}${path}`, worker)).to, path).toBe('/');
    }
  });

  it('nobody else is told so, and a browser cannot say it of itself', async () => {
    for (const who of [member, owner, { role: 'super_admin' }]) expect((await visit(`${APP}/`, who)).worker, who.role).toBeNull();
    const pretending = await visit(`${APP}/`, { ...owner, headers: { [WORKER_HEADER]: '1' } });
    expect(pretending.worker).toBeNull();
    expect(pretending.passed).not.toContain(WORKER_HEADER);   // the browser's own copy is dropped, not passed on
  });

  it('the factory\'s operator and its admin are not limited: every app, as before', async () => {
    for (const who of [member, owner]) {
      expect((await visit(`${APP}/overview`, who)).served, who.role).toBe('/factories/shree-mills');
      expect((await visit(`${APP}/machines/loom-3`, who)).served).toBe('/factories/shree-mills/machines/loom-3');
      expect((await visit(`${APP}/ims/stock`, who)).served).toBe('/ims-app/stock');
      expect((await visit(`${APP}/plants/dashboard`, who)).served).toBe('/dashboard-app/plants/dashboard');
    }
  });
});

describe('the devices page (2026-12-18): every signed-in account at /devices', () => {
  it('a factory\'s people and our staff alike; signed out, the sign-in in place', async () => {
    for (const who of [member, owner, { role: 'super_admin' }, { role: 'internal_admin' }]) {
      expect((await visit(`${APP}/devices`, who)).served, who.role).toBe('/dashboard-app/devices');
      expect((await visit(`${APP}/devices/`, who)).served).toMatch(/^\/dashboard-app\/devices\/?$/);
    }
    expect((await visit(`${APP}/devices`)).served).toBe('/dashboard-app/login');
    expect((await visit(`${APP}/dashboard-app/devices`, member)).to).toBe('/');   // its inner address is never shown
  });
});

describe('our staff', () => {
  it('pick a factory at /, then use its long addresses (links not plain); no home screen or alerts of their own', async () => {
    expect(await visit(`${APP}/`, staff)).toMatchObject({ status: 200, served: '/dashboard-app/factories', plain: null });
    expect((await visit(`${APP}/inbox`, staff)).to).toBe('/');
    expect((await visit(`${APP}/home`, staff)).to).toBe('/');
    // a factory's long address: its dashboard's pages, links not plain
    expect(await visit(`${APP}/factories/shree-mills/energy`, staff)).toMatchObject({ status: 200, to: null, served: null, plain: null });
    expect((await visit(`${APP}/alerts`, staff)).to).toBe('/');
    expect((await visit(`${APP}/internal/boards`, staff)).to).toBe('/');
    expect((await visit(`${APP}/f/shree-mills/login`, staff)).to).toBe('/');
  });
});

describe('our staff, a factory picked (2026-11-27: its list of apps next, on a computer too)', () => {
  it('its home screen of apps at /factories/<id>/apps, the factory named for the page', async () => {
    expect(await visit(`${APP}/factories/shree-mills/apps`, staff)).toMatchObject({
      status: 200, to: null, served: '/dashboard-app/home/shree-mills', staffFactory: 'shree-mills',
    });
    expect((await visit(`${APP}/factories/shree-mills/apps/`, staff)).served).toMatch(/^\/dashboard-app\/home\/shree-mills\/?$/);   // the request's slash kept
  });

  it('its Stock is the Stock app of its own, for that factory; its pages are the dashboard\'s, as before', async () => {
    expect(await visit(`${APP}/factories/shree-mills/ims/stock?row=R03`, staff)).toMatchObject({
      status: 200, served: '/ims-app/stock?row=R03', staffFactory: 'shree-mills',
    });
    expect((await visit(`${APP}/factories/shree-mills/ims/add`, staff)).served).toBe('/ims-app/add');
    expect((await visit(`${APP}/factories/shree-mills/ims`, staff)).to).toBe('/factories/shree-mills/ims/stock');
    expect((await visit(`${APP}/factories/shree-mills/ims/login`, staff)).to).toBe('/factories/shree-mills/apps');
    expect(await visit(`${APP}/factories/shree-mills/energy`, staff)).toMatchObject({ status: 200, served: null, staffFactory: null });
  });

  it('its Team app is the factory people\'s own, for that factory: the address names it', async () => {
    expect(await visit(`${APP}/factories/shree-mills/attendance`, staff)).toMatchObject({
      status: 200, served: '/attendance-app', staffFactory: 'shree-mills', plain: null,
    });
    expect(await visit(`${APP}/factories/shree-mills/attendance/workers/wkr-1a2b?month=2026-11`, staff)).toMatchObject({
      served: '/attendance-app/workers/wkr-1a2b?month=2026-11', staffFactory: 'shree-mills',
    });
    expect((await visit(`${APP}/factories/shree-mills/attendance/to-fix`, staff)).served).toBe('/attendance-app/to-fix');
    expect((await visit(`${APP}/factories/shree-mills/attendance/month/`, staff)).served).toMatch(/^\/attendance-app\/month\/?$/);
    // the factory the browser names in a header of its own is never taken
    const forged = await visit(`${APP}/factories/shree-mills/attendance`, { ...staff, headers: { [STAFF_FACTORY_HEADER]: 'other-mill' } });
    expect(forged.staffFactory).toBe('shree-mills');
    const asWorker = await visit(`${APP}/attendance`, { ...member, headers: { [STAFF_FACTORY_HEADER]: 'other-mill' } });
    expect(asWorker.staffFactory).toBeNull();
  });

  it('its Alerts is the Alerts app of its own, for that factory (2026-11-28): its alerts, its settings; the dashboard\'s page leads there', async () => {
    expect(await visit(`${APP}/factories/shree-mills/inbox`, staff)).toMatchObject({
      status: 200, to: null, served: '/dashboard-app/alerts/shree-mills', staffFactory: 'shree-mills',
    });
    expect((await visit(`${APP}/factories/shree-mills/inbox/settings`, staff)).served).toBe('/dashboard-app/alerts/shree-mills/settings');
    // its Stop summary tab (2026-12-18), told which factory as its other pages are
    expect(await visit(`${APP}/factories/shree-mills/inbox/stops`, staff)).toMatchObject({ status: 200, served: '/dashboard-app/alerts/shree-mills/stops', staffFactory: 'shree-mills' });
    expect((await visit(`${APP}/factories/shree-mills/inbox/stops/`, staff)).served).toMatch(/^\/dashboard-app\/alerts\/shree-mills\/stops\/?$/);
    expect((await visit(`${APP}/factories/shree-mills/inbox/stops/extra`, staff)).to).toBe('/factories/shree-mills/inbox');
    expect((await visit(`${APP}/factories/shree-mills/inbox/`, staff)).served).toMatch(/^\/dashboard-app\/alerts\/shree-mills\/?$/);
    // anything else under it: its first tab
    expect((await visit(`${APP}/factories/shree-mills/inbox/alerts/ntf-1`, staff)).to).toBe('/factories/shree-mills/inbox');
    // the dashboard's Alerts page (its sidebar tab, an old link): the Alerts app here
    expect((await visit(`${APP}/factories/shree-mills/alerts`, staff)).to).toBe('/factories/shree-mills/inbox');
    expect((await visit(`${APP}/factories/shree-mills/alerts/`, staff)).to).toMatch(/^\/factories\/shree-mills\/inbox\/?$/);   // the request's slash kept
    // a factory's people: a long /inbox address of theirs is their own Alerts app
    expect((await visit(`${APP}/factories/shree-mills/inbox`, member)).to).toBe('/inbox');
  });

  it('the factory is named only by the middleware: never the browser\'s header, never for a factory\'s people', async () => {
    const forged = { headers: { [STAFF_FACTORY_HEADER]: 'other-mill' } };
    const asWorker = await visit(`${APP}/ims/stock`, { ...member, ...forged });
    expect(asWorker.staffFactory).toBeNull();
    expect(asWorker.passed).not.toContain(STAFF_FACTORY_HEADER);
    const asStaff = await visit(`${APP}/factories/shree-mills/ims/stock`, { ...staff, ...forged });
    expect(asStaff.staffFactory).toBe('shree-mills');
    expect((await visit(`${APP}/factories/shree-mills/energy`, { ...staff, ...forged })).passed).not.toContain(STAFF_FACTORY_HEADER);
    // a factory's people: their own factory's apps are at /, where our staff's address of them leads, at once
    expect((await visit(`${APP}/factories/shree-mills/apps`, member)).to).toBe('/');
    expect((await visit(`${APP}/factories/Shree-Mills/apps/`, owner)).to).toBe('/');
    expect((await visit(`${APP}/factories/other-mill/apps`, member)).to).toBe('/');
    expect((await visit(`${APP}/apps`, member)).to).toBe('/');
  });
});

describe('the app\'s address', () => {
  it('stage and a local run have their own', async () => {
    vi.stubEnv('FACTORY_HOST_SUFFIX', '.stage.floorbeat.in');
    expect((await visit('https://dashboard.stage.floorbeat.in/alerts', member)).served).toBe('/factories/shree-mills/alerts');
    vi.stubEnv('FACTORY_HOST_SUFFIX', '');
    vi.stubEnv('DASHBOARD_APP_HOST', 'dashboard.localhost');
    vi.stubEnv('NODE_ENV', 'development');
    expect((await visit('http://dashboard.localhost:3105/', member)).served).toBe('/dashboard-app/home/shree-mills');
    expect((await visit('http://dashboard.localhost:3105/overview', member)).served).toBe('/factories/shree-mills');
  });

  it('only the middleware says where links are plain: the browser\'s own header is dropped everywhere', async () => {
    const sent = { headers: { [PLAIN_LINKS_HEADER]: '1' } };
    const atFactory = await visit('https://shree-mills.floorbeat.in/signup', sent);   // a page it still serves (signed out)
    expect(atFactory.served).toBe('/f/shree-mills/signup');
    expect(atFactory.plain).toBeNull();
    expect(atFactory.passed).not.toContain(PLAIN_LINKS_HEADER);
    const asStaff = await visit(`${APP}/factories/shree-mills/energy`, { ...staff, ...sent });
    expect(asStaff.plain).toBeNull();
    expect(asStaff.passed).not.toContain(PLAIN_LINKS_HEADER);
    expect((await visit(`${APP}/alerts`, member)).passed).toContain(PLAIN_LINKS_HEADER);
  });

  it('a factory\'s own address leads here (below); the alerts app is as it was', async () => {
    expect((await visit('https://shree-mills.floorbeat.in/alerts', member)).location).toBe(`${APP}/factories/shree-mills/alerts`);
    expect((await visit(`${APP}/factories/shree-mills/alerts`, member)).to).toBe('/alerts');
    expect((await visit('https://alerts.floorbeat.in/', member)).served).toBe('/alerts-app');
  });
});

/**
 * Follows the redirects as a browser does, from any of our addresses, until a page answers; `who` is signed in at
 * each address on the way (a factory's own address no longer looks: it leads into the app whoever it is).
 */
async function follow(url: string, who: Who = {}) {
  const hops = [url];
  for (let i = 0; i < 6; i += 1) {
    const r = await visit(hops[hops.length - 1], who);
    if (!r.location) return { ...r, hops };
    hops.push(new URL(r.location, hops[hops.length - 1]).href);
  }
  throw new Error(`no page after ${hops.join(' → ')}`);
}

/**
 * Every address but the staff console's leads into the one app: its sign-in (an email and a password, never a
 * factory ID), then the person's apps; the page asked for is kept (the owner, 2026-12-04: "it is still asking factory
 * id", "taken to dashboard directly, not even the option of selecting apps", "ops.floorbeat.in, is the internal link,
 * only there i dont need updates, rest place i need the new signin flow and pages, for all type of accounts").
 * floorbeat.in's own "Log in" is the website's Worker's (marketing/src/redirect.ts: to this app's /).
 */
describe('every address but the staff console\'s leads into the app (2026-12-04)', () => {
  const MILL = 'https://shree-mills.floorbeat.in';
  const otherMill = { role: 'admin', factoryId: 'other-mill' };

  it('a factory\'s own address, signed out: the app\'s sign-in, in one hop', async () => {
    const r = await follow(`${MILL}/`);
    expect(r.hops).toEqual([`${MILL}/`, `${APP}/factories/shree-mills/apps`]);
    expect(r).toMatchObject({ status: 200, served: '/dashboard-app/login' });
    for (const path of ['/login', '/login/', '/f/shree-mills/login', '/f/shree-mills', '/factories/shree-mills']) {
      expect((await follow(`${MILL}${path}`)).hops, path).toEqual([`${MILL}${path}`, `${APP}/factories/shree-mills/apps`]);
    }
    // the page a link asked for, kept for after the sign-in
    expect((await follow(`${MILL}/login?next=%2Fenergy%3Ffrom%3D2026-11-01`)).hops[1]).toBe(`${APP}/factories/shree-mills/energy?from=2026-11-01`);
    expect((await follow(`${MILL}/energy`)).served).toBe('/dashboard-app/login');
  });

  it('once signed in, the person\'s apps: a factory\'s people their own, our staff that factory\'s', async () => {
    // the sign-in, done, loads the address it was shown at (components/dashboard-app/login-form.tsx)
    expect(afterDashboardSignIn(null, '/factories/shree-mills/apps')).toBe('/factories/shree-mills/apps');
    for (const who of [member, owner]) {
      const r = await follow(`${MILL}/`, who);
      expect(r.hops.slice(1), who.role).toEqual([`${APP}/factories/shree-mills/apps`, `${APP}/`]);
      expect(r.served, who.role).toBe('/dashboard-app/home/shree-mills');
    }
    const asStaff = await follow(`${MILL}/`, staff);
    expect(asStaff.hops.at(-1)).toBe(`${APP}/factories/shree-mills/apps`);
    expect(asStaff.served).toBe('/dashboard-app/home/shree-mills');
    expect(asStaff.staffFactory).toBe('shree-mills');
    // someone of another factory: their own apps
    expect((await follow(`${MILL}/`, otherMill)).served).toBe('/dashboard-app/home/other-mill');
  });

  it('a page of a factory\'s address is the same page in the app, query and all', async () => {
    expect((await follow(`${MILL}/energy?from=2026-11-01`, member)).served).toBe('/factories/shree-mills/energy?from=2026-11-01');
    expect((await follow(`${MILL}/machines/loom-3`, owner)).served).toBe('/factories/shree-mills/machines/loom-3');
    expect((await follow(`${MILL}/results?month=2026-10`, owner)).served).toBe('/factories/shree-mills/results?month=2026-10');
    expect((await follow(`${MILL}/team`, owner)).served).toBe('/factories/shree-mills/team');
    expect((await follow(`${MILL}/login?next=%2Fenergy`, member)).served).toBe('/factories/shree-mills/energy');
    // our staff: that factory's own page of the dashboard
    const asStaff = await follow(`${MILL}/energy`, staff);
    expect(asStaff).toMatchObject({ status: 200, served: null });
    expect(asStaff.hops.at(-1)).toBe(`${APP}/factories/shree-mills/energy`);
    // its alerts: the Alerts app (staff: of that factory)
    expect((await follow(`${MILL}/alerts`, staff)).served).toBe('/dashboard-app/alerts/shree-mills');
  });

  it('the stock app\'s address: Stock in the app', async () => {
    expect((await follow('https://ims.floorbeat.in/stock?row=R03', member)).served).toBe('/ims-app/stock?row=R03');
    expect((await follow('https://ims.floorbeat.in/', member)).served).toBe('/ims-app/stock');
    expect((await follow('https://ims.floorbeat.in/add', member)).served).toBe('/ims-app/add');
    expect((await follow('https://ims.floorbeat.in/login')).served).toBe('/dashboard-app/login');
  });

  it('old app.floorbeat.in links', async () => {
    expect((await follow('https://app.floorbeat.in/f/shree-mills/login', member)).served).toBe('/dashboard-app/home/shree-mills');
    expect((await follow('https://app.floorbeat.in/factories/shree-mills/results?month=2026-10', member)).served)
      .toBe('/factories/shree-mills/results?month=2026-10');
    expect((await follow('https://app.floorbeat.in/f/shree-mills/login', staff)).served).toBe('/dashboard-app/home/shree-mills');
  });

  it('what stays: a factory\'s sign-up, "forgot password" and reset pages, the alerts app, the staff console', async () => {
    expect((await follow(`${MILL}/signup`)).served).toBe('/f/shree-mills/signup');
    expect((await follow(`${MILL}/f/shree-mills/signup`)).served).toBe('/f/shree-mills/signup');
    expect((await follow(`${MILL}/forgot-password`)).served).toBe('/f/shree-mills/forgot-password');
    expect(await follow(`${MILL}/reset-password?token=t`)).toMatchObject({ status: 200, served: null, hops: [`${MILL}/reset-password?token=t`] });
    expect((await visit(`${MILL}/internal`, staff)).status).toBe(404);
    expect((await follow('https://alerts.floorbeat.in/', member)).served).toBe('/alerts-app');
    expect((await follow('https://alerts.floorbeat.in/')).served).toBe('/alerts-app/login');
    expect(await follow('https://ops.floorbeat.in/internal/login')).toMatchObject({ status: 200, hops: ['https://ops.floorbeat.in/internal/login'] });
    expect((await follow('https://ops.floorbeat.in/')).hops.at(-1)).toBe('https://ops.floorbeat.in/internal/login');
  });

  it('stage and dev lead into their own app', async () => {
    vi.stubEnv('FACTORY_HOST_SUFFIX', '.stage.floorbeat.in');
    expect((await visit('https://factory-01.stage.floorbeat.in/')).location).toBe('https://dashboard.stage.floorbeat.in/factories/factory-01/apps');
    expect((await visit('https://ims.stage.floorbeat.in/stock')).location).toBe('https://dashboard.stage.floorbeat.in/ims/stock');
    vi.stubEnv('FACTORY_HOST_SUFFIX', '.dev.floorbeat.in');
    expect((await visit('https://factory-01.dev.floorbeat.in/energy')).location).toBe('https://dashboard.dev.floorbeat.in/factories/factory-01/energy');
  });
});

/**
 * The whole way through, from the links the screens themselves build (lib/dashboard-app.ts): every app opens as an
 * app of its own (the owner, 2026-11-27/28: Stock and Alerts "separate looking app, not inside dashboard"), for our
 * staff on the factory they picked and for a factory's own people alike.
 */
describe('every app opens as an app of its own, from the tiles\' own links', () => {
  it('our staff: the factories, then a factory\'s apps; Alerts, Stock and the dashboard each their own', async () => {
    expect((await visit(`${APP}/`, staff)).served).toBe('/dashboard-app/factories');
    expect((await visit(`${APP}${staffAppsHref('shree-mills')}`, staff)).served).toBe('/dashboard-app/home/shree-mills');
    expect((await visit(`${APP}${staffTileHref('alerts', 'shree-mills')}`, staff)).served).toBe('/dashboard-app/alerts/shree-mills');
    expect((await visit(`${APP}${staffAlertsHref('shree-mills', 'settings')}`, staff)).served).toBe('/dashboard-app/alerts/shree-mills/settings');
    expect((await visit(`${APP}${staffTileHref('stock', 'shree-mills')}`, staff)).served).toBe('/ims-app/stock');
    expect(await visit(`${APP}${staffTileHref('dashboard', 'shree-mills')}`, staff)).toMatchObject({ status: 200, to: null, served: null });
  });

  it('a factory\'s people: their home screen; Alerts, Stock and the dashboard each their own', async () => {
    expect((await visit(`${APP}${APP_HOME}`, member)).served).toBe('/dashboard-app/home/shree-mills');
    expect((await visit(`${APP}${TILE_HREF.alerts}`, member)).served).toBe('/alerts-app');
    expect((await visit(`${APP}${TILE_HREF.stock}`, member)).served).toBe('/ims-app/stock');
    expect((await visit(`${APP}${TILE_HREF.dashboard}`, member)).served).toBe('/factories/shree-mills');
  });
});

describe('a client with several plants (2026-12-20)', () => {
  const companyAdmin = { role: 'admin', factoryId: 'inani-kishangarh', companyId: 'inani' };

  it('each app\'s plant cards and Overall page, at /plants/<app> and /overall/<app>', async () => {
    for (const app of ['alerts', 'dashboard', 'stock', 'attendance']) {
      expect(await visit(`${APP}/plants/${app}`, companyAdmin), app).toMatchObject({ status: 200, served: `/dashboard-app/plants/${app}` });
      expect(await visit(`${APP}/overall/${app}`, companyAdmin), app).toMatchObject({ status: 200, served: `/dashboard-app/overall/${app}` });
    }
    // with no app named: the dashboard's
    expect((await visit(`${APP}/plants`, companyAdmin)).to).toBe('/plants/dashboard');
    expect((await visit(`${APP}/overall`, companyAdmin)).to).toBe('/overall/dashboard');
    // anyone else is told there what they have (the pages send a person with one plant on to the app)
    expect((await visit(`${APP}/plants/attendance`, owner)).served).toBe('/dashboard-app/plants/attendance');
    // an app that is none of the four is a page of the dashboard like any other (not found there)
    expect((await visit(`${APP}/plants/energy`, companyAdmin)).served).toBe('/factories/inani-kishangarh/plants/energy');
  });

  it('a company\'s admin opens another plant\'s dashboard at its long address, its links long (not marked plain)', async () => {
    const res = await visit(`${APP}/factories/inani-makrana`, companyAdmin);
    expect(res).toMatchObject({ status: 200, to: null, served: null });
    expect(res.plain).toBeNull();
    expect((await visit(`${APP}/factories/inani-makrana/energy?date=2026-12-19`, companyAdmin))).toMatchObject({ status: 200, to: null });
  });

  it('the apps\' long addresses of another plant lead to the app itself (its own plant filter)', async () => {
    expect((await visit(`${APP}/factories/inani-makrana/attendance/workers`, companyAdmin)).to).toBe('/attendance');
    expect((await visit(`${APP}/factories/inani-makrana/ims/stock`, companyAdmin)).to).toBe('/ims');
    expect((await visit(`${APP}/factories/inani-makrana/inbox`, companyAdmin)).to).toBe('/inbox');
    expect((await visit(`${APP}/factories/inani-makrana/apps`, companyAdmin)).to).toBe('/');
  });

  it('their own plant\'s long address is still its plain one', async () => {
    expect((await visit(`${APP}/factories/inani-kishangarh/energy`, companyAdmin)).to).toBe('/energy');
  });

  it('anyone else keeps to their own plant: an employee, an admin of a factory under no company', async () => {
    expect((await visit(`${APP}/factories/inani-makrana`, { role: 'employee', factoryId: 'inani-kishangarh', companyId: 'inani' })).to).toBe('/');
    expect((await visit(`${APP}/factories/inani-makrana`, owner)).to).toBe('/');
  });
});
