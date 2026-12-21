/*
 * FloorBeat Alerts: the service worker (registered by components/alerts-app/sw-boot.tsx).
 *
 * It shows each push as a notification (the alert is already in the person's inbox: the push only
 * says to open it), opens the alert when the notification is tapped, subscribes again if the
 * browser changes the subscription, and shows a short offline page when the phone has no network, or a waiting page
 * (asking again by itself) when the network does not answer: a page opened never stays an empty white screen.
 * Nothing is cached: the app is always what the server serves.
 *
 * Plain JavaScript on purpose (no build step); lib/__tests__/alerts-sw.test.ts runs it.
 */
const ICON = '/alerts-icon-192.png';
const BADGE = '/alerts-badge-96.png';
const INBOX = '/';
const APP_NAME = 'FloorBeat Alerts';
/**
 * Where this worker is: on alerts.floorbeat.in the alerts' pages are at its root; anywhere else it is the FloorBeat
 * app (dashboard.floorbeat.in), where they are under /inbox. Pages, notes and messages speak of the alerts app's
 * own paths (/alerts/<id>); only a window the worker opens or steers is given the address.
 */
const IN_FLOORBEAT = typeof self.location?.hostname === 'string' && !/^alerts\./.test(self.location.hostname);

/** The address of one of the alerts app's pages here: "/alerts/<id>", or "/inbox/alerts/<id>" inside FloorBeat. */
function pageAddress(url) {
  if (!IN_FLOORBEAT) return url;
  return url === INBOX ? '/inbox' : `/inbox${url}`;
}
// The same names as src/lib/alerts-app/open.ts: the page reads the note and hears the channel.
const SETTINGS_CACHE = 'fb-alerts-settings';
const OPEN_KEY = '/__open';
const CHANNEL = 'fb-alerts';

// ── the person's language ─────────────────────────────────────────────────────────────────────────
// The page tells the worker the language (sw-boot.tsx); it is kept in the Cache API, which outlives
// the worker. A push carries the facts behind the alert (data.view, from query-api): the words are
// made here in that language, so the phone rings in Hindi or Gujarati even while the app is closed.
async function rememberLocale(locale) {
  try {
    const cache = await caches.open(SETTINGS_CACHE);
    await cache.put('/__locale', new Response(String(locale)));
  } catch {
    // no cache here: English
  }
}

async function readLocale() {
  try {
    const cache = await caches.open(SETTINGS_CACHE);
    const hit = await cache.match('/__locale');
    const value = hit ? (await hit.text()).trim() : '';
    return value === 'hi' || value === 'gu' ? value : 'en';
  } catch {
    return 'en';
  }
}

