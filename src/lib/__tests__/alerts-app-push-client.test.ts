/**
 * The phone's side of notifications (lib/alerts-app/push-client.ts), with a stand-in iPhone: whether
 * it is set to ring without asking the server (an iPhone's app opens on that), and a tap on "Turn on
 * notifications" that asks the phone at once (the server's key is known from the look before it:
 * an iPhone shows its "Allow" prompt only right after a tap).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  key: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  testPush: vi.fn(),
}));
vi.mock('@/lib/alerts-app/api', () => ({ alertsApi: api }));

const { KEY_WAIT_MS, LATE, PHONE_WAIT_MS, TURN_ON_WAIT_MS, currentState, forgetServerKey, forgetWorker, keepSubscriptionFresh, registerWorker, subscribedHere, turnOff, turnOn, within } = await import('@/lib/alerts-app/push-client');

const IPHONE_HOME_SCREEN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const SUBSCRIPTION = { endpoint: 'https://web.push.apple.com/abc', unsubscribe: vi.fn(async () => true), toJSON: () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } }) };

/** An iPhone's Home Screen app: its permission, its subscription (or none), and every call in order. */
function iphone({ permission = 'default', subscribed = false, push = true, failing = false, ready = 'yes', answers = 'yes' }: {
  permission?: NotificationPermission; subscribed?: boolean; push?: boolean; failing?: boolean;
  /** 'never': its service worker never says it is ready (seen on iPhones' Home Screen apps). */
  ready?: 'yes' | 'never';
  /** 'never': the phone never answers at all (its registration never comes). */
  answers?: 'yes' | 'never';
} = {}) {
  const calls: string[] = [];
  let current: typeof SUBSCRIPTION | null = subscribed ? SUBSCRIPTION : null;
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      calls.push('ask the phone');
      notification.permission = 'granted';
      return 'granted' as NotificationPermission;
    }),
  };
  const reg = {
    pushManager: {
      getSubscription: vi.fn(async () => {
        if (failing) throw new Error('push service away');
        return current;
      }),
      subscribe: vi.fn(async () => {
        calls.push('subscribe');
        current = SUBSCRIPTION;
        return SUBSCRIPTION;
      }),
    },
  };
  vi.stubGlobal('navigator', {
    userAgent: IPHONE_HOME_SCREEN,
    standalone: true,
    serviceWorker: {
      register: vi.fn(() => (answers === 'never' ? new Promise(() => {}) : Promise.resolve(reg))),
      ready: ready === 'never' ? new Promise(() => {}) : Promise.resolve(reg),
    },
  });
  vi.stubGlobal('Notification', notification);
  vi.stubGlobal('window', {
    ...(push ? { PushManager: class {} } : {}),
    Notification: notification,
    matchMedia: () => ({ matches: true }),
  });
  api.key.mockImplementation(async () => {
    calls.push('server key');
    return { enabled: true, public_key: 'AQID' };
  });
  api.subscribe.mockImplementation(async () => {
    calls.push('tell the server');
    return { subscription_id: 's1', devices: 1 };
  });
  return { calls, notification, reg };
}

beforeEach(() => { forgetServerKey(); forgetWorker(); });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('set to ring, from the phone alone', () => {
  it('allowed and subscribed: yes, and the server is not asked', async () => {
    const { calls } = iphone({ permission: 'granted', subscribed: true });
    expect(await subscribedHere()).toBe(true);
    expect(calls).toEqual([]);
  });

  it('not yet allowed, allowed but not subscribed, no Web Push, or a failing phone: no', async () => {
    iphone();
    expect(await subscribedHere()).toBe(false);
    iphone({ permission: 'granted' });
    expect(await subscribedHere()).toBe(false);
    iphone({ permission: 'granted', subscribed: true, push: false });
    expect(await subscribedHere()).toBe(false);
    iphone({ permission: 'granted', subscribed: true, failing: true });
    expect(await subscribedHere()).toBe(false);
  });
});

describe('turning notifications on', () => {
  it('the tap asks the phone straight away: the key was fetched when the screen looked', async () => {
    const { calls } = iphone();
    expect(await currentState()).toBe('off');
    expect(calls).toEqual(['server key']);
    calls.length = 0;
    expect(await turnOn()).toBe('on');
    expect(calls).toEqual(['ask the phone', 'subscribe', 'tell the server']);
    expect(await subscribedHere()).toBe(true);
  });

  it('with no key known yet it is fetched first; a server without push is asked again next time', async () => {
    const { calls } = iphone();
    api.key.mockResolvedValueOnce({ enabled: false, public_key: null });
    expect(await turnOn()).toBe('server-off');
    expect(await turnOn()).toBe('on');
    expect(calls).toEqual(['server key', 'ask the phone', 'subscribe', 'tell the server']);
    expect(api.key).toHaveBeenCalledTimes(2);
  });
});

describe('the server\'s key as the app opens', () => {
  it('the frame and the notifications switch ask together and share one request', async () => {
    iphone({ permission: 'granted', subscribed: true });
    const [, state] = await Promise.all([keepSubscriptionFresh(), currentState()]);
    expect(state).toBe('on');
    expect(api.key).toHaveBeenCalledTimes(1);
    await currentState();   // and once known it is not asked for again
    expect(api.key).toHaveBeenCalledTimes(1);
  });

  it('a request that failed is not kept: the next look asks again', async () => {
    iphone({ permission: 'granted', subscribed: true });
    api.key.mockRejectedValueOnce(new Error('offline'));
    expect(await currentState()).toBe('server-off');
    expect(await currentState()).toBe('on');
    expect(api.key).toHaveBeenCalledTimes(2);
  });
});

