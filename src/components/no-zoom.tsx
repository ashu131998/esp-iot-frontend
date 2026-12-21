'use client';

import { useEffect } from 'react';

/**
 * The screen never zooms (lib/viewport.ts): on iPhones and iPads, which ignore the page's "no zoom", a pinch is stopped
 * here. Drawn once, for every page (app/providers.tsx).
 */
export function NoZoom() {
  useEffect(() => stopPinchZoom(window, document), []);
  return null;
}

const GESTURES = ['gesturestart', 'gesturechange', 'gestureend'] as const;

/**
 * Stops WebKit's pinch: its gesture events (Safari and Home Screen apps on iPhones and iPads) are cancelled. A browser
 * without them (Android, a computer) gets nothing added: the viewport and the touch-action keep its screen still.
 * Returns the undo. No touchmove listener: one that can cancel would make every scroll wait for the page's script.
 */
export function stopPinchZoom(win: object, doc: Pick<Document, 'addEventListener' | 'removeEventListener'>): () => void {
  if (!('ongesturestart' in win)) return () => {};
  const stop = (event: Event) => event.preventDefault();
  for (const type of GESTURES) doc.addEventListener(type, stop, { passive: false });
  return () => {
    for (const type of GESTURES) doc.removeEventListener(type, stop);
  };
}
