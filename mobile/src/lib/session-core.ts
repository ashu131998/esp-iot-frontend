/**
 * The app's session, pure (lib/session.ts wires it to the phone): signed in with the API straight, as the website's
 * server does for a browser (query-api auth/routes.js): a short access token (15 min) kept in memory, and a refresh
 * token (a month from last use) kept in the phone's keystore, traded for a new pair when the access token runs out.
 *
 * The API rotates the refresh token on every trade (the old one is revoked), so a trade is never made twice at once:
 * every caller waiting at the same moment shares the one trade (single flight). A trade the API refuses (401) ends the
 * session; one that could not reach the API (no network, a restart) keeps it, and the call can be tried again.
 */
import type { AuthUser } from '@/lib/auth-types';

/** Who is signed in, as the API's sign-in answers say (its sessionUser): the account, at a plant. */
export type SessionUser = AuthUser & { factory_id: string | null; home_factory_id?: string | null };

/** The API's answer to a sign-in, a refresh or a hand-off. */
export interface TokenAnswer {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user?: SessionUser | null;
}

export type SessionState =
  | { status: 'in'; user: SessionUser }
  | { status: 'out'; reason: 'expired' | 'signed-out' | null };

export interface SessionDeps {
  secure: { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void };
  store: { getJSON<T>(key: string): T | null; setJSON(key: string, value: unknown): void; remove(key: string): void };
  /** POST to the API without a session (the refresh): its status and JSON; throws when the API cannot be reached. */
  post(path: string, body: unknown): Promise<{ status: number; data: unknown }>;
  now(): number;
}

export const REFRESH_KEY = 'fb_refresh';
export const USER_KEY = 'fb_user';
/** An access token this close to its end is traded early, so a call never goes out with one about to lapse. */
export const EARLY_MS = 30_000;

export function isTokenAnswer(data: unknown): data is TokenAnswer {
  const d = data as Partial<TokenAnswer> | null;
  return Boolean(d && typeof d.access_token === 'string' && typeof d.refresh_token === 'string');
}

export function createSession(deps: SessionDeps) {
  let refreshToken = deps.secure.get(REFRESH_KEY);
  let user = refreshToken ? deps.store.getJSON<SessionUser>(USER_KEY) : null;
  let access: { token: string; expiresAt: number } | null = null;
  let state: SessionState = refreshToken && user ? { status: 'in', user } : { status: 'out', reason: null };
  let trading: Promise<string | null> | null = null;
  const listeners = new Set<() => void>();
  const endListeners = new Set<(reason: 'expired' | 'signed-out') => void>();

  function publish(next: SessionState) {
    state = next;
    for (const listener of listeners) listener();
  }

  /** A sign-in (or a trade, or a plant switch) answered: the new pair kept, and who it is. */
  function signedIn(answer: TokenAnswer) {
    refreshToken = answer.refresh_token;
    deps.secure.set(REFRESH_KEY, answer.refresh_token);
    access = { token: answer.access_token, expiresAt: deps.now() + Math.max(0, answer.expires_in) * 1000 };
    if (answer.user) {
      user = answer.user;
      deps.store.setJSON(USER_KEY, answer.user);
    }
    if (user) publish({ status: 'in', user });
  }

  /** The session ends here (a refused trade, or signing out): everything of it forgotten on the phone. */
  function end(reason: 'expired' | 'signed-out') {
    refreshToken = null;
    access = null;
    user = null;
    deps.secure.remove(REFRESH_KEY);
    deps.store.remove(USER_KEY);
    publish({ status: 'out', reason });
    for (const listener of endListeners) listener(reason);
  }

  /** Trades the refresh token for a new pair (one trade at a time); null when the API refused it (signed out). */
  function refresh(): Promise<string | null> {
    if (!trading) {
      trading = (async () => {
        const token = refreshToken;
        if (!token) return null;
        const { status, data } = await deps.post('/v1/auth/refresh', { refresh_token: token });
        if (status >= 200 && status < 300 && isTokenAnswer(data)) {
          if (refreshToken !== token) return access?.token ?? null;   // signed in again meanwhile: that session stands
          signedIn(data);
          return data.access_token;
        }
        if (status === 401) {
          if (refreshToken === token) end('expired');
          return null;
        }
        throw new Error(`FloorBeat is not answering just now (${status}). Try again in a moment.`);
      })().finally(() => {
        trading = null;
      });
    }
    return trading;
  }

  /** An access token good for a call: the one in hand, else a trade. null when signed out. */
  async function accessToken(): Promise<string | null> {
    if (state.status !== 'in') return null;
    if (access && access.expiresAt - deps.now() > EARLY_MS) return access.token;
    return refresh();
  }

  return {
    get state(): SessionState {
      return state;
    },
    /** The refresh token, for signing this session out at the API. */
    get refreshToken(): string | null {
      return refreshToken;
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onEnd(listener: (reason: 'expired' | 'signed-out') => void): () => void {
      endListeners.add(listener);
      return () => endListeners.delete(listener);
    },
    signedIn,
    refresh,
    accessToken,
    end,
  };
}

export type Session = ReturnType<typeof createSession>;
