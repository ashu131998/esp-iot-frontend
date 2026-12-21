/**
 * The app watching its own start on a phone, and telling the server when it goes wrong (the owner, 2026-12-21: "when i
 * just open pwa app, im stuck in never ending white screen"; "if i restart the app, then it is working fine"). The server
 * saw the home page loaded every three seconds for a minute and cannot see why: the phone says it now, by itself
 * (query-api client-reports.js keeps the reports), so the cause is found without asking anyone to test.
 *
 *  - every page load is noted: when, how it came (a new page, a reload, back), where, whether its page came from a cache
 *    and through how many redirects, and, once it is left, that it was left cleanly (a load never left cleanly ended in
 *    a crash, or the app was closed). In the installed app the notes outlive the app being started again (localStorage:
 *    on 2026-12-21 a phone loaded the home page every 3.5 s and the per-tab notes never saw it); in a browser they are
 *    the tab's (sessionStorage), so a few tabs opened together are no loop;
 *  - three loads within LOOP_WINDOW_MS is a loop: reported once, with the loads;
 *  - an error in the page is reported (the first few of each load);
 *  - the app still showing nothing but a splash or a skeleton after STUCK_AFTER_MS is reported.
 *
 * Pure: the rules. components/boot-watch.tsx runs them in the page.
 */

export const LOADS_KEY = 'fb-loads';
export const LOOP_REPORTED_KEY = 'fb-loop-reported-at';
/** Loads within this long of each other, LOOP_MIN_LOADS of them, are a loop. */
export const LOOP_WINDOW_MS = 20_000;
export const LOOP_MIN_LOADS = 3;
/** How many loads are kept to show the loop. */
export const LOADS_KEPT = 10;
/** A page still on a splash or a skeleton after this long is stuck. */
export const STUCK_AFTER_MS = 12_000;
/** The most errors one load reports. */
export const ERRORS_PER_LOAD = 3;

export interface LoadNote {
  /** When it started (ms since 1970). */
  at: number;
  /** How it came: 'navigate', 'reload', 'back_forward', 'prerender', or '?' when the browser does not say. */
  nav: string;
  path: string;
  /** Left cleanly (the page said goodbye); false for the load still open, or one that crashed or was closed. */
  clean: boolean;
  /** Its page came from a cache (nothing over the network); null when the browser does not say. */
  cached?: boolean | null;
  /** Redirects on the way to it (a sign-in renewed on the way: 2). */
  redirects?: number | null;
  /** The page's service worker changed while it was open (it should never take over a page: public/alerts-sw.js). */
  swChanged?: boolean;
}

/** What the browser says of how this page came: its way, whether from a cache, through how many redirects. */
export function loadOf(navigation: { type?: unknown; transferSize?: unknown; redirectCount?: unknown } | null | undefined): Pick<LoadNote, 'nav' | 'cached' | 'redirects'> {
  const size = typeof navigation?.transferSize === 'number' ? navigation.transferSize : null;
  return {
    nav: typeof navigation?.type === 'string' ? navigation.type : '?',
    cached: size === null ? null : size === 0,
    redirects: typeof navigation?.redirectCount === 'number' ? navigation.redirectCount : null,
  };
}

/** Where the notes are kept: the installed app's outlive it being started again; a browser tab's are the tab's own. */
export function notesKeptAcrossStarts(env: { standalone?: boolean | null; displayModeStandalone?: boolean | null; androidApp?: boolean }): boolean {
  return Boolean(env.standalone || env.displayModeStandalone || env.androidApp);
}

/** The notes as kept: never trusted (another version may have written them). */
export function readLoads(raw: string | null | undefined): LoadNote[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((n): n is LoadNote => Boolean(n) && typeof n.at === 'number' && typeof n.nav === 'string' && typeof n.path === 'string' && typeof n.clean === 'boolean');
  } catch {
    return [];
  }
}

/** The notes with this load added, the newest LOADS_KEPT. */
export function addLoad(loads: LoadNote[], load: Omit<LoadNote, 'clean'>): LoadNote[] {
  return [...loads, { ...load, clean: false }].slice(-LOADS_KEPT);
}

/** The notes with the load that started at `at` marked as left cleanly. */
export function markLeft(loads: LoadNote[], at: number): LoadNote[] {
  return loads.map((n) => (n.at === at ? { ...n, clean: true } : n));
}

/** The notes with the load that started at `at` marked as having seen its service worker change. */
export function markSwChanged(loads: LoadNote[], at: number): LoadNote[] {
  return loads.map((n) => (n.at === at ? { ...n, swChanged: true } : n));
}

/** The loads of the loop going on now (the last LOOP_MIN_LOADS or more, each within LOOP_WINDOW_MS of `now`); null when there is none. */
export function loopNow(loads: LoadNote[], now: number): LoadNote[] | null {
  const recent = loads.filter((n) => now - n.at >= 0 && now - n.at <= LOOP_WINDOW_MS);
  return recent.length >= LOOP_MIN_LOADS ? recent : null;
}

/** Whether a loop is reported now: once per loop (not again while the same one goes on). */
export function reportLoopNow(lastReportedAt: string | null | undefined, now: number): boolean {
  const last = Number(lastReportedAt);
  return !lastReportedAt || !Number.isFinite(last) || now - last > LOOP_WINDOW_MS || now < last;
}

/** Whether something last done at `lastAt` (a time kept as text) is due again `everyMs` later: also when never done, or the clock went back. */
export function dueAgain(lastAt: string | null | undefined, now: number, everyMs: number): boolean {
  const last = Number(lastAt);
  return !lastAt || !Number.isFinite(last) || now - last >= everyMs || now < last;
}

/** An error as reported: its message and where it came from, short. */
export function errorDetail(error: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const e = error as { name?: unknown; message?: unknown; stack?: unknown; digest?: unknown } | null | undefined;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : v == null ? null : String(v).slice(0, max));
  return {
    name: text(e?.name, 80),
    message: text(e?.message ?? (typeof error === 'string' ? error : null), 400),
    digest: text(e?.digest, 80),
    stack: text(e?.stack, 1200),
    ...extra,
  };
}
