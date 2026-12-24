import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RESERVED_SUBDOMAINS, factoryFromHost, imsAppHost, isImsAppHost } from '@/lib/hosts';
import { middleware } from '@/middleware';

/**
 * FloorBeat IMS, the stock app (middleware.ts + lib/hosts.ts + lib/one-app.ts): ims.floorbeat.in leads into the
 * FloorBeat app's Stock since 2026-12-04 (one sign-in, the person's apps); its screens are served from /ims-app/…
 * inside the app (and at its own address only where a local run has no app address).
 */
const SECRET = 'middleware-ims-app-test-secret-32-chars';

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
  return { status: res.status, location, to: location ? local(location) : null, served: rewrite ? local(rewrite) : null, csp: res.headers.get('content-security-policy') ?? '', policy: res.headers.get('permissions-policy') ?? '' };
}

beforeEach(() => {
  vi.stubEnv('JWT_ACCESS_SECRET', SECRET);
  vi.stubEnv('FACTORY_HOST_SUFFIX', '.floorbeat.in');
  vi.stubEnv('INTERNAL_STAFF_HOSTNAMES', 'ops.floorbeat.in,admin.floorbeat.in,superadmin.floorbeat.in');
  vi.stubEnv('MARKETING_URL', 'https://floorbeat.in');
  vi.stubEnv('NODE_ENV', 'production');
});
afterEach(() => vi.unstubAllEnvs());

const IMS = 'https://ims.floorbeat.in';
// somebody of the factory who has the stock: its operator (a worker's sign-in opens their alerts and the Team app alone,
// which the FloorBeat app's own tests cover: middleware-dashboard-app.test.ts)
const member = { role: 'operator', factoryId: 'shree-tiles' };

describe('the address', () => {
  it('is ims.<suffix>, or the one named for a local run; never a factory', () => {
    expect(imsAppHost('.floorbeat.in')).toBe('ims.floorbeat.in');
    expect(imsAppHost('.stage.floorbeat.in')).toBe('ims.stage.floorbeat.in');
    expect(imsAppHost('')).toBeNull();
    expect(isImsAppHost('IMS.floorbeat.in:443', '.floorbeat.in')).toBe(true);
    expect(isImsAppHost('ims.localhost:3105', null, 'ims.localhost')).toBe(true);
    expect(isImsAppHost('dashboard.floorbeat.in', '.floorbeat.in')).toBe(false);
    expect(RESERVED_SUBDOMAINS.has('ims')).toBe(true);
    expect(factoryFromHost('ims.floorbeat.in', '.floorbeat.in')).toBeNull();
  });
});

describe('the address leads into the FloorBeat app\'s Stock, whoever it is (the owner, 2026-12-04)', () => {
  const APP = 'https://dashboard.floorbeat.in';
  const staff = { role: 'super_admin', factoryId: null };

  it('its screens are Stock\'s screens in the app, query kept; the rest opens Stock', async () => {
    for (const who of [{}, member, staff, { refresh: true }]) {
      expect(await visit(`${IMS}/`, who), JSON.stringify(who)).toMatchObject({ status: 307, location: `${APP}/ims/stock`, served: null });
      expect((await visit(`${IMS}/stock?spec.colour=grey`, who)).location).toBe(`${APP}/ims/stock?spec.colour=grey`);
      expect((await visit(`${IMS}/add`, who)).location).toBe(`${APP}/ims/add`);
    }
    expect((await visit(`${IMS}/ims-app/stock`, member)).location).toBe(`${APP}/ims/stock`);
    for (const path of ['/login', '/signup', '/internal', '/internal/factories', '/f/shree-tiles/login', '/factories/shree-tiles', '/ims-app']) {
      expect((await visit(`${IMS}${path}`)).location, path).toBe(`${APP}/ims/stock`);
    }
    expect((await visit(`${IMS}/reset-password?token=t`)).location).toBe(`${APP}/reset-password?token=t`);
  });

  it('stage and a local run: their own app', async () => {
    vi.stubEnv('FACTORY_HOST_SUFFIX', '.stage.floorbeat.in');
    expect((await visit('https://ims.stage.floorbeat.in/stock')).location).toBe('https://dashboard.stage.floorbeat.in/ims/stock');
    vi.stubEnv('FACTORY_HOST_SUFFIX', '');
    vi.stubEnv('IMS_APP_HOST', 'ims.localhost');
    vi.stubEnv('DASHBOARD_APP_HOST', 'dashboard.localhost');
    const res = await middleware(new NextRequest(new URL('http://ims.localhost:3105/add'), { headers: { host: 'ims.localhost:3105' } }));
    expect(res.headers.get('location')).toBe('http://dashboard.localhost:3105/ims/add');
  });

  it('with no app address at all (a local run of the IMS alone), its own screens as before', async () => {
    vi.stubEnv('FACTORY_HOST_SUFFIX', '');
    vi.stubEnv('IMS_APP_HOST', 'ims.localhost');
    expect(await visit('http://ims.localhost/stock')).toMatchObject({ served: '/ims-app/login', to: null });
    expect(await visit('http://ims.localhost/stock?row=R03', member)).toMatchObject({ served: '/ims-app/stock?row=R03', to: null });
  });

  it('elsewhere, /ims-app is not an IMS address', async () => {
    const r = await visit('https://shree-tiles.floorbeat.in/ims-app', member);
    expect(r.served).not.toBe('/ims-app');
  });
});

