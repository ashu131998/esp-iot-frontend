/**
 * Signing out of the app: the phone stops ringing for the person (its push registration removed), both sessions end at
 * the API (the app's, and the web view's, by its refresh token), and nothing of them stays on the phone (the saved
 * data, the web view's cookies). The language stays (it is the phone's, not the person's).
 */
import FloorBeatNative from '../../modules/floorbeat-native';
import { api } from './api';
import { APP_URL } from './config';
import { chosenLocale, webLanguageCookie } from './i18n';
import { unregisterPush } from './push';
import { forgetCache } from './query';
import { session } from './session';
import { webRefreshToken } from './web-session';

export async function signOut(): Promise<void> {
  const own = session.refreshToken;
  const web = webRefreshToken();
  await unregisterPush();
  await Promise.all([
    own ? api('/v1/auth/logout', { method: 'POST', body: { refresh_token: own } }).catch(() => undefined) : null,
    web ? api('/v1/auth/logout', { method: 'POST', body: { refresh_token: web } }).catch(() => undefined) : null,
  ]);
  forgetCache();
  await FloorBeatNative.clearCookies().catch(() => undefined);
  const locale = chosenLocale();
  if (locale) await FloorBeatNative.setCookie(APP_URL, webLanguageCookie(locale)).catch(() => undefined);
  session.end('signed-out');
}
