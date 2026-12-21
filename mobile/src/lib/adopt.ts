/**
 * The first start after the update from 3.0.1 (the Kotlin app, whose screens were all the website's): what the person
 * had there carries over, so nobody signs in again or chooses their language again. The old app's web view kept them
 * in its cookies, which the update keeps (same package): the language (fb_lang) and the website's session, whose
 * refresh token the app trades for a session of its own (the web view then signs in afresh by a hand-off).
 */
import { LOCALE_COOKIE, isLocale } from '@/lib/i18n/locale';

import FloorBeatNative from '../../modules/floorbeat-native';
import { APP_URL } from './config';
import { webLanguageCookie } from './i18n';
import { session } from './session';
import { isTokenAnswer } from './session-core';
import { kv } from './storage';
import { webRefreshToken } from './web-session';

/** Where 3.0.1's pages always were (it had no stage build): its cookies, the language among them, are kept there. */
const OLD_APP_URL = 'https://dashboard.floorbeat.in';

function cookie(name: string, url = APP_URL): string | null {
  let all = '';
  try {
    all = FloorBeatNative.cookies(url);
  } catch {
    return null;
  }
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(all);
  return m ? decodeURIComponent(m[1]) : null;
}

/** The old app's language, kept as the app's own (synchronous: before the first screen). */
export function adoptLanguage(): void {
  if (isLocale(kv.get(LOCALE_COOKIE))) return;
  const old = cookie(LOCALE_COOKIE, OLD_APP_URL);
  if (isLocale(old)) kv.set(LOCALE_COOKIE, old);
}

/** Whether there is an old session to carry over (signed out here, signed in in the web view). */
export function canAdoptSession(): boolean {
  return session.state.status === 'out' && webRefreshToken() !== null;
}

/**
 * Trades the web view's session for the app's own. The website's cookies are dropped after (their refresh token is
 * spent), so the web view's next page signs in by a hand-off. False when it could not (refused, or no network).
 */
export async function adoptSession(post: (path: string, body: unknown) => Promise<{ status: number; data: unknown }>): Promise<boolean> {
  const token = webRefreshToken();
  if (!token) return false;
  const lang = cookie(LOCALE_COOKIE);
  const forgetWebSession = async () => {
    await FloorBeatNative.clearCookies().catch(() => undefined);
    if (isLocale(lang)) await FloorBeatNative.setCookie(APP_URL, webLanguageCookie(lang)).catch(() => undefined);
  };
  try {
    const { status, data } = await post('/v1/auth/refresh', { refresh_token: token });
    if (status === 401) {
      await forgetWebSession();
      return false;
    }
    if (status < 200 || status >= 300 || !isTokenAnswer(data) || !data.user) return false;
    session.signedIn(data);
    await forgetWebSession();
    return true;
  } catch {
    return false;
  }
}
