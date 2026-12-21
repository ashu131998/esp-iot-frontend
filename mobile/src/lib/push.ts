/**
 * This phone's push, with the server: its Firebase installation id (FID) registered for the person signed in, on every
 * start (at most once an hour) and whenever Firebase announces it, and removed when they sign out, so the phone stops
 * ringing for them (query-api POST/DELETE /v1/me/push/android, as the 3.0.1 app's pages did). The alert itself is shown
 * by the app's Kotlin code (modules/floorbeat-native), never waiting for this.
 *
 * Firebase announces the FID (onInstallation) every time the app asks it to register, so an announcement is sent to the
 * server as it is, never answered by asking Firebase again: that would announce it again, for ever (2026-12-21, found on
 * the emulator: 137 % CPU).
 */
import FloorBeatNative from '../../modules/floorbeat-native';
import { api } from './api';
import { APP_VERSION } from './config';
import { chosenLocale } from './i18n';
import { session } from './session';
import { kv } from './storage';

const LAST_KEY = 'fb_push_registered';
const EVERY_MS = 3600_000;

type Last = { fid: string; user: string; locale: string; at: number };

/** Whether this FID needs telling the server: new, for another person or language, or not told for an hour. */
export function needsRegistering(last: Last | null, next: Omit<Last, 'at'>, now: number, everyMs = EVERY_MS): boolean {
  if (!next.fid) return false;
  if (!last) return true;
  if (last.fid !== next.fid || last.user !== next.user || last.locale !== next.locale) return true;
  return now - last.at >= everyMs;
}

async function tellServer(fid: string, force: boolean): Promise<void> {
  if (session.state.status !== 'in' || !fid) return;
  const next = { fid, user: session.state.user.user_id, locale: chosenLocale() ?? 'en' };
  if (!force && !needsRegistering(kv.getJSON<Last>(LAST_KEY), next, Date.now())) return;
  try {
    await api('/v1/me/push/android', { method: 'POST', body: { fid, locale: next.locale, app_version: APP_VERSION } });
    kv.setJSON(LAST_KEY, { ...next, at: Date.now() } satisfies Last);
  } catch {
    // tried again at the next start or announcement
  }
}

/**
 * Registers this phone (asks Firebase for the FID), unless it was told for this person and language within the hour.
 * Quietly does nothing without push in the build or a session.
 */
export async function registerPush(force = false): Promise<void> {
  if (session.state.status !== 'in') return;
  const last = kv.getJSON<Last>(LAST_KEY);
  const told = last !== null && last.user === session.state.user.user_id && last.locale === (chosenLocale() ?? 'en') && Date.now() - last.at < EVERY_MS;
  if (told && !force) return;
  let fid = '';
  try {
    fid = await FloorBeatNative.installation();
  } catch {
    return;
  }
  await tellServer(fid, force);
}

/** Firebase announced the FID: told to the server when it is news (never by asking Firebase again). */
export function onFidAnnounced(fid: string): void {
  void tellServer(fid, false);
}

/** Stops this phone ringing for the person signing out (before the session ends). */
export async function unregisterPush(): Promise<void> {
  let fid = kv.getJSON<Last>(LAST_KEY)?.fid ?? '';
  if (!fid) {
    try {
      fid = await FloorBeatNative.installation();
    } catch {
      return;
    }
  }
  kv.remove(LAST_KEY);
  if (!fid) return;
  await api('/v1/me/push/android', { method: 'DELETE', body: { fid } }).catch(() => undefined);
}
