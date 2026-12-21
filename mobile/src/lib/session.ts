/**
 * The app's one session (lib/session-core.ts), on the phone: the refresh token in its keystore, who is signed in in
 * the app's store. React reads it with useSession().
 */
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import { API_URL, APP_VERSION } from './config';
import { createSession, type SessionState } from './session-core';
import { kv } from './storage';

export const session = createSession({
  secure: {
    get: (key) => {
      try {
        return SecureStore.getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => SecureStore.setItem(key, value),
    remove: (key) => {
      void SecureStore.deleteItemAsync(key).catch(() => undefined);
    },
  },
  store: kv,
  post: async (path, body) => {
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-FloorBeat-UA': `FloorBeat/${APP_VERSION} (Android)` },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  },
  now: () => Date.now(),
});

export function useSession(): SessionState {
  return useSyncExternalStore(session.subscribe, () => session.state, () => session.state);
}
