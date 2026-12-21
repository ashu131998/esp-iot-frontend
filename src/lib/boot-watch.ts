/**
 * The app watching its own start on a phone, and telling the server when it goes wrong (the owner, 2026-12-21: "when i
 * just open pwa app, im stuck in never ending white screen"; "if i restart the app, then it is working fine"). The server
 * saw the home page loaded every three seconds for a minute and cannot see why: the phone says it now, by itself
 * (query-api client-reports.js keeps the reports), so the cause is found without asking anyone to test.
 *
 *  - every page load is noted (this tab's sessionStorage): when, how it came (a new page, a reload, back), where, and,
 *    once it is left, that it was left cleanly (a load whose page was never left cleanly ended in a crash);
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
  /** Left cleanly (the page said goodbye); false for the load still open, or one that crashed. */
  clean: boolean;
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
