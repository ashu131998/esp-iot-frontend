/**
 * The phone's side of notifications (lib/alerts-app/push-client.ts), with a stand-in iPhone: whether
 * it is set to ring without asking the server (an iPhone's app opens on that), and a tap on "Turn on
 * notifications" that asks the phone at once (the server's key is known from the look before it:
 * an iPhone shows its "Allow" prompt only right after a tap). And the worker's place: registered where no
 * page is, with a phone set up before (the worker over every page) moved off the pages without ever
 * ceasing to ring.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  key: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  testPush: vi.fn(),
}));
vi.mock('@/lib/alerts-app/api', () => ({ alertsApi: api }));

const {
  KEY_WAIT_MS, LATE, PHONE_WAIT_MS, SW_PATH, SW_SCOPE, TURN_ON_WAIT_MS, atWorkerScope, currentState, forgetServerKey, forgetWorker, keepSubscriptionFresh,
  moveOffPages, registerWorker, subscribedHere, tellWorkerLocale, turnOff, turnOn, within,
} = await import('@/lib/alerts-app/push-client');
const { AlertsApiError } = await import('@/lib/alerts-app/api-error');

const IPHONE_HOME_SCREEN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const SUBSCRIPTION = { endpoint: 'https://web.push.apple.com/abc', unsubscribe: vi.fn(async () => true), toJSON: () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } }) };
const OLD_ENDPOINT = 'https://web.push.apple.com/old';

/** An iPhone's Home Screen app: its permission, its subscription (or none), and every call in order. */
function iphone({ permission = 'default', subscribed = false, push = true, failing = false, ready = 'yes', answers = 'yes', old = 'none' }: {
  permission?: NotificationPermission; subscribed?: boolean; push?: boolean; failing?: boolean;
  /** 'never': its service worker never becomes active (seen on iPhones' Home Screen apps as a "ready" that never came). */
  ready?: 'yes' | 'never';
  /** 'never': the phone never answers at all (its registration never comes, nor the list of them). */
  answers?: 'yes' | 'never';
  /** A registration left from before the worker moved, over every page: 'ringing' (it has the subscription) or 'silent'. */
  old?: 'none' | 'ringing' | 'silent';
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
  const worker = { postMessage: vi.fn() };
  const reg = {
    scope: `https://dashboard.floorbeat.in${SW_SCOPE}`,
    active: (ready === 'never' ? null : worker) as typeof worker | null,
    installing: null as { addEventListener: (type: string, fn: () => void) => void } | null,
    waiting: null,
    addEventListener: vi.fn(),
    update: vi.fn(async () => {}),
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
  const oldSubscription: { endpoint: string; options?: { applicationServerKey: ArrayBuffer | null }; unsubscribe: () => Promise<boolean>; toJSON: () => unknown } = {
    endpoint: OLD_ENDPOINT,
    unsubscribe: vi.fn(async () => {
      calls.push('old subscription ended');
      return true;
    }),
    toJSON: () => ({ endpoint: OLD_ENDPOINT, keys: { p256dh: 'op', auth: 'oa' } }),
  };
  let oldThere = old !== 'none';
  const oldReg = {
    scope: 'https://dashboard.floorbeat.in/',
    active: worker,
    pushManager: { getSubscription: vi.fn(async () => (old === 'ringing' ? oldSubscription : null)) },
    unregister: vi.fn(async () => {
      calls.push('old registration removed');
      oldThere = false;
      return true;
    }),
  };
  vi.stubGlobal('navigator', {
    userAgent: IPHONE_HOME_SCREEN,
    standalone: true,
    serviceWorker: {
      register: vi.fn(() => (answers === 'never' ? new Promise(() => {}) : Promise.resolve(reg))),
      getRegistrations: vi.fn(() => (answers === 'never' ? new Promise(() => {}) : Promise.resolve(oldThere ? [oldReg, reg] : [reg]))),
      // No page is under the worker, so its "ready" never comes: nothing may wait for it.
      get ready(): Promise<never> {
        throw new Error('nothing waits for navigator.serviceWorker.ready');
      },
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
  api.unsubscribe.mockImplementation(async (endpoint: string) => {
    calls.push(`the server forgets ${endpoint}`);
    return { removed: true };
  });
  return { calls, notification, reg, oldReg, oldSubscription, worker };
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
    await vi.advanceTimersByTimeAsync(PHONE_WAIT_MS + TURN_ON_WAIT_MS);   // its registrations never listed, then its subscription never read
    expect(off.value).toBeUndefined();
    expect(fresh.value).toBeUndefined();
    expect(api.subscribe).not.toHaveBeenCalled();
    expect(api.unsubscribe).not.toHaveBeenCalled();
  });

  it('a move that cannot be made gives up at its wait and keeps the old one: never listed, never active, never subscribed', async () => {
    iphone({ permission: 'granted', old: 'ringing', answers: 'never' });
    const unlisted = watch(moveOffPages());
    await vi.advanceTimersByTimeAsync(PHONE_WAIT_MS);
    expect(unlisted.value).toEqual({ result: 'kept', reason: 'the phone did not list its registrations' });

    forgetWorker();
    const asleep = iphone({ permission: 'granted', old: 'ringing', ready: 'never' });
    const unstarted = watch(moveOffPages());
    await vi.advanceTimersByTimeAsync(TURN_ON_WAIT_MS);
    expect(unstarted.value).toEqual({ result: 'kept', reason: 'the worker did not start' });
    expect(asleep.oldReg.unregister).not.toHaveBeenCalled();

    forgetWorker();
    const mute = iphone({ permission: 'granted', old: 'ringing' });
    mute.reg.pushManager.subscribe.mockImplementation(() => new Promise(() => {}));
    const unsubscribed = watch(moveOffPages());
    await vi.advanceTimersByTimeAsync(TURN_ON_WAIT_MS);
    expect(unsubscribed.value).toEqual({ result: 'kept', reason: 'the phone did not subscribe in time' });
    expect(mute.oldReg.unregister).not.toHaveBeenCalled();
    expect(api.unsubscribe).not.toHaveBeenCalled();

    forgetWorker();
    forgetServerKey();
    const keyless = iphone({ permission: 'granted', old: 'ringing' });
    api.key.mockImplementation(() => new Promise(() => {}));
    const unkeyed = watch(moveOffPages());
    await vi.advanceTimersByTimeAsync(KEY_WAIT_MS);
    expect(unkeyed.value).toEqual({ result: 'kept', reason: 'no push key from the server' });
    expect(keyless.oldReg.unregister).not.toHaveBeenCalled();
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

describe('the worker is registered where no page is (2026-12-21: over every page, an iPhone\'s app opened on an empty white page)', () => {
  it('at its own place, which no page of the app is under', async () => {
    iphone();
    const sw = (navigator as unknown as { serviceWorker: { register: ReturnType<typeof vi.fn> } }).serviceWorker;
    await registerWorker();
    expect(sw.register).toHaveBeenCalledWith(SW_PATH, { scope: SW_SCOPE });
    expect(SW_SCOPE).toBe('/alerts-sw/');
    expect(atWorkerScope('https://dashboard.floorbeat.in/alerts-sw/')).toBe(true);
    expect(atWorkerScope('https://dashboard.floorbeat.in/')).toBe(false);
    expect(atWorkerScope('https://dashboard.floorbeat.in/inbox/')).toBe(false);
    expect(atWorkerScope('not an address')).toBe(false);
  });

  it('a worker already there looks for a newer file once per page load (no page load does any more); a new one does not', async () => {
    const { reg } = iphone();
    await registerWorker();
    await registerWorker();
    expect(reg.update).toHaveBeenCalledTimes(1);
    forgetWorker();
    const fresh = iphone();
    fresh.reg.installing = { addEventListener: vi.fn() };
    await registerWorker();
    expect(fresh.reg.update).not.toHaveBeenCalled();
    // a phone that cannot look (no network): the registration is there all the same
    forgetWorker();
    const offline = iphone();
    offline.reg.update.mockRejectedValueOnce(new Error('offline'));
    expect(await registerWorker()).toBe(offline.reg);
  });

  it('a worker still installing: a tap on "Turn on notifications" waits for it to be active, then subscribes', async () => {
    const { reg, worker, calls } = iphone({ ready: 'never' });
    let changed: () => void = () => {};
    const installing = { addEventListener: vi.fn((_type: string, fn: () => void) => { changed = fn; }) };
    reg.installing = installing;
    const on = turnOn();
    await vi.waitFor(() => expect(installing.addEventListener).toHaveBeenCalledWith('statechange', expect.any(Function)));
    changed();   // installed, not yet active: still waiting
    expect(calls).toEqual(['server key', 'ask the phone']);
    reg.active = worker;
    changed();
    expect(await on).toBe('on');
    expect(calls).toEqual(['server key', 'ask the phone', 'subscribe', 'tell the server']);
  });

  it('the language is told to the worker itself; with no worker, or one that never starts, quietly not', async () => {
    const { worker } = iphone();
    await tellWorkerLocale('hi');
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'locale', locale: 'hi' });
    forgetWorker();
    vi.stubGlobal('navigator', {});
    await expect(tellWorkerLocale('gu')).resolves.toBeUndefined();
    vi.useFakeTimers();
    try {
      forgetWorker();
      const asleep = iphone({ ready: 'never' });
      const told = tellWorkerLocale('gu');
      await vi.advanceTimersByTimeAsync(TURN_ON_WAIT_MS);
      await expect(told).resolves.toBeUndefined();
      expect(asleep.worker.postMessage).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a phone set up while the worker was over every page is moved off them, and never stops ringing', () => {
  it('ringing: subscribed in the worker\'s own place and the server told; only then the old one forgotten and removed', async () => {
    const { calls, oldReg } = iphone({ permission: 'granted', old: 'ringing' });
    expect(await moveOffPages()).toEqual({ result: 'moved' });
    expect(calls).toEqual(['server key', 'subscribe', 'tell the server', `the server forgets ${OLD_ENDPOINT}`, 'old subscription ended', 'old registration removed']);
    expect(api.subscribe).toHaveBeenCalledWith({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } });
    expect(oldReg.unregister).toHaveBeenCalledTimes(1);
    // it rings from there, and the next open finds nothing left to move
    expect(await subscribedHere()).toBe(true);
    forgetWorker();
    expect(await moveOffPages()).toEqual({ result: 'nothing' });
  });

  it('until it is moved the old subscription counts: the app opens as before, never on "Turn on notifications"', async () => {
    iphone({ permission: 'granted', old: 'ringing' });
    expect(await subscribedHere()).toBe(true);
    expect(await currentState()).toBe('on');
  });

  it('the server not taking the new subscription: the old one stays as it was (it still rings); the next open moves it', async () => {
    const { calls, oldReg } = iphone({ permission: 'granted', old: 'ringing' });
    api.subscribe.mockRejectedValueOnce(new Error('503'));
    expect(await moveOffPages()).toEqual({ result: 'kept', reason: '503' });
    expect(oldReg.unregister).not.toHaveBeenCalled();
    expect(api.unsubscribe).not.toHaveBeenCalled();
    expect(calls).not.toContain('old subscription ended');
    expect(await moveOffPages()).toEqual({ result: 'kept', reason: '503' });   // this page load: not tried again
    forgetWorker();
    expect(await moveOffPages()).toEqual({ result: 'moved' });
  });

  it('a server without push, a phone that refuses to subscribe, or one giving no keys: kept', async () => {
    const off = iphone({ permission: 'granted', old: 'ringing' });
    api.key.mockResolvedValueOnce({ enabled: false, public_key: null });
    expect(await moveOffPages()).toEqual({ result: 'kept', reason: 'no push key from the server' });
    expect(off.oldReg.unregister).not.toHaveBeenCalled();

    forgetWorker();
    const refusing = iphone({ permission: 'granted', old: 'ringing' });
    refusing.reg.pushManager.subscribe.mockRejectedValueOnce(new Error('NotAllowedError'));
    expect(await moveOffPages()).toEqual({ result: 'kept', reason: 'NotAllowedError' });
    expect(refusing.oldReg.unregister).not.toHaveBeenCalled();

    forgetWorker();
    const keyless = iphone({ permission: 'granted', old: 'ringing' });
    keyless.reg.pushManager.subscribe.mockResolvedValueOnce({ ...SUBSCRIPTION, toJSON: () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: '', auth: '' } }) });
    expect(await moveOffPages()).toEqual({ result: 'kept', reason: 'the browser gave no subscription keys' });
    expect(keyless.oldReg.unregister).not.toHaveBeenCalled();
    expect(api.unsubscribe).not.toHaveBeenCalled();
  });

  it('silent (notifications never turned on, or turned off): the old registration just goes; nothing is subscribed', async () => {
    const { calls, reg } = iphone({ permission: 'granted', old: 'silent' });
    expect(await moveOffPages()).toEqual({ result: 'moved' });
    expect(calls).toEqual(['old registration removed']);
    expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
    expect(api.subscribe).not.toHaveBeenCalled();
  });

  it('a subscription the phone no longer allows: the server forgets it and it goes; nothing new is made', async () => {
    const { calls, reg } = iphone({ permission: 'denied', old: 'ringing' });
    expect(await moveOffPages()).toEqual({ result: 'moved' });
    expect(calls).toEqual([`the server forgets ${OLD_ENDPOINT}`, 'old subscription ended', 'old registration removed']);
    expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
    expect(api.subscribe).not.toHaveBeenCalled();
  });

  it('nothing old (a phone set up since, or moved already), or no service worker at all: nothing done, the server not asked', async () => {
    const { calls } = iphone({ permission: 'granted', subscribed: true });
    expect(await moveOffPages()).toEqual({ result: 'nothing' });
    expect(calls).toEqual([]);
    forgetWorker();
    vi.stubGlobal('navigator', {});
    expect(await moveOffPages()).toEqual({ result: 'nothing' });
    forgetWorker();
    vi.stubGlobal('navigator', { serviceWorker: {} });   // a browser that cannot list them
    expect(await moveOffPages()).toEqual({ result: 'nothing' });
  });

  it('once per page load: every ask shares the one move', async () => {
    const { oldReg } = iphone({ permission: 'granted', old: 'ringing' });
    const [a, b] = await Promise.all([moveOffPages(), moveOffPages()]);
    expect(a).toEqual({ result: 'moved' });
    expect(b).toBe(a);
    expect(oldReg.unregister).toHaveBeenCalledTimes(1);
    expect(api.subscribe).toHaveBeenCalledTimes(1);
  });

  it('the refresh on opening waits for the move: the server is sent the new subscription, never the old one again', async () => {
    iphone({ permission: 'granted', old: 'ringing' });
    await keepSubscriptionFresh();
    expect(api.subscribe).toHaveBeenCalledTimes(2);   // the move, then the refresh
    for (const [body] of api.subscribe.mock.calls) expect(body).toEqual({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } });
  });

  it('turning off while a phone is being moved: the move ends first, then what it made is turned off', async () => {
    const { calls } = iphone({ permission: 'granted', old: 'ringing' });
    await turnOff();
    expect(calls.indexOf('old registration removed')).toBeLessThan(calls.indexOf('the server forgets https://web.push.apple.com/abc'));
    expect(SUBSCRIPTION.unsubscribe).toHaveBeenCalled();
  });

  it('nobody signed in (the sign-in page; the server answers 401): subscribed in the new place with the old subscription\'s own key, the old one goes, and the app opens', async () => {
    const { calls, reg, oldReg, oldSubscription } = iphone({ permission: 'granted', old: 'ringing' });
    const ownKey = new Uint8Array([4, 1, 2, 3]).buffer;
    oldSubscription.options = { applicationServerKey: ownKey };
    api.subscribe.mockRejectedValueOnce(new AlertsApiError('Not authenticated', 401));
    api.unsubscribe.mockRejectedValueOnce(new AlertsApiError('Not authenticated', 401));
    expect(await moveOffPages()).toEqual({ result: 'moved' });
    expect(api.key).not.toHaveBeenCalled();   // the server's key is not needed, nor could it be had
    expect(reg.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: ownKey });
    expect(calls).toEqual(['subscribe', 'old subscription ended', 'old registration removed']);
    expect(oldReg.unregister).toHaveBeenCalledTimes(1);
    // signed in again (the home screen, another page load): the subscription made then is what the server is sent
    forgetWorker();
    await keepSubscriptionFresh();
    expect(api.subscribe).toHaveBeenLastCalledWith({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' } });
  });

  it('nobody signed in and the old subscription not giving its key: kept (the server\'s key cannot be had)', async () => {
    const { oldReg, oldSubscription } = iphone({ permission: 'granted', old: 'ringing' });
    oldSubscription.options = { applicationServerKey: null };
    api.key.mockRejectedValueOnce(new AlertsApiError('Not authenticated', 401));
    expect(await moveOffPages()).toEqual({ result: 'kept', reason: 'Not authenticated' });
    expect(oldReg.unregister).not.toHaveBeenCalled();
  });

  it('the server refusing the new subscription any other way (403, 500): the old one stays', async () => {
    for (const status of [403, 500]) {
      forgetWorker();
      const { oldReg } = iphone({ permission: 'granted', old: 'ringing' });
      api.subscribe.mockRejectedValueOnce(new AlertsApiError(`refused ${status}`, status));
      expect(await moveOffPages(), String(status)).toEqual({ result: 'kept', reason: `refused ${status}` });
      expect(oldReg.unregister).not.toHaveBeenCalled();
    }
  });

  it('a phone that will not let the old registration go: said as kept (its subscription is in the new place by then, so it rings)', async () => {
    const { calls, oldReg } = iphone({ permission: 'granted', old: 'ringing' });
    oldReg.unregister.mockResolvedValueOnce(false);
    expect(await moveOffPages()).toEqual({ result: 'kept', reason: 'the old registration would not go' });
    expect(calls.slice(0, 3)).toEqual(['server key', 'subscribe', 'tell the server']);
  });

  it('a page with no web push at all (the Android app\'s, which rings natively; an iPhone\'s Safari tab): an old registration just goes', async () => {
    const { calls, oldReg } = iphone({ permission: 'granted', old: 'silent' });
    vi.stubGlobal('Notification', undefined);
    Object.assign(oldReg, { pushManager: undefined });   // no push manager on a registration there
    expect(await moveOffPages()).toEqual({ result: 'moved' });
    expect(calls).toEqual(['old registration removed']);
  });

  it('the phone\'s own subscription missing and an old registration without a push manager: not subscribed, and no error', async () => {
    const { oldReg } = iphone({ permission: 'granted', old: 'silent' });
    Object.assign(oldReg, { pushManager: undefined });
    expect(await subscribedHere()).toBe(false);
  });
});
