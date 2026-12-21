/**
 * Push notifications in the browser: the service worker, the permission, the subscription and the
 * server's copy of it. Browser only; the decisions are in push.ts (tested), the calls in api.ts.
 */
import { alertsApi } from './api';
import { AlertsApiError } from './api-error';
import { isIOS, isStandalone } from './install';
import { callNative, inNativeApp, nativeAppVersion, onNativeEvent, type NativeHello } from './native';
import { CHANNEL, OPEN_KEY, SETTINGS_CACHE, appPage, elsewhere, openTarget } from './open';
import { nativePushState, pushState, pushSupport, subscriptionBody, urlBase64ToUint8Array, type PushState, type PushSupport } from './push';
import type { PushKey } from './types';

export const SW_PATH = '/alerts-sw.js';
/**
 * Where the worker is registered: a path no page of the app is under, so no page load ever goes through it. Registered
 * over the whole site ("/", its place until 2026-12-21), an iPhone's Home Screen app woke it for each page load, and about
 * one opening in four ended on an empty white page: the page came (Cloudflare sent all of it) and the phone handed the
 * app an empty one (WebKit bug 236483: through a service worker, a Home Screen app's page is "a 200 with an empty
 * response body"). The owner, 2026-12-21: "floorbeat icon appear, then no apps screen, instead full white screen", "3 out
 * of 4 times". Its work (showing the pushes, opening a tapped one) needs no page under it. moveOffPages moves a phone
 * set up before.
 */
export const SW_SCOPE = '/alerts-sw/';

/**
 * The server's push key, kept once known, so a tap on "Turn on notifications" asks the phone at
 * once: an iPhone shows its "Allow" prompt only right after a tap, and a wait for the server in
 * between (a slow factory network) could make it refuse without asking.
 */
let knownKey: PushKey | null = null;
/** The request for it while it is on its way: the app's frame and the notifications switch both ask as the app opens, and share it. */
let keyOnItsWay: Promise<PushKey> | null = null;

async function serverKey(): Promise<PushKey> {
  if (knownKey) return knownKey;
  keyOnItsWay ??= alertsApi.key().finally(() => {
    keyOnItsWay = null;
  });
  const key = await keyOnItsWay;
  if (key.enabled && key.public_key) knownKey = key;
  return key;
}

/** Tests: start again without a known key. */
export function forgetServerKey(): void {
  knownKey = null;
  keyOnItsWay = null;
}

/** Whether this phone can receive notifications at all (push.ts). */
export function supportHere(): PushSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'unsupported';
  return pushSupport({
    serviceWorker: 'serviceWorker' in navigator,
    pushManager: 'PushManager' in window,
    notification: 'Notification' in window,
    ios: isIOS(navigator.userAgent),
    standalone: standaloneHere(),
  });
}

/** Opened from the Home Screen. */
export function standaloneHere(): boolean {
  if (typeof window === 'undefined') return false;
  return isStandalone({
    navigatorStandalone: (navigator as Navigator & { standalone?: boolean }).standalone ?? null,
    displayModeStandalone: window.matchMedia?.('(display-mode: standalone)').matches ?? null,
  });
}

/**
 * This page's registration of the service worker, asked for once per page load and shared by everything that needs it
 * (the boot, the notifications switch, the refresh on opening). Each registration made the phone fetch the worker's
 * file again; on 2026-12-21 an iPhone's Home Screen app fetched it two or three times per load, the last just before
 * each of its loads again (the owner: "im stuck in never ending white screen"). A failure is not kept: the next ask
 * tries again.
 */
let registration: Promise<ServiceWorkerRegistration | null> | null = null;

/**
 * Registers the service worker at SW_SCOPE, once per page load; null where there is none. No page load makes the phone
 * look for a newer worker any more (no page is under it), so this page does, once, unless the worker was new just now.
 */
