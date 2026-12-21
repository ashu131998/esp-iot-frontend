'use client';

import { useEffect } from 'react';

import { sendReport } from '@/components/boot-watch';
import { moveOffPages } from '@/lib/alerts-app/push-client';
import { dueAgain } from '@/lib/boot-watch';

/** When this phone last said its worker could not be moved off the pages (localStorage), and how often it says so at most. */
export const MOVE_REPORTED_KEY = 'fb-worker-move-reported-at';
export const MOVE_REPORT_EVERY_MS = 24 * 60 * 60_000;

/** Tells the server that the move was not made, and why: once a day at most from one phone (and only signed in). */
function reportMoveKept(reason: string): void {
  try {
    const now = Date.now();
    if (!dueAgain(window.localStorage.getItem(MOVE_REPORTED_KEY), now, MOVE_REPORT_EVERY_MS)) return;
    window.localStorage.setItem(MOVE_REPORTED_KEY, String(now));
  } catch {
    return;   // no storage: never said on every open
  }
  sendReport('error', { name: 'WorkerMoveKept', message: reason });
}

/**
 * On every page of the app, the sign-in page too (app/providers.tsx): a phone set up while the alerts' service worker
 * was over every page is moved off them, once (lib/alerts-app/push-client.ts moveOffPages); one that could not be says so
 * to the server. On every page because the worker over every page is what leaves an iPhone's Home Screen app on an empty
 * white page, whichever page it opens at: the owner's iPhone, signed out on 2026-12-21, only ever reached the sign-in
 * page and stayed with the old worker while the move ran on the home screen alone. Renders nothing.
 */
export function WorkerMove() {
  useEffect(() => {
    void moveOffPages().then((outcome) => {
      if (outcome.result === 'kept') reportMoveKept(outcome.reason);
    });
  }, []);
  return null;
}
