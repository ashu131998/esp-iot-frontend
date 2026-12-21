/**
 * The data the app shows, kept on the phone: every answer the API gave (react-query), saved to the app's store and
 * read back synchronously before the first frame, so a screen draws at once with what it showed last, then refreshes
 * (the owner: "maximum performance"). Answers older than a week, or from another version of the app, are dropped.
 */
import { dehydrate, focusManager, hydrate, onlineManager, QueryClient, type DehydratedState } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';

import { APP_VERSION } from './config';
import { kv } from './storage';

const CACHE_KEY = 'fb_query_cache';
const MAX_AGE_MS = 7 * 24 * 3600_000;
const SAVE_EVERY_MS = 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: MAX_AGE_MS,
      retry: 1,
      // A screen with saved data shows it at once; without a network it keeps it (no error over it).
      networkMode: 'offlineFirst',
      refetchOnWindowFocus: true,
    },
    mutations: { networkMode: 'offlineFirst' },
  },
});

type Saved = { version: string; savedAt: number; state: DehydratedState };

/** The saved answers, read back into the cache (synchronously: before the first screen is drawn). */
export function restoreCache(now = Date.now()): void {
  const saved = kv.getJSON<Saved>(CACHE_KEY);
  if (!saved || saved.version !== APP_VERSION || now - saved.savedAt > MAX_AGE_MS) {
    kv.remove(CACHE_KEY);
    return;
  }
  try {
    hydrate(queryClient, saved.state);
  } catch {
    kv.remove(CACHE_KEY);
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;

function save() {
  timer = null;
  const state = dehydrate(queryClient, {
    shouldDehydrateQuery: (query) => query.state.status === 'success' && query.meta?.persist !== false,
  });
  kv.setJSON(CACHE_KEY, { version: APP_VERSION, savedAt: Date.now(), state } satisfies Saved);
}

/** Saves the answers a second after they change (and when the app goes to the background). */
export function keepCacheSaved(): () => void {
  const stopCache = queryClient.getQueryCache().subscribe(() => {
    if (!timer) timer = setTimeout(save, SAVE_EVERY_MS);
  });
  const stopApp = AppState.addEventListener('change', (status) => {
    if (status !== 'active') {
      if (timer) clearTimeout(timer);
      save();
    }
  });
  return () => {
    stopCache();
    stopApp.remove();
  };
}

/** Forgets every answer (signing out: the next person sees nothing of the last). */
export function forgetCache(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  queryClient.clear();
  kv.remove(CACHE_KEY);
}

// The app coming back to the front counts as a focus (screens refresh); the phone's network tells react-query when
// it is online (calls wait while offline instead of failing).
focusManager.setEventListener((onFocus) => {
  const sub = AppState.addEventListener('change', (status) => onFocus(status === 'active'));
  return () => sub.remove();
});
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((net) => setOnline(net.isConnected !== false)),
);
