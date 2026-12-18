/**
 * POST /api/auth/otp/verify (app/api/auth/otp/verify/route.ts): signing in with the code sent on
 * WhatsApp, through the BFF. A sign-in sets the session cookies; a choice of plants comes back as it
 * is; a refusal keeps its reason and `tries_left`; no CSRF token, no call.
 */
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', () => ({ fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a) }));

const { POST } = await import('@/app/api/auth/otp/verify/route');

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const post = (body: unknown, { csrf = true }: { csrf?: boolean } = {}) =>
  new NextRequest(new URL('https://dashboard.floorbeat.in/api/auth/otp/verify'), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(csrf ? { cookie: 'esp_csrf=tok-1', 'x-csrf-token': 'tok-1' } : {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const TOKENS = { access_token: 'acc.ess.tok', refresh_token: 'ref.resh.tok', expires_in: 900, user: { user_id: 'u1', factory_id: 'inani', role: 'admin', phone: '+919876543210' } };

afterEach(() => fetchWithSignal.mockReset());

describe('signing in with a WhatsApp code', () => {
  it('signs in: the session cookies and the user; only the number, code and plant go on', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, TOKENS));
    const res = await POST(post({ phone: '+919876543210', code: '042913', other: 'dropped' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: TOKENS.user });
    const cookies = res.headers.get('set-cookie') ?? '';
    expect(cookies).toContain('esp_access=acc.ess.tok');
    expect(cookies).toContain('esp_refresh=ref.resh.tok');
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(String(url)).toMatch(/\/v1\/auth\/otp\/verify$/);
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ phone: '+919876543210', code: '042913', factory_id: null });
  });

  it('a choice of plants comes back as it is, with no cookies; the chosen plant goes on', async () => {
    const choose = [{ factory_id: 'inani', name: 'Inani Marbles' }, { factory_id: 'inani-2', name: 'Inani Unit 2' }];
    fetchWithSignal.mockResolvedValueOnce(answer(409, { error: 'This number signs in at more than one factory: pick one', choose }));
    const res = await POST(post({ phone: '+919876543210', code: '042913' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'This number signs in at more than one factory: pick one', choose });
    expect(res.headers.get('set-cookie')).toBeNull();
    fetchWithSignal.mockResolvedValueOnce(answer(200, TOKENS));
    await POST(post({ phone: '+919876543210', code: '042913', factory_id: 'inani-2' }));
    expect(JSON.parse((fetchWithSignal.mock.calls[1][1] as RequestInit).body as string)).toMatchObject({ factory_id: 'inani-2' });
  });

  it('a wrong code keeps its reason and the tries left; other refusals their reason', async () => {
    fetchWithSignal.mockResolvedValueOnce(answer(401, { error: 'Wrong or expired code', tries_left: 3 }));
    let res = await POST(post({ phone: '+919876543210', code: '000000' }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Wrong or expired code', tries_left: 3 });
    fetchWithSignal.mockResolvedValueOnce(answer(403, { error: 'Account disabled' }));
    res = await POST(post({ phone: '+919876543210', code: '000000' }));
    expect(await res.json()).toEqual({ error: 'Account disabled' });
    fetchWithSignal.mockResolvedValueOnce(new Response('oops', { status: 500 }));
    res = await POST(post({ phone: '+919876543210', code: '000000' }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Wrong or expired code' });
  });

  it('no CSRF token: refused before any call; a bad body too; the API away, or no tokens: 502, no cookies', async () => {
    expect((await POST(post({ phone: '+919876543210', code: '042913' }, { csrf: false }))).status).toBe(403);
    expect(fetchWithSignal).not.toHaveBeenCalled();
    expect((await POST(post('{not json'))).status).toBe(400);
    fetchWithSignal.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    expect((await POST(post({ phone: '+919876543210', code: '042913' }))).status).toBe(502);
    fetchWithSignal.mockResolvedValueOnce(answer(200, { user: TOKENS.user }));
    const res = await POST(post({ phone: '+919876543210', code: '042913' }));
    expect(res.status).toBe(502);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});

describe('the device is named from the signing-in browser (the devices page)', () => {
  it('its user agent goes on to the API, printable ASCII only, at most 512 characters', async () => {
    const { clientHeaders } = await import('@/lib/server/bff');
    fetchWithSignal.mockResolvedValue(answer(200, TOKENS));
    const req = new NextRequest(new URL('https://dashboard.floorbeat.in/api/auth/otp/verify'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: 'esp_csrf=tok-1', 'x-csrf-token': 'tok-1', 'user-agent': 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/131' },
      body: JSON.stringify({ phone: '+919876543210', code: '042913' }),
    });
    await POST(req);
    expect((fetchWithSignal.mock.calls[0][1] as RequestInit).headers).toMatchObject({ 'X-FloorBeat-UA': 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/131' });
    expect(clientHeaders({ headers: new Headers() })).toEqual({});
    expect(clientHeaders({ headers: new Headers({ 'user-agent': `A\u00e9B${'x'.repeat(600)}` }) })['X-FloorBeat-UA']).toMatch(/^AB x{0,}$|^ABx+$/);
    expect(clientHeaders({ headers: new Headers({ 'user-agent': 'x'.repeat(600) }) })['X-FloorBeat-UA']).toHaveLength(512);
  });
});
