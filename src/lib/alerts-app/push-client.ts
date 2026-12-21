/**
 * Push notifications in the browser: the service worker, the permission, the subscription and the
 * server's copy of it. Browser only; the decisions are in push.ts (tested), the calls in api.ts.
 */
import { alertsApi } from './api';
import { isIOS, isStandalone } from './install';
import { callNative, inNativeApp, nativeAppVersion, onNativeEvent, type NativeHello } from './native';
import { CHANNEL, OPEN_KEY, SETTINGS_CACHE, appPage, elsewhere, openTarget } from './open';
import { nativePushState, pushState, pushSupport, subscriptionBody, urlBase64ToUint8Array, type PushState, type PushSupport } from './push';
import type { PushKey } from './types';

export const SW_PATH = '/alerts-sw.js';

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

/** Registers the service worker, once per page load; null where there is none. */
export function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(null);
  registration ??= navigator.serviceWorker.register(SW_PATH).catch(() => {
    registration = null;
    return null;
  });
  return registration;
}

/** Tests: start again without a registration. */
export function forgetWorker(): void {
  registration = null;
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

/** The worker once it is ready: null where there is none; LATE when the phone has not said within `ms`. */
async function readyWorker(ms: number = PHONE_WAIT_MS): Promise<ServiceWorkerRegistration | null | Late> {
  return within((async () => {
    const reg = await registerWorker();
    if (!reg) return null;
    return navigator.serviceWorker.ready;
  })(), ms);
}

/**
 * This phone's subscription: null without one (or without a worker); LATE when the phone has not said within `ms`. Read
 * from the registration itself, never waiting for the worker to say it is ready (an iPhone sometimes never does).
 */
async function subscriptionHere(ms: number = PHONE_WAIT_MS): Promise<PushSubscription | null | Late> {
  return within((async () => {
    const reg = await registerWorker();
    if (!reg) return null;
    return reg.pushManager.getSubscription();
  })(), ms);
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

/** Unsubscribes this phone and removes the server's copy. */
export async function turnOff(): Promise<void> {
  if (inNativeApp()) return forgetThisPhone();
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
    stopped = true;
    stopListening();
    stopNative();
    document.removeEventListener('visibilitychange', onVisible);
    timers.forEach(clearTimeout);
    timers.clear();
  };
}

/** Tells the service worker the person's language (it keeps it for the pushes it shows). */
export async function tellWorkerLocale(locale: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    (reg.active ?? navigator.serviceWorker.controller)?.postMessage({ type: 'locale', locale });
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