describe('every open, and turning off (an iPhone: web push, not the Android app)', () => {
  it('a phone set up sends its subscription again; turning off unsubscribes it and tells the server', async () => {
    iphone({ permission: 'granted', subscribed: true });
    api.unsubscribe.mockResolvedValue({ removed: true });
    await keepSubscriptionFresh();
    expect(api.subscribe).toHaveBeenCalledWith({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } });
    await turnOff();
    expect(SUBSCRIPTION.unsubscribe).toHaveBeenCalled();
    expect(api.unsubscribe).toHaveBeenCalledWith('https://web.push.apple.com/abc');
  });
});

describe('a phone that never answers (an iPhone whose service worker never says it is ready)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** What a promise has come to so far: 'waiting' until it settles. */
  const watch = <T,>(promise: Promise<T>) => {
    const seen: { value: T | 'waiting' | 'failed' } = { value: 'waiting' };
    promise.then((v) => { seen.value = v; }, () => { seen.value = 'failed'; });
    return seen;
  };

  it('already allowed: taken as ringing once its wait is over, so the app opens (never a screen for ever)', async () => {
    iphone({ permission: 'granted', subscribed: true, answers: 'never' });
    const ringing = watch(subscribedHere());
    await vi.advanceTimersByTimeAsync(PHONE_WAIT_MS - 1);
    expect(ringing.value).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(ringing.value).toBe(true);
  });

  it('the switch\'s state comes all the same: on when allowed, off when not asked yet, blocked when refused', async () => {
    for (const [permission, state] of [['granted', 'on'], ['default', 'off'], ['denied', 'blocked']] as const) {
      forgetServerKey();
      iphone({ permission, answers: 'never' });
      const seen = watch(currentState());
      await vi.advanceTimersByTimeAsync(PHONE_WAIT_MS);
      expect(seen.value, permission).toBe(state);
    }
  });

  it('not allowed yet: no, at once, without waiting for the phone', async () => {
    iphone({ answers: 'never' });
    expect(await subscribedHere()).toBe(false);
  });

  it('the server\'s key never coming: the state comes at its wait, and the app is not held back', async () => {
    iphone({ permission: 'granted', subscribed: true });
    api.key.mockImplementation(() => new Promise(() => {}));
    const seen = watch(currentState());
    await vi.advanceTimersByTimeAsync(KEY_WAIT_MS - 1);
    expect(seen.value).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.value).toBe('server-off');   // the app opens (push.ts notificationsStep)
  });

  it('neither the phone nor the server answering: still a state, within the longer of the two waits', async () => {
    iphone({ permission: 'granted', answers: 'never' });
    api.key.mockImplementation(() => new Promise(() => {}));
    const seen = watch(currentState());
    await vi.advanceTimersByTimeAsync(Math.max(KEY_WAIT_MS, PHONE_WAIT_MS));
    expect(seen.value).toBe('server-off');
  });

  it('a tap on "Turn on notifications": says it could not after its longer wait, never busy for ever', async () => {
    iphone({ ready: 'never' });
    const seen = watch(turnOn());
    await vi.advanceTimersByTimeAsync(TURN_ON_WAIT_MS - 1);
    expect(seen.value).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.value).toBe('failed');
  });

  it('turning off and the refresh on opening give up quietly', async () => {
    iphone({ permission: 'granted', subscribed: true, answers: 'never' });
    const off = watch(turnOff());
    const fresh = watch(keepSubscriptionFresh());
    await vi.advanceTimersByTimeAsync(TURN_ON_WAIT_MS);
    expect(off.value).toBeUndefined();
    expect(fresh.value).toBeUndefined();
    expect(api.subscribe).not.toHaveBeenCalled();
    expect(api.unsubscribe).not.toHaveBeenCalled();
  });
});

describe('within: an answer, or LATE when it has not come in time', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('the answer when it comes in time; its failure too', async () => {
    expect(await within(Promise.resolve('here'), 1000)).toBe('here');
    await expect(within(Promise.reject(new Error('broken')), 1000)).rejects.toThrow('broken');
    expect(vi.getTimerCount()).toBe(0);   // nothing left ticking
  });

  it('LATE when nothing has come; a late answer after that changes nothing', async () => {
    let answer: (v: string) => void = () => {};
    const slow = new Promise<string>((resolve) => { answer = resolve; });
    const waited = within(slow, 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await waited).toBe(LATE);
    answer('too late');
    expect(await waited).toBe(LATE);
  });
});

describe('the worker is registered once per page load (2026-12-21: each registration fetched its file again)', () => {
  it('every ask shares the one registration', async () => {
    iphone({ permission: 'granted', subscribed: true });
    const sw = (navigator as unknown as { serviceWorker: { register: ReturnType<typeof vi.fn> } }).serviceWorker;
    await Promise.all([registerWorker(), currentState(), subscribedHere(), keepSubscriptionFresh()]);
    await currentState();
    expect(sw.register).toHaveBeenCalledTimes(1);
  });

  it('a registration that failed is not kept: the next ask tries again', async () => {
    iphone({ permission: 'granted', subscribed: true });
    const sw = (navigator as unknown as { serviceWorker: { register: ReturnType<typeof vi.fn> } }).serviceWorker;
    sw.register.mockRejectedValueOnce(new Error('refused'));
    expect(await registerWorker()).toBeNull();
    expect(await registerWorker()).not.toBeNull();
    expect(sw.register).toHaveBeenCalledTimes(2);
  });

  it('the subscription is read from the registration, never waiting for the worker to say it is ready', async () => {
    iphone({ permission: 'granted', subscribed: true, ready: 'never' });
    expect(await subscribedHere()).toBe(true);
  });
});