export function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(null);
  registration ??= navigator.serviceWorker.register(SW_PATH, { scope: SW_SCOPE }).then(
    (reg) => {
      if (!reg.installing) void reg.update?.()?.catch(() => {});
      return reg;
    },
    () => {
      registration = null;
      return null;
    },
  );
  return registration;
}

/** Tests: start again without a registration (nor a move made). */
export function forgetWorker(): void {
  registration = null;
  moving = null;
}

/** Whether a registration is the worker's own, at SW_SCOPE (not one left from before, over every page). */
export function atWorkerScope(scope: string): boolean {
  try {
    return new URL(scope).pathname === SW_SCOPE;
  } catch {
    return false;
  }
}

/** This site's registrations left from before the worker moved to SW_SCOPE: over every page ("/"). */
async function oldRegistrations(): Promise<readonly ServiceWorkerRegistration[]> {
  const all = await navigator.serviceWorker.getRegistrations?.();
  return (all ?? []).filter((reg) => !atWorkerScope(reg.scope));
}

/**
 * How long the phone gets to say whether it is set to ring (its service worker ready, its subscription read) before
 * the app goes on without the answer. An iPhone's Home Screen app sometimes never gets one: the service worker never
 * says it is ready, and anything that waited for it waited for ever (the owner, 2026-12-21: "when i just open pwa
 * app, im stuck in never ending white screen").
 */
export const PHONE_WAIT_MS = 3000;
/** The same for the server's key while the app opens (the request itself gives up later, at its own limit). */
export const KEY_WAIT_MS = 5000;
/** And for a tap on "Turn on notifications": the person is waiting for it, so longer; then it says it could not. */
export const TURN_ON_WAIT_MS = 15000;

/** No answer within the time given. */
export const LATE = Symbol('late');
export type Late = typeof LATE;

/** `promise`'s answer (or its failure), or LATE when neither has come within `ms`. The promise is left to itself. */
export function within<T>(promise: Promise<T>, ms: number): Promise<T | Late> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(LATE), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

/**
 * The registration once its worker is active (subscribing needs one), from the registration itself. Never
 * navigator.serviceWorker.ready: that waits for a worker over this page, and none ever is (SW_SCOPE).
 */