describe('stock photos (straight from and to R2)', () => {
  const part = (csp: string, name: string) => csp.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${name} `)) ?? '';
  const STOCK = 'https://dashboard.floorbeat.in/ims/stock';

  it('the stock\'s screens may show and upload them', async () => {
    const { csp } = await visit(STOCK, member);
    expect(part(csp, 'img-src')).toContain('https://*.r2.cloudflarestorage.com');
    expect(part(csp, 'connect-src')).toContain('https://*.r2.cloudflarestorage.com');
  });

  it('a bucket behind its own address, when set', async () => {
    vi.stubEnv('IMS_PHOTO_ORIGIN', 'https://photos.example.com');
    const { csp } = await visit(STOCK, member);
    expect(part(csp, 'img-src')).toContain('https://photos.example.com');
    expect(part(csp, 'img-src')).not.toContain('r2.cloudflarestorage.com');
  });

  it('every page of ours may (the dashboard reaches its Stock tab without loading a new page)', async () => {
    const { csp } = await visit('https://dashboard.floorbeat.in/overview', member);
    expect(part(csp, 'connect-src')).toContain('https://*.r2.cloudflarestorage.com');
    expect(part(csp, 'img-src')).toContain('https://*.r2.cloudflarestorage.com');
    // nothing looser: default-src stays our own
    expect(part(csp, 'default-src')).toBe("default-src 'self'");
  });
});

describe('the camera', () => {
  it('is allowed for the page itself on every page (QR codes, stock photos), and nothing else is', async () => {
    const pages = ['/ims/stock', '/ims/add', '/', '/overview', '/inbox'].map((p) => `https://dashboard.floorbeat.in${p}`);
    for (const url of [...pages, 'https://alerts.floorbeat.in/']) {
      expect((await visit(url, member)).policy, url).toBe('camera=(self), microphone=(), geolocation=(), browsing-topics=()');
    }
    // what a factory's own address still serves (its sign-up, signed out)
    expect((await visit('https://shree-tiles.floorbeat.in/signup')).policy).toBe('camera=(self), microphone=(), geolocation=(), browsing-topics=()');
  });

  it('the add screen is served from the IMS app inside', async () => {
    expect(await visit('https://dashboard.floorbeat.in/ims/add', member)).toMatchObject({ served: '/ims-app/add', to: null });
  });
});

describe('the FloorBeat app\'s Stock (IMS as an app of its own inside it, 2026-11-27)', () => {
  const APP = 'https://dashboard.example.com';
  beforeEach(() => vi.stubEnv('DASHBOARD_APP_HOST', 'dashboard.example.com'));
  const part = (csp: string, name: string) => csp.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${name} `)) ?? '';

  it('/ims… in the app is the IMS app\'s screens for the person\'s own factory, one sign-in for both', async () => {
    expect(await visit(`${APP}/ims`, member)).toMatchObject({ to: '/ims/stock', served: null });
    expect(await visit(`${APP}/ims/stock?row=3`, member)).toMatchObject({ served: '/ims-app/stock?row=3', to: null });
    expect(await visit(`${APP}/ims/add`, member)).toMatchObject({ served: '/ims-app/add', to: null });
  });

  it('the home screen, opened first, already allows what Stock needs (the app moves there without a new page)', async () => {
    const overview = await visit(`${APP}/`, member);
    expect(overview.policy).toContain('camera=(self)');
    expect(overview.policy).toContain('microphone=()');
    expect(part(overview.csp, 'connect-src')).toContain('https://*.r2.cloudflarestorage.com');
    expect(part(overview.csp, 'img-src')).toContain('https://*.r2.cloudflarestorage.com');
  });
});
