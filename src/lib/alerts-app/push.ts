/**
 * Push notifications, the pure part: whether this phone can receive them, what state the switch
 * is in, and the subscription as the server wants it. The browser calls are in push-client.ts.
 *
 * iPhones only deliver Web Push to an app added to the Home Screen (iOS 16.4 and later), so Safari
 * itself gets "install first". Android Chrome and desktop browsers work as they are.
 */
import type { Translate } from '@/lib/i18n/translate';

import type { Phone } from './access-client';
import type { NativeHello } from './native';

export type PushSupport = 'ok' | 'needs-install' | 'unsupported';

export interface PushEnvironment {
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
  ios: boolean;
  /** Opened from the Home Screen (standalone), not inside the browser. */
  standalone: boolean;
}

/** Whether notifications can work here at all, and if not, why. */
export function pushSupport(env: PushEnvironment): PushSupport {
  if (env.ios && !env.standalone) return 'needs-install';
  if (!env.serviceWorker || !env.pushManager || !env.notification) return env.ios ? 'needs-install' : 'unsupported';
  return 'ok';
}

export type PushState = PushSupport | 'server-off' | 'blocked' | 'off' | 'on';

/** The switch's state from what the browser and the server say. */
export function pushState(
  support: PushSupport,
  permission: 'default' | 'granted' | 'denied' | null,
  subscribed: boolean,
  serverEnabled: boolean,
): PushState {
  if (support !== 'ok') return support;
  if (!serverEnabled) return 'server-off';
  if (permission === 'denied') return 'blocked';
  if (permission === 'granted' && subscribed) return 'on';
  return 'off';
}

/**
 * On a phone the signed-in app opens only once the phone rings (the user, 2026-11-21: "in iphone
 * also, enabling notification in starting and pwa install is necessary to access the app"; "im
 * hoping alerts.floorbeat.in and apk ui is same": the iPhone app and the Android app alike). What it
 * shows until then (components/alerts-app/notifications-gate.tsx): the tap that turns them on, the
 * way back when the phone blocked them, or a phone too old for them (update it).
 */
export type NotificationsStep = 'app' | 'checking' | 'turn-on' | 'blocked' | 'update';

/**
 * Whether the app itself shows at this step: once the phone rings, and while it is still being looked at (never an
 * empty splash in between: the owner, 2026-12-21, "im stuck in never ending white screen"). Only a phone found not to
 * ring is held back, on the screen that says how to turn notifications on.
 */
export function showsApp(step: NotificationsStep): step is 'app' | 'checking' {
  return step === 'app' || step === 'checking';
}

export function notificationsStep(state: PushState | 'checking'): NotificationsStep {
  switch (state) {
    case 'on':
      return 'app';
    // The server cannot send pushes yet: nothing this phone could do, so the app is not held back.
    case 'server-off':
      return 'app';
    case 'off':
      return 'turn-on';
    case 'blocked':
      return 'blocked';
    // Inside the installed app, no Web Push at all: an iOS older than 16.4, or an old browser under the Android app.
    case 'needs-install':
    case 'unsupported':
      return 'update';
    default:   // still looking ('ok' is on its way to one of the above)
      return 'checking';
  }
}

/**
 * The Android app's notifications as the switch's state (its own permission and its Firebase registration instead of
 * web push: the 3.0.1 app's pages asked its bridge, the 4.0.0 app asks its own code): on only when allowed and the app
 * can be pushed (its Firebase project); unsupported without an answer.
 */
export function nativePushState(hello: Pick<NativeHello, 'notifications' | 'push'> | null | undefined): PushState {
  if (!hello) return 'unsupported';
  if (hello.notifications === 'blocked') return 'blocked';
  if (hello.notifications !== 'on') return 'off';
  return hello.push ? 'on' : 'server-off';
}

/** What the notifications step says on this phone (components/alerts-app/notifications-gate.tsx, and the Android app's own). */
export function notificationsStepWords(
  step: Exclude<NotificationsStep, 'app' | 'checking'>,
  phone: Phone,
  t: Translate,
): { title: string; lead: string; steps: string[] } {
  const iphone = phone === 'iphone';
  if (step === 'turn-on') {
    return {
      title: t('Turn on notifications'),
      lead: t('FloorBeat Alerts works only with notifications on, so your phone rings the moment a machine stops.'),
      steps: [t('Tap “Turn on notifications” below.'), t('When your phone asks, tap “Allow”.')],
    };
  }
  if (step === 'blocked') {
    return {
      title: t('Notifications are blocked'),
      lead: t('FloorBeat Alerts works only with notifications on. Allow them in your phone’s Settings:'),
      steps: iphone
        ? [
          t('Open the Settings app on your iPhone.'),
          t('Tap “Notifications”, then “FloorBeat Alerts”.'),
          t('Turn on “Allow Notifications”.'),
          t('Come back here and tap “Turn on notifications”.'),
        ]
        : [
          t('Open your phone’s Settings, then “Apps”, then “FloorBeat Alerts”.'),
          t('Tap “Notifications” and turn them on.'),
          t('Come back here and tap “Turn on notifications”.'),
        ],
    };
  }
  return iphone
    ? {
      title: t('Update your iPhone'),
      lead: t('FloorBeat Alerts needs notifications, and an iPhone gives them to Home Screen apps from iOS 16.4.'),
      steps: [
        t('Open Settings, then General, then Software Update, and install the update.'),
        t('Then open FloorBeat Alerts again from your Home Screen.'),
      ],
    }
    : {
      title: t('Update Chrome'),
      lead: t('FloorBeat Alerts needs notifications, and this phone’s browser cannot give them yet.'),
      steps: [t('Open the Play Store and update Chrome.'), t('Then open FloorBeat Alerts again.')],
    };
}

/** A VAPID public key (base64url) as the bytes pushManager.subscribe takes. */
export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** The subscription as POST /v1/me/push/subscriptions takes it; null when the browser gave no keys. */
export function subscriptionBody(json: { endpoint?: string | null; keys?: Record<string, string> | null } | null | undefined): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  const endpoint = json?.endpoint ?? '';
  const p256dh = json?.keys?.p256dh ?? '';
  const auth = json?.keys?.auth ?? '';
  if (!endpoint.startsWith('https://') || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}
