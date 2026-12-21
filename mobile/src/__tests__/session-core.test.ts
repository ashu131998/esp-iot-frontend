import { createSession, REFRESH_KEY, USER_KEY, type SessionDeps, type SessionUser } from '../lib/session-core';

const user = { user_id: 'u1', username: 'a', email: 'a@x.test', role: 'factory_admin', status: 'active', factory_id: 'f1' } as unknown as SessionUser;

function deps(over: Partial<SessionDeps> = {}, start: { refresh?: string; user?: SessionUser } = {}) {
  const secure = new Map<string, string>(start.refresh ? [[REFRESH_KEY, start.refresh]] : []);
  const store = new Map<string, unknown>(start.user ? [[USER_KEY, start.user]] : []);
  let now = 1_000_000;
  const d: SessionDeps & { secure_: Map<string, string>; store_: Map<string, unknown>; tick(ms: number): void } = {
    secure: { get: (k) => secure.get(k) ?? null, set: (k, v) => void secure.set(k, v), remove: (k) => void secure.delete(k) },
    store: { getJSON: <T,>(k: string) => (store.get(k) as T) ?? null, setJSON: (k, v) => void store.set(k, v), remove: (k) => void store.delete(k) },
    post: jest.fn(),
    now: () => now,
    secure_: secure,
    store_: store,
    tick: (ms) => { now += ms; },
    ...over,
  };
  return d;
}

const pair = (n: number) => ({ access_token: `a${n}`, refresh_token: `r${n}`, expires_in: 900, user });

describe('the session', () => {
  it('starts signed in from the keystore and the saved user, signed out without them', () => {
    expect(createSession(deps({}, { refresh: 'r0', user })).state.status).toBe('in');
    expect(createSession(deps({}, { refresh: 'r0' })).state.status).toBe('out');
    expect(createSession(deps()).state.status).toBe('out');
  });

  it('keeps a sign-in: the refresh token in the keystore, the user in the store', async () => {
    const d = deps();
    const s = createSession(d);
    s.signedIn(pair(1));
    expect(s.state).toEqual({ status: 'in', user });
    expect(d.secure_.get(REFRESH_KEY)).toBe('r1');
    expect(d.store_.get(USER_KEY)).toEqual(user);
    await expect(s.accessToken()).resolves.toBe('a1');
    expect(d.post).not.toHaveBeenCalled();
  });

  it('trades once for every caller at the same moment (the API rotates the refresh token)', async () => {
    let release!: (v: { status: number; data: unknown }) => void;
    const post = jest.fn(() => new Promise<{ status: number; data: unknown }>((r) => { release = r; }));
    const d = deps({ post }, { refresh: 'r0', user });
    const s = createSession(d);
    const calls = [s.accessToken(), s.accessToken(), s.refresh()];
    release({ status: 200, data: pair(2) });
    await expect(Promise.all(calls)).resolves.toEqual(['a2', 'a2', 'a2']);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/v1/auth/refresh', { refresh_token: 'r0' });
    expect(d.secure_.get(REFRESH_KEY)).toBe('r2');
  });

  it('trades an access token before it runs out', async () => {
    const post = jest.fn(async () => ({ status: 200, data: pair(3) }));
    const d = deps({ post });
    const s = createSession(d);
    s.signedIn(pair(1));
    d.tick(900_000 - 20_000);   // 20 s left: inside the early margin
    await expect(s.accessToken()).resolves.toBe('a3');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('ends the session when the API refuses the trade, and says why', async () => {
    const post = jest.fn(async () => ({ status: 401, data: { error: 'Session expired or revoked' } }));
    const d = deps({ post }, { refresh: 'r0', user });
    const s = createSession(d);
    const ended = jest.fn();
    s.onEnd(ended);
    await expect(s.accessToken()).resolves.toBeNull();
    expect(s.state).toEqual({ status: 'out', reason: 'expired' });
    expect(ended).toHaveBeenCalledWith('expired');
    expect(d.secure_.has(REFRESH_KEY)).toBe(false);
    expect(d.store_.has(USER_KEY)).toBe(false);
  });

  it('keeps the session when the API cannot be reached (no network, a restart)', async () => {
    const post = jest.fn(async () => { throw new TypeError('Network request failed'); });
    const s = createSession(deps({ post }, { refresh: 'r0', user }));
    await expect(s.accessToken()).rejects.toThrow('Network request failed');
    expect(s.state.status).toBe('in');
    const busy = jest.fn(async () => ({ status: 503, data: null }));
    const s2 = createSession(deps({ post: busy }, { refresh: 'r0', user }));
    await expect(s2.refresh()).rejects.toThrow();
    expect(s2.state.status).toBe('in');
  });

  it('does not end a newer sign-in when an older trade is refused', async () => {
    let release!: (v: { status: number; data: unknown }) => void;
    const post = jest.fn(() => new Promise<{ status: number; data: unknown }>((r) => { release = r; }));
    const s = createSession(deps({ post }, { refresh: 'r0', user }));
    const trade = s.refresh();
    s.signedIn(pair(5));   // signed in again meanwhile
    release({ status: 401, data: null });
    await expect(trade).resolves.toBeNull();
    expect(s.state.status).toBe('in');
    await expect(s.accessToken()).resolves.toBe('a5');
  });

  it('signing out forgets everything', () => {
    const d = deps({}, { refresh: 'r0', user });
    const s = createSession(d);
    s.end('signed-out');
    expect(s.state).toEqual({ status: 'out', reason: 'signed-out' });
    expect(s.refreshToken).toBeNull();
    expect(d.secure_.size + d.store_.size).toBe(0);
  });
});