function whenActive(reg: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration> {
  return new Promise((resolve) => {
    const check = () => {
      if (reg.active) resolve(reg);
    };
    check();
    if (reg.active) return;
    const follow = (worker: ServiceWorker | null | undefined) => worker?.addEventListener('statechange', check);
    follow(reg.installing);
    follow(reg.waiting);
    reg.addEventListener?.('updatefound', () => follow(reg.installing));
  });
}

/** The worker once it is active: null where there is none; LATE when the phone has not said within `ms`. */
async function readyWorker(ms: number = PHONE_WAIT_MS): Promise<ServiceWorkerRegistration | null | Late> {
  return within((async () => {
    const reg = await registerWorker();
    return reg ? whenActive(reg) : null;
  })(), ms);
}

/**
 * This phone's subscription: null without one (or without a worker); LATE when the phone has not said within `ms`. Read
 * from the registration itself, never waiting for the worker to say it is ready (an iPhone sometimes never does). A
 * phone set up before the worker moved (SW_SCOPE) has it in the old registration until moveOffPages has moved it: that
 * one counts, so the app opens as it did.
 */
async function subscriptionHere(ms: number = PHONE_WAIT_MS): Promise<PushSubscription | null | Late> {
  return within((async () => {
    const reg = await registerWorker();
    if (!reg) return null;
    const own = await reg.pushManager.getSubscription();
    if (own) return own;
    for (const old of await oldRegistrations()) {
      const sub = await old.pushManager?.getSubscription();
      if (sub) return sub;
    }
    return null;
  })(), ms);
}

/** Notifications allowed here (no Notification at all: an Android app's page, which rings natively). */
function allowedHere(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/** How a phone's move off the pages went (moveOffPages). */
export type MoveOutcome =
  | { result: 'nothing' }
  | { result: 'moved' }
  | { result: 'kept'; reason: string };

/** This page load's move, shared (like the registration). */
let moving: Promise<MoveOutcome> | null = null;

/**
 * Takes the worker off every page on a phone set up before it moved to SW_SCOPE. Its subscription, when it rings, is
 * made again in the worker at SW_SCOPE and the server told; only then does the server forget the old one and the old
 * registration go, so the phone never stops ringing. Any step that fails leaves the old one as it was (it rings as
 * before) and the next open tries again. An iPhone subscribes without a tap when notifications are allowed (seen on the
 * owner's iPhone, iOS 26.3.1, 2026-12-21). Once per page load; never throws.
 *
 * On every page, the sign-in page too (components/alerts-app/worker-move.tsx): the owner's iPhone was signed out when the
 * move first went out, only ever reached the sign-in page, and kept opening on the white page. With nobody signed in the
 * server cannot be told (it answers 401): the phone is subscribed in the new place all the same, with the key its old
 * subscription was made with, and the old registration goes, so the app opens; the subscription is sent when the person
 * signs in (keepSubscriptionFresh, on the home screen). Until then that phone does not ring.
 */
export function moveOffPages(): Promise<MoveOutcome> {
  moving ??= move().catch((error: unknown) => ({ result: 'kept' as const, reason: error instanceof Error ? error.message : String(error) }));
  return moving;
}

/** The key to subscribe with: the old subscription's own (the phone has it, no server needed); else the server's; null without one. */
async function moveKey(sub: PushSubscription): Promise<ArrayBuffer | null> {
  const own = sub.options?.applicationServerKey;
  if (own) return own;
  const key = await within(serverKey(), KEY_WAIT_MS);
  return key === LATE || !key.enabled || !key.public_key ? null : (urlBase64ToUint8Array(key.public_key).buffer as ArrayBuffer);
}

async function move(): Promise<MoveOutcome> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return { result: 'nothing' };
  const old = await within(oldRegistrations(), PHONE_WAIT_MS);
  if (old === LATE) return { result: 'kept', reason: 'the phone did not list its registrations' };
  if (!old.length) return { result: 'nothing' };
  for (const reg of old) {
    // No push manager at all (an Android app's page, an iPhone's Safari tab): nothing to move, the registration just goes.
    const sub = reg.pushManager ? await within(reg.pushManager.getSubscription(), PHONE_WAIT_MS) : null;
    if (sub === LATE) return { result: 'kept', reason: 'the old subscription did not come' };
    if (sub) {
      if (allowedHere()) {
        const applicationServerKey = await moveKey(sub);
        if (!applicationServerKey) return { result: 'kept', reason: 'no push key from the server' };
        const fresh = await readyWorker(TURN_ON_WAIT_MS);
        if (fresh === LATE || !fresh) return { result: 'kept', reason: 'the worker did not start' };
        const made = await within((async () => (await fresh.pushManager.getSubscription()) ?? fresh.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        }))(), TURN_ON_WAIT_MS);
        if (made === LATE) return { result: 'kept', reason: 'the phone did not subscribe in time' };
        const body = subscriptionBody(made.toJSON());
        if (!body) return { result: 'kept', reason: 'the browser gave no subscription keys' };
        try {
          await alertsApi.subscribe(body);
        } catch (error) {
          // Nobody signed in: sent at the next sign-in instead. Any other refusal or failure: the old one stays.
          if (!(error instanceof AlertsApiError && error.status === 401)) throw error;
        }
        if (made.endpoint === sub.endpoint) continue;   // the one just saved (never seen: another registration) is never removed
      }
      await alertsApi.unsubscribe(sub.endpoint).catch(() => null);
      await sub.unsubscribe().catch(() => false);
    }
    if (!(await reg.unregister())) return { result: 'kept', reason: 'the old registration would not go' };
  }
  return { result: 'moved' };
}

// ── the Android app (native.ts): its own permission and Firebase registration instead of web push ──

