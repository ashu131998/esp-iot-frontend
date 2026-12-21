'use client';

import { useEffect } from 'react';

import { callNative, inNativeApp } from '@/lib/alerts-app/native';
import { registerWorker, tellWorkerLocale } from '@/lib/alerts-app/push-client';
import { useLocale } from '@/lib/i18n/context';

/**
 * Registers the alerts app's service worker (public/alerts-sw.js) on the app's home screen and on the alerts' pages, and
 * tells it the person's language, so a push rings in Hindi or Gujarati; the Android app is told too (it words its own
 * notifications). A phone set up while the worker was over every page is moved off them on any page of the app
 * (components/alerts-app/worker-move.tsx). Renders nothing.
 */
export function SwBoot() {
  const locale = useLocale();
  useEffect(() => {
    void registerWorker().then(() => tellWorkerLocale(locale));
    if (inNativeApp()) void callNative('setLanguage', { locale });
  }, [locale]);
  return null;
}
