/**
 * The app's calls to FloorBeat's API, straight to it (lib/config.ts API_URL), with the session's access token: one trip,
 * where the website's pages go through its Cloudflare Worker first. An access token the API refuses (401) is traded
 * once and the call made again. A refusal throws the website's own error (AlertsApiError, shared), so the same words
 * explain it (src/lib/sign-in-code.ts and the rest).
 */
import { Platform } from 'react-native';

import { AlertsApiError } from '@/lib/alerts-app/api-error';

import { API_URL, APP_VERSION } from './config';
import { netMark } from './perf';
import { session } from './session';

export { AlertsApiError as ApiError };

const model = (Platform.constants as { Model?: string } | undefined)?.Model ?? '';

/** How the API names this phone on the Devices page (query-api auth/devices.js: "FloorBeat app", "Android"). */
export const USER_AGENT = `FloorBeat/${APP_VERSION} (Android ${String(Platform.Version)}${model ? `; ${model}` : ''})`;

export interface CallInit {
  method?: string;
  body?: unknown;
  signal?: AbortSignal | null;
  /** false: a call before signing in (no token). */
  auth?: boolean;
}

async function send(path: string, init: CallInit, token: string | null): Promise<Response> {
  const startedAt = Date.now();
  const res = await request(path, init, token);
  netMark((init.method ?? 'GET').toUpperCase(), path, res.status, startedAt);
  return res;
}

function request(path: string, init: CallInit, token: string | null): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': USER_AGENT,
    'X-FloorBeat-UA': USER_AGENT,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal ?? undefined,
  });
}

async function read(res: Response): Promise<unknown> {
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}

/** A call to the API: its JSON answer, or AlertsApiError (with the API's message, status and body) when refused. */
export async function api<T>(path: string, init: CallInit = {}): Promise<T> {
  const auth = init.auth !== false;
  let token = auth ? await session.accessToken() : null;
  if (auth && !token) throw new AlertsApiError('Not signed in', 401);
  let res = await send(path, init, token);
  if (res.status === 401 && auth) {
    token = await session.refresh();
    if (!token) throw new AlertsApiError('Not signed in', 401);
    res = await send(path, init, token);
  }
  const data = await read(res);
  if (!res.ok) {
    const message = (data as { error?: unknown } | null)?.error;
    throw new AlertsApiError(typeof message === 'string' ? message : `Request failed (${res.status})`, res.status, data);
  }
  return data as T;
}

/** A POST without a session, its status and JSON as they came (the sign-in calls, the refresh). */
export async function postOpen(path: string, body: unknown): Promise<{ status: number; data: unknown }> {
  const res = await send(path, { method: 'POST', body, auth: false }, null);
  return { status: res.status, data: await read(res) };
}