/** The page's language (the root layout sets <html lang> from the person's choice). */
function pageLocale(): 'en' | 'hi' | 'gu' {
  const lang = document.documentElement.lang;
  return lang === 'hi' || lang === 'gu' ? lang : 'en';
}

/** The app's notifications as the switch's state: on only when allowed and the app can be pushed (its Firebase project). */
async function nativeState(): Promise<PushState> {
  return nativePushState(await callNative<NativeHello>('hello'));
}

/** This phone's Firebase installation (its FID); null outside the app or before Firebase has one. */
async function androidInstallation(): Promise<string | null> {
  const answer = await callNative<{ fid?: string }>('installation', {}, 30_000);
  return answer?.fid || null;
}

/** Tells the server where to push this phone's alerts (on every open, and when the app's registration changes). */
async function registerAndroid(): Promise<boolean> {
  const fid = await androidInstallation();
  if (!fid) return false;
  await alertsApi.registerAndroid({ fid, locale: pageLocale(), app_version: nativeAppVersion(navigator.userAgent) ?? undefined });
  return true;
}

/** Signing out of the app: this phone stops getting that person's alerts. */
export async function forgetThisPhone(): Promise<void> {
  if (!inNativeApp()) return;
  const fid = await androidInstallation();   // never rejects: null without an answer
  if (fid) await alertsApi.unregisterAndroid(fid).catch(() => null);
}

/** The switch's state now: support, the server's key, the permission and whether this phone is subscribed. */
export async function currentState(): Promise<PushState> {
  if (inNativeApp()) return nativeState();
  const support = supportHere();
  if (support !== 'ok') return support;
  // Both at once, each within its time: the state always comes, in seconds.
  const noKey = { enabled: false, public_key: null };
  const [key, sub] = await Promise.all([
    within(serverKey(), KEY_WAIT_MS).then((k) => (k === LATE ? noKey : k), () => noKey),
    subscriptionHere(),
  ]);
  const permission = Notification.permission;
  // The phone did not say in time: one already allowed was set up before, and is taken as ringing, so that the app
  // is never held back for ever (notifications-gate.tsx). The next look, with an answer, puts it right.
  const subscribed = sub === LATE ? permission === 'granted' : Boolean(sub);
  return pushState(support, permission, subscribed, key.enabled);
}

/** Asks for the permission, subscribes this phone and tells the server. The state afterwards. */
export async function turnOn(): Promise<PushState> {
  if (inNativeApp()) {
    // The phone's own question ("Allow FloorBeat Alerts to send you notifications?"): no time limit, the person answers it.
    const answer = await callNative<{ state?: string }>('askNotifications', {}, 0);
    if (answer?.state !== 'on') return answer?.state === 'blocked' ? 'blocked' : answer ? 'off' : 'unsupported';
    const state = await nativeState();
    if (state === 'on') await registerAndroid();
    return state;
  }
  const support = supportHere();
  if (support !== 'ok') return support;
  const key = await serverKey();
  if (!key.enabled || !key.public_key) return 'server-off';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const reg = await readyWorker(TURN_ON_WAIT_MS);
  if (reg === LATE) throw new Error('The phone did not answer in time');
  if (!reg) return 'unsupported';
  const publicKey = key.public_key;
  const sub = await within((async () => (await reg.pushManager.getSubscription()) ?? reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey).buffer as ArrayBuffer,
  }))(), TURN_ON_WAIT_MS);
  if (sub === LATE) throw new Error('The phone did not subscribe in time');
  const body = subscriptionBody(sub.toJSON());
  if (!body) throw new Error('The browser gave no subscription keys');
  await alertsApi.subscribe(body);
  return 'on';
}

/**
 * This phone is set to ring (allowed and subscribed), from the phone alone: an app that needs it
 * (an iPhone, components/alerts-app/notifications-gate.tsx) opens without waiting for the server.
 */
