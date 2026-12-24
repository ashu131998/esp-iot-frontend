'use client';

import { useSyncExternalStore } from 'react';

export const WIDE_SCREEN = '(min-width: 640px)'; // Tailwind's sm
export const COMPUTER_SCREEN = '(min-width: 1024px)'; // Tailwind's lg: an app's sidebar shows there instead of its bottom bar

/**
 * A question about the screen, as React asks it (useSyncExternalStore): whether `media` holds now, and a way to be
 * told when that changes (a window made wider or narrower, a tablet turned).
 */
export function screenQuery(media: string) {
  return {
    subscribe(onChange: () => void) {
      const query = window.matchMedia(media);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    matches: () => window.matchMedia(media).matches,
  };
}
const wide = screenQuery(WIDE_SCREEN);
const computer = screenQuery(COMPUTER_SCREEN);

/**
 * False on a phone held upright (below sm), true from sm up and in landscape. Charts are
 * left out on phones: not hidden but never mounted, so their library and their data are
 * not downloaded. False in the server render; corrected right after hydration.
 */
export function useWideScreen(): boolean {
  return useSyncExternalStore(wide.subscribe, wide.matches, () => false);
}

/**
 * True on a computer's screen (from lg up): a list is drawn there as a table, as the dashboard's are, instead of a
 * phone's rows (the owner, 2026-12-24: "for laptop/desktop, make better ui similar to dashboard"). Only one of the
 * two is ever drawn. False in the server render; corrected right after hydration (the Team app's lists come after
 * it, with their data, so a computer never sees the rows first).
 */
export function useComputerScreen(): boolean {
  return useSyncExternalStore(computer.subscribe, computer.matches, () => false);
}
