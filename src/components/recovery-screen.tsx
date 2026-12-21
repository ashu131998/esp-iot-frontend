'use client';

import { useEffect } from 'react';

import { sendReport } from '@/components/boot-watch';
import { errorDetail } from '@/lib/boot-watch';

/** When the page last loaded itself again after an error (this tab's sessionStorage). */
export const RECOVERED_KEY = 'fb-recovered-at';
/** It loads itself again at most once in this long: an error that comes back stays on this screen. */
export const RECOVER_AGAIN_MS = 60_000;

/** Whether the page may load itself again now: not when it did, after an error, a moment ago. */
export function mayRecoverNow(lastAt: string | null | undefined, now: number): boolean {
  const last = Number(lastAt);
  return !lastAt || !Number.isFinite(last) || now - last >= RECOVER_AGAIN_MS || now < last;
}

/**
 * What shows when the app fails to draw a screen (app/error.tsx, and app/global-error.tsx for the frame itself):
 * never an empty page (the owner, 2026-12-21: "im stuck in never ending white screen"). The app's mark, what happened
 * in three languages, and "Open again". The error is reported (components/boot-watch.tsx), and the page loads itself
 * again once: what failed once (a part of the app missing just after an update) is usually there the second time.
 * Styled inline: the app's stylesheet may be what failed.
 */
export function RecoveryScreen({ error, where }: { error: Error & { digest?: string }; where: 'page' | 'app' }) {
  useEffect(() => {
    sendReport('error', errorDetail(error, { boundary: where }));
    try {
      const now = Date.now();
      if (!mayRecoverNow(window.sessionStorage.getItem(RECOVERED_KEY), now)) return;
      window.sessionStorage.setItem(RECOVERED_KEY, String(now));
    } catch {
      return;   // no storage: never risk loading again in a loop
    }
    window.location.reload();
  }, [error, where]);

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', background: '#f8fafc', color: '#0f172a', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <div>
        <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#0f172a" />
          <path d="M25.84 15.09A18 18 0 1 0 38.16 15.09" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M7 32h18l3.5-6 7 12 3.5-6h18" fill="none" stroke="#f5561e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h1 style={{ fontSize: 18, margin: '16px 0 6px' }}>FloorBeat could not open this screen</h1>
        <p lang="hi" style={{ color: '#64748b', margin: '4px 0', fontSize: 14 }}>FloorBeat यह स्क्रीन नहीं खोल सका</p>
        <p lang="gu" style={{ color: '#64748b', margin: '4px 0', fontSize: 14 }}>FloorBeat આ સ્ક્રીન ખોલી શક્યું નહીં</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{ marginTop: 18, padding: '10px 18px', border: 0, borderRadius: 10, background: '#2563eb', color: '#fff', fontSize: 15 }}
        >
          Open again
        </button>
      </div>
    </div>
  );
}