export async function subscribedHere(): Promise<boolean> {
  try {
    if (inNativeApp()) return (await nativeState()) === 'on';
    if (supportHere() !== 'ok' || Notification.permission !== 'granted') return false;
    const sub = await subscriptionHere();
    // allowed, and the phone did not say in time: taken as ringing (see currentState), the app opens
    return sub === LATE ? true : Boolean(sub);
  } catch {
    return false;
  }
}

/** Unsubscribes this phone and removes the server's copy (after a move under way, so it is not made again after). */
export async function turnOff(): Promise<void> {
  if (inNativeApp()) return forgetThisPhone();
  await moveOffPages();
  const sub = await subscriptionHere(TURN_ON_WAIT_MS);
  if (!sub || sub === LATE) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => false);
  await alertsApi.unsubscribe(endpoint).catch(() => null);
}

/**
 * On every open: when the permission is granted and this phone is subscribed, send the server the
 * subscription again (the same endpoint is updated, a changed one replaces it) so a phone that was
 * once set up never silently drops out.
 */
export async function keepSubscriptionFresh(): Promise<void> {
  try {
    if (inNativeApp()) {
      if ((await nativeState()) === 'on') await registerAndroid();
      return;
    }
    if (supportHere() !== 'ok' || Notification.permission !== 'granted') return;
    await moveOffPages();   // first: an old subscription sent after its move would come back to the server, gone
    const sub = await subscriptionHere(TURN_ON_WAIT_MS);
    const body = sub && sub !== LATE ? subscriptionBody(sub.toJSON()) : null;
    if (body) await alertsApi.subscribe(body);
  } catch {
    // best effort: the settings page shows the real state
  }
}

export interface WorkerMessage {
  /** 'alert': a push came; 'open': go to `url` (a tapped notification the worker could not steer a window to). */
  type: 'alert' | 'open';
  url?: string;
}

/**
 * Runs `onMessage` whenever the service worker reports a push or a tap. It says so two ways (open.ts):
 * a message to each window it finds and a broadcast every page hears, so either may be missing on a
 * phone (both reaching the page only refreshes twice). Returns stop().
 */
export function listenForPushes(onMessage: (message: WorkerMessage) => void): () => void {
  const handler = (event: MessageEvent) => {
    const data = event.data as { type?: unknown; url?: unknown } | null;
    if (!data || (data.type !== 'alert' && data.type !== 'open')) return;
    onMessage({ type: data.type, url: typeof data.url === 'string' ? data.url : undefined });
  };
  const stops: Array<() => void> = [];
  const container = typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : null;
  if (container) {
    container.addEventListener('message', handler);
    // Messages wait until the page says it listens; most browsers start them once the page has loaded.
    container.startMessages?.();
    stops.push(() => container.removeEventListener('message', handler));
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(CHANNEL);
      channel.addEventListener('message', handler);
      stops.push(() => channel.close());
    } catch {
      // no channels here: the worker's messages alone
    }
  }
  return () => stops.forEach((stop) => stop());
}

/** The note of a tapped notification (open.ts), taken: the page it names, or null; gone afterwards either way. */
export async function takeOpenNote(nowMs = Date.now()): Promise<string | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(SETTINGS_CACHE);
    const hit = await cache.match(OPEN_KEY);
    if (!hit) return null;
    await cache.delete(OPEN_KEY);
    return openTarget(await hit.json().catch(() => null), nowMs);
  } catch {
    return null;
  }
}

/** After a push, the inbox is asked again this much later too: an alert the first ask missed is in by then. */
export const ASK_AGAIN_MS = 4_000;
/** The worker notes a tap a moment after the phone brings the app to the front: looked for again then. */
const LOOK_AGAIN_MS = 1_000;
/** The same alert named again within this long is the same tap, heard another way (followTapsAnywhere). */
export const SAME_TAP_MS = 2_000;

/** How many parts of this page follow a tapped alert themselves (followAlerts): followTapsAnywhere stands back while any does. */
let followers = 0;

/** Tests: start again with no part of the page following alerts. */
export function forgetFollowers(): void {
  followers = 0;
}

