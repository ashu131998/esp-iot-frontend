import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { factoryAddressTarget, imsAddressTarget } from '@/lib/one-app';
import { middleware } from '@/middleware';

/**
 * The addresses (middleware.ts + lib/hosts.ts + lib/one-app.ts): <factory>.floorbeat.in leads into the one FloorBeat
 * app at that factory (its sign-in and pages are the app's since 2026-12-04, for every kind of account), keeping only
 * its sign-up, "forgot password" and reset pages; superadmin.floorbeat.in takes the super admin only and
 * admin.floorbeat.in FloorBeat's staff, each sent to their own otherwise; ops is as it was.
 */
const SECRET = 'middleware-hosts-test-secret-32-characters';

async function session(role: string, factoryId: string | null = null) {
  return new SignJWT({ typ: 'access', role, factory_id: factoryId, username: 'u' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('u1')
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(SECRET));
}

async function visit(url: string, { role, factoryId = null, refresh = false }: { role?: string; factoryId?: string | null; refresh?: boolean } = {}) {
  const cookies = [];
  if (role) cookies.push(`esp_access=${await session(role, factoryId)}`);
  if (refresh) cookies.push('esp_refresh=r1');
  const res = await middleware(new NextRequest(new URL(url), { headers: cookies.length ? { cookie: cookies.join('; ') } : {} }));
  const location = res.headers.get('location');
  const rewrite = res.headers.get('x-middleware-rewrite');
  const local = (u: string) => new URL(u).href.replace(new URL(u).origin, '');
  // to: where the browser is sent; served: the app's own page answering at this address (a rewrite)
  return { status: res.status, to: location ? local(location) : null, location, served: rewrite ? local(rewrite) : null };
}

beforeEach(() => {
  vi.stubEnv('JWT_ACCESS_SECRET', SECRET);
  vi.stubEnv('FACTORY_HOST_SUFFIX', '.floorbeat.in');
  vi.stubEnv('INTERNAL_STAFF_HOSTNAMES', 'ops.floorbeat.in,admin.floorbeat.in,superadmin.floorbeat.in');
  vi.stubEnv('STAFF_HOST_ROLES', 'superadmin.floorbeat.in=super_admin;admin.floorbeat.in=internal_admin,internal_viewer');
  vi.stubEnv('MARKETING_URL', 'https://floorbeat.in');
});
afterEach(() => vi.unstubAllEnvs());

const MILL = 'https://shree-mills.floorbeat.in';
const APP = 'https://dashboard.floorbeat.in';
const APPS = `${APP}/factories/shree-mills/apps`;

describe('where a factory\'s own address leads in the app (lib/one-app.ts)', () => {
  it('its root and its sign-in: the factory\'s apps (the app\'s sign-in first, when signed out)', () => {
    for (const path of ['/', '', '/login', '/login/', '/f/shree-mills', '/f/shree-mills/login', '/factories/shree-mills', '/factories/Shree-Mills/']) {
      expect(factoryAddressTarget('shree-mills', path, ''), path).toBe('/factories/shree-mills/apps');
    }
    expect(factoryAddressTarget('Shree-Mills', '/', '')).toBe('/factories/shree-mills/apps');
  });

  it('its sign-in with the page asked for: that page, once signed in', () => {
    expect(factoryAddressTarget('shree-mills', '/login', '?next=%2Fenergy')).toBe('/factories/shree-mills/energy');
    expect(factoryAddressTarget('shree-mills', '/login', '?next=%2Fenergy%3Ffrom%3D1')).toBe('/factories/shree-mills/energy?from=1');
    expect(factoryAddressTarget('shree-mills', '/f/shree-mills/login', '?next=%2Fmachines%2Floom-3')).toBe('/factories/shree-mills/machines/loom-3');
    // an older long address as the page: the same page
    expect(factoryAddressTarget('shree-mills', '/login', '?next=%2Ffactories%2Fshree-mills%2Fenergy')).toBe('/factories/shree-mills/energy');
    // nothing usable: the factory's apps
    for (const next of ['', '?next=', '?next=%2F', '?next=%2Flogin', '?next=%2F%2Fevil.com', '?next=https%3A%2F%2Fevil.com', '?next=%2Fsignup']) {
      expect(factoryAddressTarget('shree-mills', '/login', next), next).toBe('/factories/shree-mills/apps');
    }
  });

  it('its pages: the same page at the factory\'s long address, query kept', () => {
    expect(factoryAddressTarget('shree-mills', '/energy', '?from=2026-11-01')).toBe('/factories/shree-mills/energy?from=2026-11-01');
    expect(factoryAddressTarget('shree-mills', '/machines/m-07', '')).toBe('/factories/shree-mills/machines/m-07');
    expect(factoryAddressTarget('shree-mills', '/factories/shree-mills/energy', '?from=1')).toBe('/factories/shree-mills/energy?from=1');
    expect(factoryAddressTarget('shree-mills', '/alerts', '')).toBe('/factories/shree-mills/alerts');
  });

  it('another factory\'s long address here: this factory\'s apps', () => {
    expect(factoryAddressTarget('shree-mills', '/factories/other-mill/energy', '')).toBe('/factories/shree-mills/apps');
    expect(factoryAddressTarget('shree-mills', '/f/other-mill/login', '')).toBe('/factories/shree-mills/apps');
    expect(factoryAddressTarget('shree-mills', '/factories/%E0%A4%A/x', '')).toBe('/factories/shree-mills/apps');   // a broken escape
  });

  it('what stays on the factory\'s address: sign-up, "forgot password", reset; the console is refused there', () => {
    for (const path of ['/signup', '/forgot-password/', '/reset-password', '/f/shree-mills/signup', '/factories/shree-mills/forgot-password', '/internal', '/internal/boards']) {
      expect(factoryAddressTarget('shree-mills', path, ''), path).toBeNull();
    }
  });

  it('never an ID no factory can have', () => {
    for (const id of ['', '//evil.com', 'a/b', 'a b', 'x'.repeat(65), '..']) expect(factoryAddressTarget(id, '/', ''), id).toBeNull();
  });
});

describe('where the stock app\'s address leads in the app (lib/one-app.ts)', () => {
  it('its screens: Stock\'s', () => {
    expect(imsAddressTarget('/stock', '?row=R03')).toBe('/ims/stock?row=R03');
    expect(imsAddressTarget('/add', '')).toBe('/ims/add');
    expect(imsAddressTarget('/ims-app/stock', '')).toBe('/ims/stock');
    expect(imsAddressTarget('/reset-password', '?token=t')).toBe('/reset-password?token=t');
  });

  it('the rest: Stock', () => {
    for (const path of ['/', '/ims-app', '/login', '/signup', '/internal', '/f/x/login', '/factories/x', '/scan']) {
      expect(imsAddressTarget(path, '?a=1'), path).toBe('/ims/stock');
    }
  });
});

describe('a factory\'s own address leads into the app, for every kind of account (2026-12-04)', () => {
  it('the same for everyone: the address no longer looks at who is signed in', async () => {
    for (const who of [{}, { role: 'admin', factoryId: 'shree-mills' }, { role: 'employee', factoryId: 'shree-mills' }, { role: 'super_admin' }, { role: 'admin', factoryId: 'other-mill', refresh: true }]) {
      expect(await visit(`${MILL}/`, who), JSON.stringify(who)).toMatchObject({ status: 307, location: APPS });
      expect((await visit(`${MILL}/energy?from=2026-11-01`, who)).location).toBe(`${APP}/factories/shree-mills/energy?from=2026-11-01`);
    }
  });

  it('its sign-in is the app\'s: no factory ID asked, the page asked for kept', async () => {
    expect((await visit(`${MILL}/login`)).location).toBe(APPS);
    expect((await visit(`${MILL}/login?next=%2Fenergy`)).location).toBe(`${APP}/factories/shree-mills/energy`);
    expect((await visit(`${MILL}/f/shree-mills/login?next=%2Fenergy`)).location).toBe(`${APP}/factories/shree-mills/energy`);
  });

  it('its sign-up, "forgot password" and reset pages stay; the staff console is not here', async () => {
    expect((await visit(`${MILL}/signup`)).served).toBe('/f/shree-mills/signup');
    expect((await visit(`${MILL}/forgot-password/`)).served).toMatch(/^\/f\/shree-mills\/forgot-password\/?$/);   // Next keeps the slash, then drops it
    expect(await visit(`${MILL}/reset-password?token=t`)).toMatchObject({ status: 200, to: null, served: null });
    expect((await visit(`${MILL}/f/shree-mills/signup`)).to).toBe('/signup');   // its long form: the plain one
    expect((await visit(`${MILL}/internal`, { role: 'super_admin' })).status).toBe(404);
  });

  it('the address is the Host header when nextUrl says otherwise (next dev puts localhost there); a port is kept', async () => {
    const res = await middleware(new NextRequest(new URL('http://localhost:3005/'), { headers: { host: 'shree-mills.floorbeat.in' } }));
    expect(res.headers.get('location')).toBe('http://dashboard.floorbeat.in/factories/shree-mills/apps');
    const local = await middleware(new NextRequest(new URL('http://localhost:3005/energy'), { headers: { host: 'shree-mills.floorbeat.in:3005' } }));
    expect(local.headers.get('location')).toBe('http://dashboard.floorbeat.in:3005/factories/shree-mills/energy');
    // a local run that names the app's address: that one, its port as named
    vi.stubEnv('DASHBOARD_APP_HOST', 'dashboard.localhost:3105');
    const named = await middleware(new NextRequest(new URL('http://localhost:3005/'), { headers: { host: 'shree-mills.floorbeat.in:3005' } }));
    expect(named.headers.get('location')).toBe('http://dashboard.localhost:3105/factories/shree-mills/apps');
    const staff = await middleware(new NextRequest(new URL('http://localhost:3005/internal'), {
      headers: { host: 'superadmin.floorbeat.in', cookie: `esp_access=${await session('internal_admin')}` },
    }));
    expect(staff.headers.get('location')).toBe('http://admin.floorbeat.in/internal');
    const staffLocal = await middleware(new NextRequest(new URL('http://localhost:3005/internal'), {
      headers: { host: 'superadmin.floorbeat.in:3005', cookie: `esp_access=${await session('internal_admin')}` },
    }));
    expect(staffLocal.headers.get('location')).toBe('http://admin.floorbeat.in:3005/internal');   // a port is kept
  });

  it('FloorBeat\'s own addresses are not factories', async () => {
    expect((await visit('https://app.floorbeat.in/')).location).toBe('https://floorbeat.in/');
    expect((await visit('https://admin.floorbeat.in/')).to).toBe('/internal/login');
  });
});

describe('app.floorbeat.in is gone: old links lead into the app', () => {
  const OLD = 'https://app.floorbeat.in';
  beforeEach(() => vi.stubEnv('STAFF_URL', 'https://ops.floorbeat.in/internal'));

  it('a factory\'s pages and sign-in, any case, query kept', async () => {
    expect((await visit(`${OLD}/f/shree-mills/login`)).location).toBe(APPS);
    expect((await visit(`${OLD}/f/shree-mills`)).location).toBe(APPS);
    expect((await visit(`${OLD}/f/shree-mills/login?next=%2Fenergy`)).location).toBe(`${APP}/factories/shree-mills/energy`);
    expect((await visit(`${OLD}/factories/Shree-Mills/energy?from=2026-11-01`)).location).toBe(`${APP}/factories/shree-mills/energy?from=2026-11-01`);
    // an ID that cannot be an address of its own has its pages in the app all the same
    expect((await visit(`${OLD}/f/mill_01/login`)).location).toBe(`${APP}/factories/mill_01/apps`);
    expect((await visit('https://esp-iot-frontend-app.ashu131998.workers.dev/f/shree-mills/login')).location).toBe(APPS);
  });

  it('its sign-up and "forgot password" at the factory\'s address; reset links: a factory account\'s there, a staff account\'s to the staff console', async () => {
    expect((await visit(`${OLD}/f/shree-mills/signup`)).location).toBe('https://shree-mills.floorbeat.in/signup');
    expect((await visit(`${OLD}/f/shree-mills/forgot-password`)).location).toBe('https://shree-mills.floorbeat.in/forgot-password');
    expect((await visit(`${OLD}/reset-password?token=t1&factory=shree-mills`)).location)
      .toBe('https://shree-mills.floorbeat.in/reset-password?token=t1&factory=shree-mills');
    expect((await visit(`${OLD}/reset-password?token=t2`)).location).toBe('https://ops.floorbeat.in/reset-password?token=t2');
  });

  it('anything else, and what is no factory ID, go to the website', async () => {
    expect((await visit(`${OLD}/`)).location).toBe('https://floorbeat.in/');
    expect((await visit(`${OLD}/internal`)).location).toBe('https://floorbeat.in/');
    expect((await visit(`${OLD}/f/%2F%2Fevil.com/login`)).location).toBe('https://floorbeat.in/');
    expect((await visit(`${OLD}/f/a%20b/login`)).location).toBe('https://floorbeat.in/');
  });

  it('without factory addresses (a local run) the app\'s pages are as before', async () => {
    vi.stubEnv('FACTORY_HOST_SUFFIX', '');
    expect(await visit('https://stage-app.floorbeat.in/f/shree-mills/login')).toMatchObject({ status: 200, to: null });
  });
});

describe('stage and dev lead into their own app too', () => {
  it('<factory>.stage.floorbeat.in on the stage customer Worker: that factory in dashboard.stage.floorbeat.in', async () => {
    vi.stubEnv('FACTORY_HOST_SUFFIX', '.stage.floorbeat.in');
    vi.stubEnv('MARKETING_URL', 'https://stage-www.floorbeat.in');
    const STAGE_APPS = 'https://dashboard.stage.floorbeat.in/factories/factory-01/apps';
    expect((await visit('https://factory-01.stage.floorbeat.in/')).location).toBe(STAGE_APPS);
    expect((await visit('https://factory-01.stage.floorbeat.in/', { role: 'admin', factoryId: 'factory-01' })).location).toBe(STAGE_APPS);
    // its old address forwards there; its bare environment address goes to its website
    expect((await visit('https://stage-app.floorbeat.in/f/factory-01/login')).location).toBe(STAGE_APPS);
    expect((await visit('https://stage.floorbeat.in/')).location).toBe('https://stage-www.floorbeat.in/');
  });
});

describe('the staff addresses (unchanged: the staff console keeps its own sign-in and pages)', () => {
  it('superadmin.floorbeat.in: the super admin only; staff are sent to admin', async () => {
    expect(await visit('https://superadmin.floorbeat.in/internal/boards', { role: 'super_admin' })).toMatchObject({ status: 200, to: null });
    expect((await visit('https://superadmin.floorbeat.in/internal', { role: 'internal_admin' })).location).toBe('https://admin.floorbeat.in/internal');
  });

  it('admin.floorbeat.in: staff only; the super admin is sent to superadmin', async () => {
    expect(await visit('https://admin.floorbeat.in/internal/factories', { role: 'internal_viewer' })).toMatchObject({ status: 200, to: null });
    expect((await visit('https://admin.floorbeat.in/internal', { role: 'super_admin' })).location).toBe('https://superadmin.floorbeat.in/internal');
  });

  it('ops takes every staff role, as before; a factory\'s people go home', async () => {
    expect((await visit('https://ops.floorbeat.in/internal', { role: 'internal_viewer' })).status).toBe(200);
    expect((await visit('https://ops.floorbeat.in/internal', { role: 'super_admin' })).status).toBe(200);
    expect((await visit('https://admin.floorbeat.in/internal', { role: 'admin', factoryId: 'shree-mills' })).to).toBe('/factories/shree-mills');
  });

  it('ops\' own sign-in, signed out: as it was, never the app\'s', async () => {
    expect((await visit('https://ops.floorbeat.in/')).to).toBe('/internal/login');
    expect(await visit('https://ops.floorbeat.in/internal/login')).toMatchObject({ status: 200, to: null, served: null });
    expect((await visit('https://ops.floorbeat.in/internal/boards')).to).toBe('/internal/login?next=%2Finternal%2Fboards');
  });
});
