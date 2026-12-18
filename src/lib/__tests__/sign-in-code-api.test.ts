/**
 * The page's two calls for signing in with a WhatsApp code (lib/alerts-app/api.ts): asking for a code
 * and signing in with it, through the BFF with the sign-in page's CSRF token. What comes back: when
 * another code may be asked for (on stage, the code), the user or the factories to choose from, or
 * an AlertsApiError carrying the API's reason and numbers.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', () => ({ fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a) }));
const ensureCsrfToken = vi.fn(async () => 'tok-1');
vi.mock('@/lib/csrf', () => ({ ensureCsrfToken: (...a: unknown[]) => ensureCsrfToken(...(a as [])) }));

const { AlertsApiError, sendSignInCode, signInWithCode } = await import('@/lib/alerts-app/api');

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  fetchWithSignal.mockReset();
  ensureCsrfToken.mockClear();
});

describe('asking for a code', () => {
  it('posts the number with the CSRF token; when it works, how long, when again', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { sent: true, expires_in: 300, resend_in: 30 }));
    expect(await sendSignInCode('+919876543210')).toEqual({ expiresIn: 300, resendIn: 30, testCode: null });
    expect(ensureCsrfToken).toHaveBeenCalledWith('/api/auth/app-login');
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/auth/otp/send');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': 'tok-1' } });
    expect(JSON.parse(init.body)).toEqual({ phone: '+919876543210' });
  });

  it('on stage, the code; odd numbers fall back to 5 minutes and 30 s', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { sent: true, test_code: '042913' }));
    expect(await sendSignInCode('+919876543210')).toEqual({ expiresIn: 300, resendIn: 30, testCode: '042913' });
  });

  it('refused: an AlertsApiError with the reason and the wait', async () => {
    fetchWithSignal.mockResolvedValue(answer(429, { error: 'Wait a little before asking for a new code.', retry_after: 21 }));
    const err = await sendSignInCode('+919876543210').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AlertsApiError);
    expect(err).toMatchObject({ status: 429, message: 'Wait a little before asking for a new code.', body: { retry_after: 21 } });
    fetchWithSignal.mockResolvedValue(new Response('oops', { status: 502 }));
    await expect(sendSignInCode('+919876543210')).rejects.toMatchObject({ status: 502, message: 'Request failed (502)' });
  });
});

describe('signing in with the code', () => {
  it('the user; or the factories to choose from; the chosen one goes on', async () => {
    fetchWithSignal.mockResolvedValueOnce(answer(200, { user: { user_id: 'u1', factory_id: 'inani' } }));
    expect(await signInWithCode({ phone: '+919876543210', code: '042913' })).toEqual({ user: { user_id: 'u1', factory_id: 'inani' }, choose: null });
    expect(fetchWithSignal.mock.calls[0][0]).toBe('/api/auth/otp/verify');
    const choose = [{ factory_id: 'a', name: 'A' }, { factory_id: 'b', name: 'B' }];
    fetchWithSignal.mockResolvedValueOnce(answer(409, { error: 'pick one', choose }));
    expect(await signInWithCode({ phone: '+919876543210', code: '042913' })).toEqual({ user: null, choose });
    fetchWithSignal.mockResolvedValueOnce(answer(200, {}));
    expect(await signInWithCode({ phone: '+919876543210', code: '042913', factory_id: 'b' })).toEqual({ user: null, choose: null });
    expect(JSON.parse(fetchWithSignal.mock.calls[2][1].body)).toEqual({ phone: '+919876543210', code: '042913', factory_id: 'b' });
  });

  it('a wrong code: an AlertsApiError with the tries left', async () => {
    fetchWithSignal.mockResolvedValue(answer(401, { error: 'Wrong or expired code', tries_left: 2 }));
    await expect(signInWithCode({ phone: '+919876543210', code: '000000' })).rejects.toMatchObject({ status: 401, body: { tries_left: 2 } });
    fetchWithSignal.mockResolvedValue(new Response('', { status: 503 }));
    await expect(signInWithCode({ phone: '+919876543210', code: '000000' })).rejects.toMatchObject({ status: 503, message: 'Request failed (503)' });
  });
});
