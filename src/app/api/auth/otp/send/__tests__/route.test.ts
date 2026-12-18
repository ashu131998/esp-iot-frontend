/**
 * POST /api/auth/otp/send (app/api/auth/otp/send/route.ts): asking for a sign-in code on WhatsApp
 * through the BFF. Only the number goes on; the answer comes back as it is (on stage with the code);
 * a refusal keeps its reason and `retry_after`; no CSRF token, no call; never a session cookie.
 */
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', () => ({ fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a) }));

const { POST } = await import('@/app/api/auth/otp/send/route');

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const post = (body: unknown, { csrf = true }: { csrf?: boolean } = {}) =>
  new NextRequest(new URL('https://dashboard.floorbeat.in/api/auth/otp/send'), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(csrf ? { cookie: 'esp_csrf=tok-1', 'x-csrf-token': 'tok-1' } : {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

afterEach(() => fetchWithSignal.mockReset());

describe('asking for a sign-in code', () => {
  it('passes only the number on; the answer back as it is, no cookies', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { sent: true, expires_in: 300, resend_in: 30, extra: 'dropped' }));
    const res = await POST(post({ phone: '+919876543210', password: 'never sent on' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: true, expires_in: 300, resend_in: 30 });
    expect(res.headers.get('set-cookie')).toBeNull();
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(String(url)).toMatch(/\/v1\/auth\/otp\/send$/);
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ phone: '+919876543210' });
  });

  it('on stage, the code to show', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { sent: true, expires_in: 300, resend_in: 30, test_code: '042913' }));
    expect(await (await POST(post({ phone: '+919876543210' }))).json()).toEqual({ sent: true, expires_in: 300, resend_in: 30, test_code: '042913' });
  });

  it('a refusal keeps its reason, and when to ask again', async () => {
    fetchWithSignal.mockResolvedValueOnce(answer(429, { error: 'Wait a little before asking for a new code.', retry_after: 21 }));
    let res = await POST(post({ phone: '+919876543210' }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Wait a little before asking for a new code.', retry_after: 21 });
    fetchWithSignal.mockResolvedValueOnce(answer(503, { error: 'Sign-in with WhatsApp is not set up yet. Use your email and password.' }));
    res = await POST(post({ phone: '+919876543210' }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Sign-in with WhatsApp is not set up yet. Use your email and password.' });
    fetchWithSignal.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
    res = await POST(post({ phone: '+919876543210' }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Could not send the code. Try again.' });
  });

  it('no CSRF token: refused before any call; a bad body too; the API away: 502', async () => {
    expect((await POST(post({ phone: '+919876543210' }, { csrf: false }))).status).toBe(403);
    expect(fetchWithSignal).not.toHaveBeenCalled();
    expect((await POST(post('{not json'))).status).toBe(400);
    fetchWithSignal.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const res = await POST(post({ phone: '+919876543210' }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Could not reach the server. Try again.' });
  });
});
