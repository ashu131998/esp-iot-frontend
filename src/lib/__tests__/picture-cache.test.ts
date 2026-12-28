/**
 * The /api/v1 proxy hands on how long a picture may be kept by the browser (a list shows the same small copies again and
 * again), and says nothing of the kind for anything else: a factory's figures are never kept.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { GET } = await import('@/app/api/v1/[...path]/route');

beforeEach(() => { vi.stubEnv('API_INTERNAL_URL', 'http://api.test'); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function through(headers: Record<string, string>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => { asked.push(String(url)); return new Response('x', { status: 200, headers }); }));
  const path = 'factories/mill/cameras/cam-1/pictures/42';
  const req = new NextRequest(`https://mill.example.com/api/v1/${path}?small=1`, { headers: { cookie: 'esp_access=a', host: 'mill.example.com' } });
  const res = await GET(req, { params: Promise.resolve({ path: path.split('/') }) });
  return { res, asked };
}

describe('the proxy', () => {
  it('a picture: kept as long as the API says; asked for with its small=1', async () => {
    const { res, asked } = await through({ 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400' });
    expect([res.status, res.headers.get('content-type'), res.headers.get('cache-control')]).toEqual([200, 'image/jpeg', 'private, max-age=86400']);
    expect(asked).toEqual(['http://api.test/v1/factories/mill/cameras/cam-1/pictures/42?small=1']);
  });

  it('anything else, or a picture the API says nothing of: nothing said', async () => {
    expect((await through({ 'content-type': 'application/json', 'cache-control': 'private, max-age=86400' })).res.headers.get('cache-control')).toBe(null);
    expect((await through({ 'content-type': 'image/jpeg' })).res.headers.get('cache-control')).toBe(null);
  });
});
