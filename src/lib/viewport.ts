import type { Viewport } from 'next';

/**
 * The FloorBeat apps' screen, fixed like a native app's (the owner, 2026-12-21: "i can zoom on the screen, it should
 * never happen, screen should be fixed like in native apps"): as wide as the phone, never zoomed by a pinch or a double
 * tap, drawn under the iPhone's home indicator (the bottom bars keep clear of it with env(safe-area-inset-bottom)).
 *
 * Android keeps to maximum-scale and user-scalable here. iPhones and iPads ignore user-scalable since iOS 10: their
 * pinch is stopped by components/no-zoom.tsx, their double tap by app/globals.css (touch-action on html), and
 * maximum-scale still keeps them from zooming into a box being typed in. Every layout that sets its own viewport starts
 * from this one.
 */
export const APP_VIEWPORT = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
} satisfies Viewport;
