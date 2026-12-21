/**
 * Opening an app for another plant of the company (a plant's card, a plant's row on an Overall page), as the website's
 * plant switch (src/lib/plant-switch.ts) does it, for the app's own session: a one-time pass for this account at that
 * plant on this same device (POST /v1/auth/switch), traded straight with the API for a session there (POST
 * /v1/auth/handoff: no password, the same device on the Devices page). From then on every screen is at that plant,
 * exactly as it looks for a one-plant factory: they all follow the session's plant (useSessionPlant).
 *
 * Two trips to the API and the app is there. The old session is signed out behind (nothing waits for it), and the web
 * view takes the new plant's session at its next page by itself (lib/web-session.ts webSignedIn checks the plant).
 *
 * The plant the session is at opens at once (nothing to move). Pure core (movePlant, passToken): __tests__/plants-switch.test.ts.
 */
import { AlertsApiError } from '@/lib/alerts-app/api-error';

import { USER_AGENT, api, postOpen } from './api';
import { API_URL } from './config';
import { session } from './session';
import { isTokenAnswer, type TokenAnswer } from './session-core';

/** The one-time pass in the switch's answer: its `url` is the plant's hand-off address, with ?token=… . */
export function passToken(url: string | null | undefined): string | null {
  const m = /[?&]token=([^&#]+)/.exec(url ?? '');
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

/** What moving to another plant takes: the session as it is, the API, the web view (all injected, for the tests). */
export interface SwitchDeps {
  sessionPlant(): string | null;
  /** The session's access token now (its own; a trade first if it is about to run out). */
  accessToken(): Promise<string | null>;
  refreshToken(): string | null;
  /** POST /v1/auth/switch with the session: the pass, in its `url`. */
  askPass(factoryId: string): Promise<{ url?: string }>;
  /** POST /v1/auth/handoff, no session: the API's status and answer. */
  tradePass(token: string): Promise<{ status: number; data: unknown }>;
  signedIn(answer: TokenAnswer): void;
  /** Signs a session out at the API: its own access token in the header, its refresh token in the body. */
  signOut(access: string, refresh: string): Promise<void>;
}

/**
 * Moves the session to `plant` (nothing to do when it is there). Throws when the pass could not be had or traded:
 * the session is then as it was. Done as soon as the new session stands: the old one's sign-out runs behind, best
 * effort (it never undoes the move, and nobody waits for it).
 */
export async function movePlant(plant: string, deps: SwitchDeps): Promise<void> {
  if (deps.sessionPlant() === plant) return;
  const oldAccess = await deps.accessToken();
  const oldRefresh = deps.refreshToken();
  const pass = passToken((await deps.askPass(plant)).url);
  if (!pass) throw new AlertsApiError('No pass in the answer', 502);
  const { status, data } = await deps.tradePass(pass);
  if (status < 200 || status >= 300 || !isTokenAnswer(data)) {
    const message = (data as { error?: unknown } | null)?.error;
    throw new AlertsApiError(typeof message === 'string' ? message : `Request failed (${status})`, status, data);
  }
  deps.signedIn(data);
  // The old session's own access token goes in the header (the API denies the token it is signed out with): the new
  // session's is never touched. Behind: the app is at the new plant already.
  if (oldAccess && oldRefresh) void deps.signOut(oldAccess, oldRefresh).catch(() => undefined);
}

/** Moves the app's session to another plant of the company (lib/session.ts), as above. */
export function switchPlant(plant: string): Promise<void> {
  return movePlant(plant, {
    sessionPlant: () => (session.state.status === 'in' ? session.state.user.factory_id : null),
    accessToken: () => session.accessToken(),
    refreshToken: () => session.refreshToken,
    askPass: (factoryId) => api<{ url?: string }>('/v1/auth/switch', { method: 'POST', body: { factory_id: factoryId } }),
    tradePass: (token) => postOpen('/v1/auth/handoff', { token }),
    signedIn: (answer) => session.signedIn(answer),
    signOut: async (access, refresh) => {
      await fetch(`${API_URL}/v1/auth/logout`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${access}`,
          'User-Agent': USER_AGENT,
          'X-FloorBeat-UA': USER_AGENT,
        },
        body: JSON.stringify({ refresh_token: refresh }),
      });
    },
  });
}
