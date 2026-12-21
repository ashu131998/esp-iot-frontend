'use client';

import { useEffect } from 'react';

import { sendReport } from '@/components/boot-watch';
import { callNative, inNativeApp } from '@/lib/alerts-app/native';
import { moveOffPages, registerWorker, tellWorkerLocale } from '@/lib/alerts-app/push-client';
import { dueAgain } from '@/lib/boot-watch';
import { useLocale } from '@/lib/i18n/context';

/** When this phone last said its worker could not be moved off the pages (localStorage), and how often it says so at most. */
export const MOVE_REPORTED_KEY = 'fb-worker-move-reported-at';
export const MOVE_REPORT_EVERY_MS = 24 * 60 * 60_000;

/** Tells the server that the move was not made, and why: once a day at most from one phone. */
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
 * Registers the alerts app's service worker (public/alerts-sw.js) on the app's home screen and on the alerts' pages, and
 * tells it the person's language, so a push rings in Hindi or Gujarati; the Android app is told too (it words its own
 * notifications). A phone set up while the worker was over every page is moved off them, once
 * (lib/alerts-app/push-client.ts moveOffPages); one that could not be says so to the server. Renders nothing.
 */
export function SwBoot() {
  const locale = useLocale();
  useEffect(() => {
    void registerWorker().then(() => tellWorkerLocale(locale));
    if (inNativeApp()) void callNative('setLanguage', { locale });
  }, [locale]);
  useEffect(() => {
    void moveOffPages().then((outcome) => {
      if (outcome.result === 'kept') reportMoveKept(outcome.reason);
    });
  }, []);
  return null;
}
