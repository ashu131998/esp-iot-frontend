/**
 * A session that ended somewhere else: signed out from the Devices page on another device, or its sign-in ran out.
 *
 * The page was drawn with a pass that still looked valid (the middleware checks its signature, not whether it was
 * ended), the server could not say who is signed in, and the browser's own check (/api/auth/me) comes back
 * "nobody" for certain; that check has just cleared the session's cookies. The page is then loaded again, and the
 * sign-in shows. Found on stage, 2026-12-18: a phone signed out from a computer kept its home screen until the
 * next tap.
 *
 * Only a certain answer counts: the API not answering (503, `unavailable`) leaves the page as it is. And at most
 * once in SESSION_OVER_RETRY_MS, so a browser that keeps its cookies anyway never loads the page in a loop.
 */
export const SESSION_OVER_KEY = 'fb-session-over-at';
export const SESSION_OVER_RETRY_MS = 15_000;

/** Whether /api/auth/me answered, for certain, that nobody is signed in. */
export function saysNobody(status: number, body: unknown): boolean {
  if (status !== 200 || !body || typeof body !== 'object') return false;
  const answer = body as { user?: unknown; unavailable?: unknown };
  return (answer.user === null || answer.user === undefined) && answer.unavailable !== true;
}

/** Whether the page may be loaded again now: not if it was, for the same reason, a moment ago. */
export function mayReloadNow(lastAt: string | null | undefined, now: number): boolean {
  const last = Number(lastAt);
  return !lastAt || !Number.isFinite(last) || now - last >= SESSION_OVER_RETRY_MS || now < last;
}

/** Loads the page again so the sign-in shows; false when it just did (or the browser keeps no note of it). */
export function reloadForSessionOver(now: number = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (!mayReloadNow(window.sessionStorage.getItem(SESSION_OVER_KEY), now)) return false;
    window.sessionStorage.setItem(SESSION_OVER_KEY, String(now));
  } catch {
    return false;   // no storage (a private window that refuses it): never risk a loop
  }
  window.location.reload();
  return true;
}
