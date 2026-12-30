/**
 * The screen never zooms, like a native app's (lib/viewport.ts; the owner, 2026-12-21: "i can zoom on the screen, it
 * should never happen, screen should be fixed like in native apps"): the shared viewport, every layout that sets its own
 * keeping it, and the touch-action that stops a pinch or a double tap where the viewport is not obeyed (iPhones).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/app/globals.css', () => ({}));   // the stylesheet is read as text below, not built
vi.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock('next/font/google', () => ({ Geist: () => ({ variable: 'font-sans' }), Geist_Mono: () => ({ variable: 'font-mono' }) }));
vi.mock('@/lib/server/session-user', () => ({ sessionUser: async () => null }));
vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'en', getMessages: async () => null }));
vi.mock('@/lib/server/floorbeat-app', () => ({ inFloorBeatApp: async () => false }));

const { APP_VIEWPORT } = await import('@/lib/viewport');

const NO_ZOOM = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover' };

describe('the screen never zooms', () => {
  it('the shared viewport: as wide as the phone, scale 1 and no more, no zooming by the person', () => {
    expect(APP_VIEWPORT).toEqual(NO_ZOOM);
  });

  it('every layout that sets its own viewport keeps it: the root, the Alerts, Stock and Team apps', async () => {
    const layouts = {
      root: await import('@/app/layout'),
      alerts: await import('@/app/alerts-app/layout'),
      stock: await import('@/app/ims-app/layout'),
      team: await import('@/app/attendance-app/layout'),
    };
    for (const [name, layout] of Object.entries(layouts)) {
      expect(layout.viewport, name).toMatchObject(NO_ZOOM);
    }
  }, 30_000);   // four whole layouts are loaded: on a busy computer that takes longer than a test's usual 5 s

  it('a finger only scrolls the page: no pinch, no double tap (iPhones ignore the viewport\'s no-zoom)', () => {
    const css = readFileSync(join(__dirname, '..', '..', 'app', 'globals.css'), 'utf8');
    expect(css).toMatch(/\nhtml \{\s*touch-action: pan-x pan-y;\s*\}/);
  });
});