const WORDS = {
  en: {
    stopped: (m) => `${m} stopped`, stoppedAt: (m, t) => `${m} stopped at ${t}.`, why: 'Why is it down? Tap an answer.',
    running: (m) => `${m} is running again`, back: (m, t, d) => `${m} came back at ${t}${d ? ` after ${d}` : ''}.`,
    which: 'Which configuration is it running? Tap one.', fixed: 'Did you get it running? Tap to answer.',
    shift: (s, t) => `${s} starts at ${t}`, shiftSoon: (s) => `${s} starts soon`, task: (x) => `Task: ${x}`, machines: (x) => `Machines: ${x}`,
    asked: (n) => `${n} has been asked for the reason in the app.`, nobody: 'No operator is assigned to this machine right now.', h: 'h', m: 'm',
    still: (m) => `${m} is still stopped`, waiting: (m, d) => `${m} has been stopped for ${d}. Nobody has said why yet.`, stillNoTime: (m) => `${m} is still stopped. Nobody has said why yet.`,
  },
  hi: {
    stopped: (m) => `${m} रुक गई`, stoppedAt: (m, t) => `${m} ${t} पर रुक गई।`, why: 'यह क्यों रुकी? एक जवाब पर टैप करें।',
    running: (m) => `${m} फिर चल रही है`, back: (m, t, d) => `${m} ${t} पर${d ? ` ${d} के बाद` : ''} फिर चली।`,
    which: 'यह कौन-सा कॉन्फ़िगरेशन चला रही है? एक पर टैप करें।', fixed: 'क्या आपने इसे चला दिया? जवाब के लिए टैप करें।',
    shift: (s, t) => `${s} ${t} पर शुरू होती है`, shiftSoon: (s) => `${s} जल्द शुरू होती है`, task: (x) => `काम: ${x}`, machines: (x) => `मशीनें: ${x}`,
    asked: (n) => `${n} से ऐप में कारण पूछा गया है।`, nobody: 'अभी इस मशीन पर कोई ऑपरेटर नहीं है।', h: 'घं', m: 'मि',
    still: (m) => `${m} अब भी रुकी है`, waiting: (m, d) => `${m} ${d} से रुकी है। अभी तक किसी ने कारण नहीं बताया।`, stillNoTime: (m) => `${m} अब भी रुकी है। अभी तक किसी ने कारण नहीं बताया।`,
  },
  gu: {
    stopped: (m) => `${m} બંધ થઈ`, stoppedAt: (m, t) => `${m} ${t} વાગ્યે બંધ થઈ.`, why: 'તે કેમ બંધ છે? એક જવાબ પર ટૅપ કરો.',
    running: (m) => `${m} ફરી ચાલે છે`, back: (m, t, d) => `${m} ${t} વાગ્યે${d ? ` ${d} પછી` : ''} ફરી ચાલી.`,
    which: 'તે કયું કૉન્ફિગરેશન ચલાવે છે? એક પર ટૅપ કરો.', fixed: 'તમે તેને ચાલુ કરી? જવાબ માટે ટૅપ કરો.',
    shift: (s, t) => `${s} ${t} વાગ્યે શરૂ થાય છે`, shiftSoon: (s) => `${s} જલદી શરૂ થાય છે`, task: (x) => `કામ: ${x}`, machines: (x) => `મશીનો: ${x}`,
    asked: (n) => `${n} ને ઍપમાં કારણ પૂછાયું છે.`, nobody: 'અત્યારે આ મશીન પર કોઈ ઑપરેટર નથી.', h: 'ક', m: 'મિ',
    still: (m) => `${m} હજી બંધ છે`, waiting: (m, d) => `${m} ${d} થી બંધ છે. હજી સુધી કોઈએ કારણ જણાવ્યું નથી.`, stillNoTime: (m) => `${m} હજી બંધ છે. હજી સુધી કોઈએ કારણ જણાવ્યું નથી.`,
  },
};

