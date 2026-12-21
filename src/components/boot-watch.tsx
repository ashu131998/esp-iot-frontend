'use client';

import { useEffect } from 'react';

import {
  ERRORS_PER_LOAD, LOADS_KEY, LOOP_REPORTED_KEY, STUCK_AFTER_MS, addLoad, errorDetail, loadOf, loopNow, markLeft, markSwChanged, notesKeptAcrossStarts, readLoads,
  reportLoopNow,
  type LoadNote,
} from '@/lib/boot-watch';
import { inNativeApp } from '@/lib/alerts-app/native';

export type ReportKind = 'reload-loop' | 'error' | 'stuck';

/** What every report says about where the page is (lib/boot-watch.ts). */
function pageContext(): Record<string, unknown> {
  const nav = navigator as Navigator & { standalone?: boolean };
  const worker = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
  return {
    path: location.pathname,
    standalone: nav.standalone ?? window.matchMedia?.('(display-mode: standalone)').matches ?? null,
    online: navigator.onLine,
    visible: document.visibilityState,
    worker: worker ? { controlled: Boolean(worker.controller), state: worker.controller?.state ?? null } : null,
    since_start_ms: Math.round(performance.now()),
  };
}

/**
 * Sends one report to the server (query-api POST /v1/me/client-reports, through the app's API proxy): the signed-in
 * person's only (nobody signed in: nothing is sent). Never throws, never waits, and goes even while the page is left.
 */
export function sendReport(kind: ReportKind, detail: Record<string, unknown>): void {
  try {
    const csrf = document.cookie.match(/(?:^|;\s*)esp_csrf=([^;]+)/)?.[1];
    if (!csrf) return;
    void fetch('/api/v1/me/client-reports', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ kind, detail: { ...detail, ...pageContext() } }),
    }).catch(() => {});
  } catch {
    // a report never breaks the page
  }
}

/**
 * The app watching its own start (lib/boot-watch.ts has the rules): every page load noted, and marked left cleanly
 * when it is left; a loop of loads, an error, or a page still on a splash or a skeleton after STUCK_AFTER_MS reported.
 * Once per page load (app/providers.tsx). Renders nothing.
 */
export function BootWatch() {
  useEffect(() => {
    let store: Storage | null = null;
    try {
      const nav = navigator as Navigator & { standalone?: boolean };
      const installed = notesKeptAcrossStarts({
        standalone: nav.standalone ?? null,
        displayModeStandalone: window.matchMedia?.('(display-mode: standalone)').matches ?? null,
        androidApp: inNativeApp(),
      });
      store = installed ? window.localStorage : window.sessionStorage;
    } catch {
      store = null;
    }
    const now = Date.now();
    const navigation = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
    const at = Math.round(performance.timeOrigin || now);
    let loads: LoadNote[] = [];
    if (store) {
      try {
        loads = addLoad(readLoads(store.getItem(LOADS_KEY)), { at, path: location.pathname, ...loadOf(navigation) });
        store.setItem(LOADS_KEY, JSON.stringify(loads));
        const loop = loopNow(loads, now);
        if (loop && reportLoopNow(store.getItem(LOOP_REPORTED_KEY), now)) {
          store.setItem(LOOP_REPORTED_KEY, String(now));
          sendReport('reload-loop', { loads: loop });
        }
      } catch {
        // no room, or no storage: nothing noted
      }
    }

    const onLeave = () => {
      try {
        if (store) store.setItem(LOADS_KEY, JSON.stringify(markLeft(readLoads(store.getItem(LOADS_KEY)), at)));
      } catch {
        // nothing noted
      }
    };
    let errors = 0;
    const onError = (event: ErrorEvent) => {
      errors += 1;
      if (errors <= ERRORS_PER_LOAD) sendReport('error', errorDetail(event.error ?? event.message, { source: event.filename ?? null, line: event.lineno ?? null }));
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      errors += 1;
      if (errors <= ERRORS_PER_LOAD) sendReport('error', errorDetail(event.reason, { unhandled: true }));
    };
    const onWorkerChange = () => {
      try {
        if (store) store.setItem(LOADS_KEY, JSON.stringify(markSwChanged(readLoads(store.getItem(LOADS_KEY)), at)));
      } catch {
        // nothing noted
      }
    };
    const worker = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    worker?.addEventListener('controllerchange', onWorkerChange);

    const stuck = window.setTimeout(() => {
      if (document.visibilityState !== 'visible') return;   // put away: not stuck
      const busy = [...document.querySelectorAll('[aria-busy="true"]')].map((el) => (el.getAttribute('data-app-switch') ?? el.getAttribute('data-plant-opening') ?? el.className.toString()).slice(0, 80));
      const skeleton = document.querySelectorAll('.animate-pulse').length;
      const text = (document.body?.innerText ?? '').trim().length;
      if (busy.length > 0 || skeleton > 3 || text < 3) sendReport('stuck', { busy, skeleton, text_chars: text, loads });
    }, STUCK_AFTER_MS);

    return () => {
      window.clearTimeout(stuck);
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      worker?.removeEventListener('controllerchange', onWorkerChange);
    };
  }, []);
  return null;
}
