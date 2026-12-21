/**
 * Notifications on this phone, as 3.0.1 asked for them: Android's own "Allow notifications?" question (Android 13 and
 * later), remembered as asked so a refusal reads as "blocked" (only Settings turns it on then).
 */
import { PermissionsAndroid, Platform } from 'react-native';

import FloorBeatNative, { type NotificationsState } from '../../modules/floorbeat-native';

export function notificationsState(): NotificationsState {
  try {
    return FloorBeatNative.notificationsState();
  } catch {
    return 'off';
  }
}

/** Asks the phone (once Android would still ask) and says where notifications stand after. */
export async function askNotifications(): Promise<NotificationsState> {
  const state = notificationsState();
  if (state !== 'off' || Platform.OS !== 'android' || Number(Platform.Version) < 33) return state;
  FloorBeatNative.markNotificationsAsked();
  await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => undefined);
  return notificationsState();
}