function timeIn(locale, iso) {
  try {
    const tag = locale === 'hi' ? 'hi-IN' : locale === 'gu' ? 'gu-IN' : 'en-IN';
    return new Intl.DateTimeFormat(tag, { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  } catch {
    return '';
  }
}

function durationIn(locale, minutes) {
  const w = WORDS[locale] || WORDS.en;
  const total = Math.max(1, Math.round(Number(minutes) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h > 0 && m > 0) return `${h} ${w.h} ${m} ${w.m}`;
  if (h > 0) return `${h} ${w.h}`;
  return `${m} ${w.m}`;
}

/** The title and body for a push in the person's language, from the facts; null for a push without them. */
function wordsFor(view, locale, asks) {
  if (!view || typeof view !== 'object' || typeof view.kind !== 'string') return null;
  const w = WORDS[locale] || WORDS.en;
  const machine = view.machine || '';
  const time = view.at ? timeIn(locale, view.at) : '';
  const after = view.down_for_min ? durationIn(locale, view.down_for_min) : '';
  switch (view.kind) {
    case 'machine_down':
      return { title: w.stopped(machine), body: [time ? w.stoppedAt(machine, time) : '', asks ? w.why : ''].filter(Boolean).join(' ') };
    case 'machine_up':
      return { title: w.running(machine), body: [time ? w.back(machine, time, after) : '', asks ? (view.asks === 'fix' ? w.fixed : w.which) : ''].filter(Boolean).join(' ') };
    case 'shift_reminder': {
      const start = view.start ? timeIn(locale, view.start) : '';
      const body = [view.task ? w.task(view.task) : '', view.machines && view.machines.length ? w.machines(view.machines.join(', ')) : ''].filter(Boolean).join(' · ');
      return { title: start ? w.shift(view.shift || '', start) : w.shiftSoon(view.shift || ''), body };
    }
    case 'owner_down': {
      const names = (view.operators || []).filter(Boolean);
      return { title: w.stopped(machine), body: [time ? w.stoppedAt(machine, time) : '', names.length ? w.asked(names.join(', ')) : w.nobody].filter(Boolean).join(' ') };
    }
    case 'owner_up':
      return { title: w.running(machine), body: time ? w.back(machine, time, after) : '' };
    // Nobody answered: the supervisor gets the question, the owner is told.
    case 'machine_down_waiting':
    case 'owner_unanswered': {
      const waited = view.waiting_min ? w.waiting(machine, durationIn(locale, view.waiting_min)) : w.stillNoTime(machine);
      return { title: w.still(machine), body: [waited, asks ? w.why : ''].filter(Boolean).join(' ') };
    }
    default:
      return null;
  }
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/** The push's JSON ({ title, body, data }: query-api notify/web-push.js pushPayload), or plain text as the body. */
function parsePush(data) {
  if (!data) return { title: APP_NAME, body: '', data: {} };
  try {
    const json = data.json();
    return {
      title: (json && json.title) || APP_NAME,
      body: (json && json.body) || '',
      data: (json && typeof json.data === 'object' && json.data) || {},
    };
  } catch {
    return { title: APP_NAME, body: data.text(), data: {} };
  }
}

/**
 * Where a tap goes: a page of this app (a path), never another site; the inbox otherwise. The
 * notification's data says; when a phone hands the tap over without it, its tag ("alert:<id>") still
 * names the alert.
 */
function targetUrl(data, tag) {
  const fromData = data && typeof data.url === 'string' ? data.url : null;
  const fromTag = typeof tag === 'string' && /^alert:[A-Za-z0-9_-]+$/.test(tag) ? `/alerts/${tag.slice('alert:'.length)}` : null;
  const url = fromData || fromTag || INBOX;
  return /^\/(?![/\\])/.test(url) ? url : INBOX;
}

/** The notification for a push: one per alert (its id is the tag), kept on screen for a HIGH one; in the person's language when the facts came. */
function notificationFor(push, locale) {
  const d = push.data || {};
  const id = typeof d.notification_id === 'string' ? d.notification_id : '';
  const words = wordsFor(d.view, locale || 'en', Boolean(d.asks));
  return {
    title: words ? words.title : push.title,
    options: {
      body: words ? words.body : push.body,
      icon: ICON,
      badge: BADGE,
      tag: id ? `alert:${id}` : undefined,
      renotify: Boolean(id),
      requireInteraction: String(d.severity || '').toUpperCase() === 'HIGH',
      data: { url: targetUrl(d), notification_id: id },
      timestamp: Date.now(),
    },
  };
}

/**
 * Tells the open pages of the app, two ways: a message to each window found, and a broadcast every
 * page of the app hears (a phone may not list a window, or not pass the message on).
 */
async function tellPages(message) {
  try {
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(CHANNEL);
      channel.postMessage(message);
      channel.close();
    }
  } catch {
    // no channels here: the messages alone
  }
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const page of pages) page.postMessage(message);
}

self.addEventListener('push', (event) => {
  const push = parsePush(event.data);
  event.waitUntil(readLocale().then((locale) => {
    const n = notificationFor(push, locale);
    return Promise.all([
      self.registration.showNotification(n.title, n.options),
      tellPages({ type: 'alert', notification_id: n.options.data.notification_id, url: n.options.data.url }),
    ]);
  }));
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'locale') event.waitUntil(rememberLocale(data.locale));
});

/**
 * The note of the alert a tap opens (src/lib/alerts-app/open.ts): the app reads it when it starts and
 * when it comes to the front, so a phone that opens the app at its start page still lands on the alert.
 */
async function rememberOpen(url) {
  try {
    const cache = await caches.open(SETTINGS_CACHE);
    await cache.put(OPEN_KEY, new Response(JSON.stringify({ url, at: Date.now() }), { headers: { 'Content-Type': 'application/json' } }));
  } catch {
    // no cache here: the window is steered alone
  }
}

/**
 * An open window of the app comes to the front (while the tap still allows it) and goes to the alert;
 * one the phone will not let this steer is told to go there itself. With no window, one is opened.
 */
async function openAlert(url) {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const page = pages.find((p) => p.focused) || pages.find((p) => p.visibilityState === 'visible') || pages[0];
  if (!page) {
    const opened = await self.clients.openWindow(pageAddress(url));
    if (!opened) await tellPages({ type: 'open', url });
    return opened;
  }
  let front = page;
  if (typeof page.focus === 'function') {
    try {
      front = (await page.focus()) || page;
    } catch {
      // not allowed to bring it forward: steered all the same
    }
  }
  if (typeof front.navigate === 'function') {
    try {
      const moved = await front.navigate(pageAddress(url));
      if (moved) return moved;
    } catch {
      // not steerable (not this worker's yet, or the phone refuses): the page goes itself
    }
  }
  await tellPages({ type: 'open', url });
  return front;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = targetUrl(event.notification.data, event.notification.tag);
  event.waitUntil(rememberOpen(url).then(() => openAlert(url)));
});