/**
 * While the app is open: a push refreshes the inbox (`refresh`), and a tapped notification's alert is
 * opened (`go`) unless the app is on it already (`here`): when the worker says so, and from the worker's
 * note when the app starts and whenever it comes to the front. Browser only (an effect). Returns stop().
 */
export function followAlerts({ refresh, go, here }: {
  refresh: () => void;
  go: (url: string) => void;
  here: () => string;
}): () => void {
  let stopped = false;
  followers += 1;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  };
  const goTo = (url: string | null) => {
    if (!stopped && url && elsewhere(url, here())) go(url);
  };
  const followNote = () => {
    void takeOpenNote().then(goTo);
  };

  const stopListening = listenForPushes((message) => {
    refresh();
    if (message.type === 'alert') later(refresh, ASK_AGAIN_MS);
    if (message.type === 'open') {
      void takeOpenNote();   // this tap's note: followed now, so it never moves the app later
      goTo(appPage(message.url));
    }
  });
  // The Android app receives its pushes itself (Firebase) and tells the page; its registration changing, the server is told.
  const stopNative = onNativeEvent((event) => {
    if (event === 'push') {
      refresh();
      later(refresh, ASK_AGAIN_MS);
    } else if (event === 'installation') {
      void keepSubscriptionFresh();
    }
  });
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    followNote();
    later(followNote, LOOK_AGAIN_MS);
  };
  followNote();
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    if (!stopped) followers -= 1;
    stopped = true;
    stopListening();
    stopNative();
    document.removeEventListener('visibilitychange', onVisible);
    timers.forEach(clearTimeout);
    timers.clear();
  };
}

/**
 * On every other page of the app (the dashboard's, the stock's): a tapped notification's alert is opened there too. The
 * worker cannot steer a page (none is under it: SW_SCOPE): it brings the app to the front and says where to go, by a
 * message and by its note. The home screen and the alerts' own pages follow that themselves (followAlerts), and this
 * stands back while one does. Only a page in front moves (a computer with several of the app's tabs: the one brought
 * forward). A note is looked for when the app comes to the front, not at the start: a page the worker opened is the
 * alert itself. One tap moves the page once, though it is heard twice (the message and the broadcast). Browser only (an
 * effect). Returns stop().
 */
export function followTapsAnywhere(go: (url: string) => void): () => void {
  let stopped = false;
  let last: { url: string; at: number } | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const mine = () => !stopped && followers === 0 && document.visibilityState === 'visible';
  const goTo = (url: string | null) => {
    if (!url || !mine()) return;
    const now = Date.now();
    if (last && last.url === url && now - last.at >= 0 && now - last.at < SAME_TAP_MS) return;
    last = { url, at: now };
    go(url);
  };
  const followNote = () => {
    if (mine()) void takeOpenNote().then(goTo);
  };
  const stopListening = listenForPushes((message) => {
    if (message.type !== 'open' || !mine()) return;
    void takeOpenNote();   // this tap's note: followed now, so it never moves the app later
    goTo(appPage(message.url));
  });
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    followNote();
    const timer = setTimeout(() => {
      timers.delete(timer);
      followNote();
    }, LOOK_AGAIN_MS);
    timers.add(timer);
  };
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    stopped = true;
    stopListening();
    document.removeEventListener('visibilitychange', onVisible);
    timers.forEach(clearTimeout);
    timers.clear();
  };
}

/** Tells the service worker the person's language (it keeps it for the pushes it shows). */
export async function tellWorkerLocale(locale: string): Promise<void> {
  try {
    const reg = await readyWorker(TURN_ON_WAIT_MS);
    if (reg && reg !== LATE) reg.active?.postMessage({ type: 'locale', locale });
  } catch {
    // no worker here
  }
}

/** The number on the app's icon (Android, desktop): the unread count; nothing when it is 0. */
export function setBadge(unread: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (unread > 0) void nav.setAppBadge?.(unread);
    else void nav.clearAppBadge?.();
  } catch {
    // not supported here
  }
}
