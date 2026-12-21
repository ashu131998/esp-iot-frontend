/**
 * The app's small store on the phone (SQLite, read synchronously): the language, who is signed in, the last data each
 * screen showed (lib/query.ts), so every screen draws at once on a start, then refreshes. Never secrets: the session's
 * refresh token is in the phone's keystore (lib/session.ts).
 */
import Storage from 'expo-sqlite/kv-store';

export const kv = {
  get(key: string): string | null {
    try {
      return Storage.getItemSync(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      Storage.setItemSync(key, value);
    } catch {
      // a full or broken store: the app works on, it only forgets
    }
  },
  remove(key: string): void {
    try {
      Storage.removeItemSync(key);
    } catch {
      // nothing to forget
    }
  },
  getJSON<T>(key: string): T | null {
    const raw = kv.get(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  setJSON(key: string, value: unknown): void {
    kv.set(key, JSON.stringify(value));
  },
};