/** The CSRF cookie the BFF wants on a write, where a worker can read cookies (Cookie Store API). */
async function csrfToken() {
  try {
    const cookie = self.cookieStore ? await self.cookieStore.get('esp_csrf') : null;
    return cookie ? cookie.value : '';
  } catch {
    return '';
  }
}

/**
 * The browser changed the subscription (a renewal, a new key): subscribe again with the same key
 * and tell the server. Where cookies cannot be read here, the app sends the subscription again
 * the next time it opens (lib/alerts-app/push-client.ts keepSubscriptionFresh).
 */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const previous = event.oldSubscription || null;
    const key = (event.newSubscription && event.newSubscription.options && event.newSubscription.options.applicationServerKey)
      || (previous && previous.options && previous.options.applicationServerKey);
    if (!key) return;
    const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const json = sub.toJSON();
    await fetch('/api/v1/me/push/subscriptions', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': await csrfToken() },
      body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
    });
  })());
});

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${APP_NAME}</title>
<style>body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;text-align:center}
h1{font-size:20px;margin:0 0 8px}p{color:#64748b;margin:4px 0}button{margin-top:16px;padding:10px 18px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-size:15px}</style></head>
<body><div><h1>You are offline</h1><p lang="hi">आप ऑफ़लाइन हैं</p><p lang="gu">તમે ઑફલાઇન છો</p><p>Your alerts will show once the phone is back on the network.</p><button onclick="location.reload()">Try again</button></div>
<script>addEventListener('online',function(){location.reload()});setInterval(function(){location.reload()},5000);</script></body></html>`;

/**
 * How long a page that was asked for may take before the person is shown something. A phone back from sleep sometimes
 * leaves the request waiting on a dead connection for ever, and the app on an empty white screen with it (the owner,
 * 2026-12-21: "when i just open pwa app, im stuck in never ending white screen"). The server's pages start coming in
 * under a second; its slowest answers (a sign-in renewed while the API is slow) within 15.
 */
const PAGE_WAIT_MS = 6000;
/** How soon the waiting page asks again by itself. */
const PAGE_AGAIN_MS = 2000;
/**
 * A request with no answer after this long is taken as dead (the server's slowest answer comes within 15 s): the page
 * may be asked for once more. It is still listened to: an answer that comes after all is the page.
 */
const PAGE_DEAD_MS = 20000;
/** After this long a request is forgotten altogether. */
const PAGE_FORGET_MS = 60000;
/**
 * How many requests for one page may be on their way at once: the first, and one more when the waiting page asks
 * again (on a new connection: a dead one never answers). A sign-in being renewed: one only.
 */
const PAGE_MAX_TRIES = 2;

const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };

/**
 * What is shown when the page has not come in time: the app's mark and "Opening…", asking again by itself (the page
 * stays up while it does, so the screen is never empty) and on a tap.
 */
const WAITING_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><title>FloorBeat</title>
<style>body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;text-align:center}
svg{width:72px;height:72px}h1{font-size:18px;margin:16px 0 6px}p{color:#64748b;margin:4px 0;font-size:14px}button{margin-top:18px;padding:10px 18px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-size:15px}</style></head>
<body><div><svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#0f172a"/><path d="M25.84 15.09A18 18 0 1 0 38.16 15.09" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path d="M7 32h18l3.5-6 7 12 3.5-6h18" fill="none" stroke="#f5561e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>
<h1>Opening FloorBeat…</h1><p lang="hi">FloorBeat खुल रहा है…</p><p lang="gu">FloorBeat ખૂલી રહ્યું છે…</p><p>The network is slow. Trying again by itself.</p><button onclick="location.reload()">Try again</button></div>
<script>setTimeout(function(){location.reload()},${PAGE_AGAIN_MS});</script></body></html>`;

/** Renewing the sign-in (app/api/auth/session-restore): the server's renewal is good once only, so it is never asked for twice at once. */
function renewsSignIn(url) {
  return /\/api\/auth\/session-restore(?:[/?#]|$)/.test(String(url));
}

/** The pages asked for and not handed over yet, by address: the requests still on their way, [{ at, answer }]. */
const pagesAsked = new Map();

/**
 * The requests on their way for a page. The first time: one. When the waiting page asks again, the ones still on their
 * way are kept (a slow page that comes is the page: it is never asked for in a circle) and one more is sent while fewer
 * than PAGE_MAX_TRIES are younger than PAGE_DEAD_MS; a sign-in being renewed is sent again only once the last is dead.
 * A request that fails (no network) leaves the list. Requests are never cut off: a sign-in renewed late still reaches
 * the phone with its cookies.
 */
function askFor(request) {
  const now = Date.now();
  const tries = (pagesAsked.get(request.url) || []).filter((t) => !t.failed && now - t.at < PAGE_FORGET_MS);
  const live = tries.filter((t) => now - t.at < PAGE_DEAD_MS).length;
  if (live === 0 || (!renewsSignIn(request.url) && live < PAGE_MAX_TRIES)) {
    const attempt = { at: now, failed: false, answer: null };
    attempt.answer = fetch(request).then((response) => response, () => {
      attempt.failed = true;
      return null;
    });
    tries.push(attempt);
  }
  pagesAsked.set(request.url, tries);
  return tries;
}

/** The first of the requests to bring an answer; null once every one of them has failed (no network). */
function firstAnswer(tries) {
  return new Promise((resolve) => {
    let left = tries.length;
    tries.forEach((attempt) => attempt.answer.then((response) => {
      left -= 1;
      if (response) resolve(response);
      else if (left === 0) resolve(null);
    }));
  });
}

/**
 * The page asked for: the first answer of the requests on their way for it; the offline page when every one of them
 * failed; the waiting page when nothing has come within PAGE_WAIT_MS (it asks again, and is given the answer once it
 * is here).
 */
function pageFor(request) {
  const tries = askFor(request);
  const LATE = {};
  let timer = null;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(LATE), PAGE_WAIT_MS);
  });
  return Promise.race([firstAnswer(tries), late]).then((response) => {
    clearTimeout(timer);
    if (response === LATE) return new Response(WAITING_HTML, { status: 503, headers: HTML_HEADERS });
    // answered (an answer is used once), or every request failed: the next asking goes out afresh
    if (pagesAsked.get(request.url) === tries) pagesAsked.delete(request.url);
    return response ?? new Response(OFFLINE_HTML, { status: 503, headers: HTML_HEADERS });
  });
}

self.addEventListener('fetch', (event) => {
  // only a page being opened; a form sent (never GET) goes as the browser sends it
  if (event.request.mode !== 'navigate' || (event.request.method && event.request.method !== 'GET')) return;
  event.respondWith(pageFor(event.request));
});

// For the tests.
self.__floorbeatAlerts = { parsePush, notificationFor, targetUrl, openAlert, rememberOpen, wordsFor, readLocale, pageAddress, renewsSignIn };
