/**
 * The alerts app's calls, through the BFF (/api/v1/me/* → query-api /v1/me/*; /api/auth/app-login
 * for signing in). Cookies carry the session; the CSRF cookie is echoed on every write.
 */
import { getClientCsrf } from '@/lib/auth-context';
import type { AuthUser } from '@/lib/auth-types';
import { ensureCsrfToken } from '@/lib/csrf';
import type { LiveStart, LiveStatus } from '@/lib/live';
import { fetchWithSignal } from '@/lib/request-signal';

import type { RingRules, RingRulesAnswer } from './ring-rules';
import type { MyAlert, MyAlertsPage, Plant, PushKey, PushSubscriptionBody, ReplyResult, TestPushResult } from './types';

export class AlertsApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: unknown = null,
  ) {
    super(message);
    this.name = 'AlertsApiError';
  }
}

async function call<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal | null } = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-CSRF-Token'] = getClientCsrf();
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetchWithSignal(path, {
    method,
    headers,
    credentials: 'same-origin',
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error ?? `Request failed (${res.status})`;
    throw new AlertsApiError(message, res.status, data);
  }
  return data as T;
}

const ME = '/api/v1/me';

/** The picture sent with a camera alert, for an <img> (a JPEG through the app's own address). */
export const alertPictureUrl = (id: string) => `${ME}/alerts/${encodeURIComponent(id)}/picture`;

export const alertsApi = {
  key: (signal?: AbortSignal | null) => call<PushKey>(`${ME}/push/key`, { signal }),
  subscribe: (body: PushSubscriptionBody) => call<{ subscription_id: string; devices: number }>(`${ME}/push/subscriptions`, { method: 'POST', body }),
  unsubscribe: (endpoint: string) => call<{ removed: boolean }>(`${ME}/push/subscriptions`, { method: 'DELETE', body: { endpoint } }),
  testPush: () => call<TestPushResult>(`${ME}/push/test`, { method: 'POST' }),
  /** The Android app's phone: its Firebase installation, where the server pushes this person's alerts. */
  registerAndroid: (body: { fid: string; locale?: string; app_version?: string }) =>
    call<{ registered: boolean; replaced: number; devices: number }>(`${ME}/push/android`, { method: 'POST', body }),
  unregisterAndroid: (fid: string) => call<{ removed: boolean }>(`${ME}/push/android`, { method: 'DELETE', body: { fid } }),

  alerts: (params: { limit?: number; unread?: boolean; plant?: string | null } = {}, signal?: AbortSignal | null) => {
    const search = new URLSearchParams();
    if (params.limit) search.set('limit', String(params.limit));
    if (params.unread) search.set('unread', '1');
    if (params.plant) search.set('factory_id', params.plant);   // one plant's only
    const qs = search.toString();
    return call<MyAlertsPage>(`${ME}/alerts${qs ? `?${qs}` : ''}`, { signal });
  },
  alert: (id: string, signal?: AbortSignal | null) => call<MyAlert>(`${ME}/alerts/${encodeURIComponent(id)}`, { signal }),
  markRead: (id: string) => call<{ read_at: string }>(`${ME}/alerts/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  /** Marks the unread alerts read: every plant's, or one plant's. */
  markAllRead: (plant: string | null = null) => call<{ read: number }>(`${ME}/alerts/read-all${plant ? `?factory_id=${encodeURIComponent(plant)}` : ''}`, { method: 'POST' }),
  /** The person's alerts counted plant by plant (the Alerts' Overall page). */
  byPlant: (signal?: AbortSignal | null) => call<{ plants: Array<{ factory_id: string; name: string | null; unread: number; last_24h: number }> }>(`${ME}/alerts/plants`, { signal }),
  reply: (id: string, optionId: string) => call<ReplyResult>(`${ME}/alerts/${encodeURIComponent(id)}/reply`, { method: 'POST', body: { option_id: optionId } }),

  /** A camera alert's camera, live (lib/live.ts): the camera told to start, and a link to its stream. */
  startLive: (id: string) => call<LiveStart>(`${ME}/alerts/${encodeURIComponent(id)}/live`, { method: 'POST', body: {} }),
  /** How that live view is going: frames arriving, how many a second. */
  liveStatus: (id: string, signal?: AbortSignal | null) => call<LiveStatus>(`${ME}/alerts/${encodeURIComponent(id)}/live`, { signal }),

  /** When this person's phone rings (ring-rules.ts): an admin's own rules, or "everything rings". */
  ringRules: (signal?: AbortSignal | null) => call<RingRulesAnswer>(`${ME}/ring-rules`, { signal }),
  saveRingRules: (rules: RingRules) => call<RingRulesAnswer>(`${ME}/ring-rules`, { method: 'PUT', body: rules }),

  /** The plants this account can be at, by name, and the one it is at (for the settings page). */
  plants: (signal?: AbortSignal | null) => call<{ plants: Plant[]; current: string | null }>('/api/v1/auth/plants', { signal }),
};

export interface AppLoginResult {
  user: AuthUser | null;
  /** Several plants sign in with this email and password: the person picks one and signs in again. */
  choose: Plant[] | null;
}

/** Sign in with an email and a password (and a plant, once chosen). Throws AlertsApiError when refused. */
export async function appLogin(body: { email: string; password: string; factory_id?: string | null }): Promise<AppLoginResult> {
  const csrf = await ensureCsrfToken('/api/auth/app-login');
  const res = await fetchWithSignal('/api/auth/app-login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; choose?: Plant[]; error?: string };
  if (res.status === 409 && Array.isArray(data.choose)) return { user: null, choose: data.choose };
  if (!res.ok) throw new AlertsApiError(data.error ?? `Request failed (${res.status})`, res.status, data);
  return { user: data.user ?? null, choose: null };
}

/** A sign-in code sent on WhatsApp: for how long it works, when another may be asked for; on stage, the code itself. */
export interface CodeSent {
  expiresIn: number;
  resendIn: number;
  /** Stage only (no WhatsApp there): the code, shown on the page instead of being sent. */
  testCode: string | null;
}

async function postSignIn(path: string, body: unknown): Promise<{ res: Response; data: Record<string, unknown> }> {
  const csrf = await ensureCsrfToken('/api/auth/app-login');
  const res = await fetchWithSignal(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { res, data };
}

/**
 * Asks for a sign-in code on WhatsApp for a mobile number ("+91…"). The answer is the same whether or
 * not the number has an account. Throws AlertsApiError when refused (429 carries `retry_after`).
 */
export async function sendSignInCode(phone: string): Promise<CodeSent> {
  const { res, data } = await postSignIn('/api/auth/otp/send', { phone });
  if (!res.ok) throw new AlertsApiError((data.error as string) ?? `Request failed (${res.status})`, res.status, data);
  return {
    expiresIn: Number(data.expires_in) || 300,
    resendIn: Number(data.resend_in) || 30,
    testCode: typeof data.test_code === 'string' ? data.test_code : null,
  };
}

/**
 * Signs in with the code sent to the number (and a plant, once chosen). Throws AlertsApiError when
 * refused (401 carries `tries_left`).
 */
export async function signInWithCode(body: { phone: string; code: string; factory_id?: string | null }): Promise<AppLoginResult> {
  const { res, data } = await postSignIn('/api/auth/otp/verify', body);
  if (res.status === 409 && Array.isArray(data.choose)) return { user: null, choose: data.choose as Plant[] };
  if (!res.ok) throw new AlertsApiError((data.error as string) ?? `Request failed (${res.status})`, res.status, data);
  return { user: (data.user as AuthUser | undefined) ?? null, choose: null };
}
