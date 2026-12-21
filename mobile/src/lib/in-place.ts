/**
 * A page opened "in place": it appears without sliding in, because what covers the screen at that moment is already
 * that page's own skeleton (a plant's app opened from the plant cards: components/plants.tsx). Called right before the
 * page is pushed; for a second the app's stack (app/(app)/_layout.tsx) pushes without an animation, then pages slide as
 * always (the way back from that page too).
 *
 * Not a route parameter: the router gives a parameter to the last page of an address only. The Alerts app is a group
 * of pages (inbox, stop summary, settings) inside one screen of the stack, so that screen never had the parameter and
 * slid in over its own skeleton (the owner, 2026-12-21: "after a swipe right flash, making me feel that 2 screens are
 * there, in other apps this is smooth": Dashboard and Stock are single pages, which did have it).
 */
import { useSyncExternalStore } from 'react';

export const IN_PLACE_MS = 1000;

let on = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(value: boolean) {
  if (on === value) return;
  on = value;
  for (const listener of listeners) listener();
}

/** The next page pushed (within a second) appears in place. */
export function openInPlace(): void {
  if (timer) clearTimeout(timer);
  set(true);
  timer = setTimeout(() => {
    timer = null;
    set(false);
  }, IN_PLACE_MS);
}

export function inPlaceNow(): boolean {
  return on;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether pages open in place just now (the stack draws again when it changes). */
export function useInPlace(): boolean {
  return useSyncExternalStore(subscribe, inPlaceNow, inPlaceNow);
}
