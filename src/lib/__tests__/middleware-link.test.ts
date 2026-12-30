/**
 * link.floorbeat.in (middleware.ts, lib/hosts.ts): the pages behind a WhatsApp message's button, for anybody who has the
 * link. They are at that address and at no other, nothing else is there, and nobody is asked to sign in or given a cookie.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { factoryFromHost, factorySubdomainProblem, isLinkHost } from '@/lib/hosts';
import { middleware } from '@/middleware';

const LINK = '3f9c1a7e-b24Qm7xK2pLr8vTn4YcWz6HdA';
const visit = async (url: string, init: { method?: string; cookie?: string } = {}) => {
  const res = await middleware(new NextRequest(new URL(url), { method: init.method ?? 'GET', headers: init.cookie ? { cookie: init.cookie } : {} }));
  return { status: res.status, to: res.headers.get('location'), serves: res.headers.get('x-middleware-rewrite'), cookies: res.headers.get('set-cookie'), res };
};
const before = { ...process.env };

beforeEach(() => {
  process.env.FACTORY_HOST_SUFFIX = '.floorbeat.in';
  process.env.MARKETING_URL = 'https://floorbeat.in';
});
afterEach(() => { process.env = { ...before }; });

describe('the address', () => {
  it('is link.<suffix> in each environment, or the one named for a local run; and is never a factory\'s', () => {
    expect(isLinkHost('link.floorbeat.in', '.floorbeat.in')).toBe(true);
    expect(isLinkHost('LINK.floorbeat.in:443', 'floorbeat.in')).toBe(true);
    expect(isLinkHost('link.stage.floorbeat.in', '.stage.floorbeat.in')).toBe(true);
    expect(isLinkHost('link.stage.floorbeat.in', '.floorbeat.in')).toBe(false);
    expect(isLinkHost('link.localhost:3105', '', 'link.localhost')).toBe(true);
    for (const other of ['dashboard.floorbeat.in', 'mylink.floorbeat.in', 'link.evil.in', '', null, undefined]) expect(isLinkHost(other, '.floorbeat.in')).toBe(false);
    expect(isLinkHost('link.floorbeat.in', '')).toBe(false);
    expect(factoryFromHost('link.floorbeat.in', '.floorbeat.in')).toBeNull();
    for (const id of ['link', 'links']) expect(factorySubdomainProblem(id)).toMatch(/kept for FloorBeat itself/);
  });

  it('a stop\'s page is served there, opened or sent, with no sign-in and no cookie', async () => {
    for (const method of ['GET', 'POST']) {
      const seen = await visit(`https://link.floorbeat.in/stop/${LINK}?done=saved`, { method });
      expect(seen.serves).toBe(`https://link.floorbeat.in/link/stop/${LINK}?done=saved`);
      expect(seen.cookies).toBeNull();
      expect(seen.to).toBeNull();
    }
  });

  it('so is a truck\'s, and its photo', async () => {
    for (const path of [`/truck/${LINK}`, `/truck/${LINK}/photo`]) {
      const seen = await visit(`https://link.floorbeat.in${path}`);
      expect([seen.serves, seen.cookies], path).toEqual([`https://link.floorbeat.in/link${path}`, null]);
    }
  });

  it('the same for somebody who is signed in to the app in that browser', async () => {
    const seen = await visit(`https://link.floorbeat.in/stop/${LINK}`, { cookie: 'esp_access=x; esp_refresh=y' });
    expect(seen.serves).toBe(`https://link.floorbeat.in/link/stop/${LINK}`);
  });

  it('anything else there goes to the website; without one, not found', async () => {
    for (const path of ['/', '/stop', '/stop/', `/stop/${LINK}/more`, `/stop/${LINK}/photo`, '/truck/', `/truck/${LINK}/photo/more`, `/truck/${LINK}/more`, '/internal', '/factories/mill', `/link/stop/${LINK}`, '/login']) {
      const seen = await visit(`https://link.floorbeat.in${path}`);
      expect([seen.status, seen.to], path).toEqual([307, 'https://floorbeat.in/']);
    }
    delete process.env.MARKETING_URL;
    expect((await visit('https://link.floorbeat.in/')).status).toBe(404);
  });

  it('and these pages are at no other address', async () => {
    for (const host of ['dashboard.floorbeat.in', 'alerts.floorbeat.in', 'ops.floorbeat.in', 'inani-marbles.floorbeat.in']) {
      for (const path of [`/link/stop/${LINK}`, '/link']) expect((await visit(`https://${host}${path}`)).status, host + path).toBe(404);
      expect((await visit(`https://${host}/stop/${LINK}`)).serves ?? '', host).not.toContain('/link/');
    }
  });
});
