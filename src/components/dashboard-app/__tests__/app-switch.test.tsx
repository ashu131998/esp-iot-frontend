/**
 * Moving between the FloorBeat app's apps (components/dashboard-app/app-switch.tsx): which app an address is
 * (lib/dashboard-app.ts appOfPath), and the cover each app draws the moment a tap leaves it for another: that
 * app's skeleton over the whole screen, until it is here (the owner, 2026-12-18: "as soon as i click, at least i
 * should see loading skeleton"). Nothing for a move inside the same app (its own page swap answers that), nor for
 * addresses outside the apps. Rendered on the server.
 */
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { appOfPath, screenOfPath } from '@/lib/dashboard-app';

const nav: { pending: string | null } = { pending: null };
vi.mock('@/lib/navigation-context', () => ({ usePendingPath: () => nav.pending, useNavigate: () => vi.fn(), useInSwapScope: () => false }));
vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => <a href={href} className={className}>{children}</a>,
}));

const { AppSkeleton, AppSwitchCover, AppSwitchLink, switchingTo } = await import('@/components/dashboard-app/app-switch');

const html = (node: ReactNode) => renderToString(<>{node}</>).replaceAll('<!-- -->', '');

describe('appOfPath: which app an address of the FloorBeat app opens', () => {
  it('a factory\'s people: / the home screen, /inbox the alerts, /ims the stock, any other page the dashboard', () => {
    expect(appOfPath('/')).toBe('home');
    expect(appOfPath('')).toBe('home');
    for (const p of ['/inbox', '/inbox/', '/inbox/alerts/al-1', '/inbox/settings', '/inbox?x=1']) expect(appOfPath(p), p).toBe('alerts');
    for (const p of ['/ims', '/ims/stock', '/ims/add', '/ims/stock?q=red#top']) expect(appOfPath(p), p).toBe('stock');
    for (const p of ['/attendance', '/attendance/', '/attendance/workers', '/attendance/workers/wkr-1?month=2026-11', '/attendance/to-fix', '/attendance/month']) expect(appOfPath(p), p).toBe('attendance');
    for (const p of ['/overview', '/status-timeline', '/energy', '/alerts', '/team', '/support']) expect(appOfPath(p), p).toBe('dashboard');
  });

  it('our staff: a factory\'s apps, its alerts, its stock, its dashboard pages', () => {
    expect(appOfPath('/factories/inani-marbles/apps')).toBe('home');
    expect(appOfPath('/factories/inani-marbles/inbox/settings')).toBe('alerts');
    expect(appOfPath('/factories/inani-marbles/ims/stock')).toBe('stock');
    expect(appOfPath('/factories/inani-marbles/ims')).toBe('dashboard');   // the dashboard's own Stock page
    expect(appOfPath('/factories/inani-marbles/attendance')).toBe('attendance');
    expect(appOfPath('/factories/inani-marbles/attendance/workers')).toBe('attendance');
    expect(appOfPath('/factories/inani-marbles')).toBe('dashboard');
    expect(appOfPath('/factories/inani-marbles/status-timeline')).toBe('dashboard');
  });

  it('not one of the apps: signing in, the staff console, the API, the routes behind the middleware', () => {
    for (const p of ['/login', '/login?next=/', '/signup', '/forgot-password', '/reset-password', '/f/mill/login', '/internal',
      '/internal/factories', '/admin', '/api/auth/me', '/dashboard-app/home/mill', '/alerts-app', '/ims-app/stock', '/attendance-app/workers', '/factories', '/_next/x',
      '/devices']) {
      expect(appOfPath(p), p).toBeNull();
    }
  });
});

describe('screenOfPath: the screen an address opens, for its skeleton', () => {
  it('a client\'s page of plant cards and its Overall page, each its own; the plain /plants and /overall the home screen', () => {
    for (const p of ['/plants/dashboard', '/plants/alerts', '/plants/stock/', '/plants/attendance?x=1']) expect(screenOfPath(p), p).toBe('plants');
    for (const p of ['/overall/dashboard', '/overall/alerts#top', '/overall/stock/']) expect(screenOfPath(p), p).toBe('overall');
    expect(screenOfPath('/plants')).toBe('home');
    expect(screenOfPath('/overall')).toBe('home');
  });

  it('any other address: as appOfPath says', () => {
    for (const p of ['/', '/inbox', '/ims/stock', '/attendance/workers', '/overview', '/factories/m/apps', '/factories/m/inbox', '/login', '/internal', '/plants/a/b']) {
      expect(screenOfPath(p), p).toBe(appOfPath(p));
    }
  });
});

describe('the cover', () => {
  it('a tap to another app: that app\'s skeleton over the whole screen', () => {
    for (const [pending, here, to] of [
      ['/inbox', 'home', 'alerts'], ['/overview', 'home', 'dashboard'], ['/ims/stock', 'home', 'stock'],
      ['/attendance', 'home', 'attendance'], ['/', 'attendance', 'home'], ['/factories/m/attendance/workers', 'home', 'attendance'], ['/factories/m/apps', 'attendance', 'home'],
      ['/', 'alerts', 'home'], ['/', 'dashboard', 'home'], ['/', 'stock', 'home'], ['/factories/m/apps', 'dashboard', 'home'],
      // a client with several plants (2026-12-21): a tile's plant cards, Overall from them and back, a plant's app, home
      ['/plants/dashboard', 'home', 'plants'], ['/plants/stock', 'home', 'plants'], ['/overall/dashboard', 'plants', 'overall'],
      ['/plants/dashboard', 'overall', 'plants'], ['/overview', 'plants', 'dashboard'], ['/inbox', 'plants', 'alerts'], ['/', 'plants', 'home'],
    ] as const) {
      nav.pending = pending;
      expect(switchingTo(pending, here)).toBe(to);
      const out = html(<AppSwitchCover here={here} />);
      expect(out, `${here} → ${pending}`).toContain(`data-app-switch="${to}"`);
      expect(out).toContain('fixed inset-0');
      expect(out).toContain('aria-busy="true"');
    }
  });

  it('nothing on the way, a move inside the same app, or an address outside the apps: no cover', () => {
    for (const [pending, here] of [[null, 'home'], ['/inbox/settings', 'alerts'], ['/energy', 'dashboard'], ['/ims/add', 'stock'], ['/attendance/workers', 'attendance'], ['/attendance/month', 'attendance'], ['/login', 'home'], ['/internal', 'dashboard'], [null, 'plants'], ['/devices', 'plants']] as const) {
      nav.pending = pending;
      expect(switchingTo(pending, here)).toBeNull();
      expect(html(<AppSwitchCover here={here} />)).toBe('');
    }
  });

  it('each app\'s skeleton in its own shape', () => {
    expect(html(<AppSkeleton app="home" />)).toContain('md:grid-cols-3');            // the tiles
    expect(html(<AppSkeleton app="alerts" />)).toContain('max-w-lg');                 // the phone column, with the inbox
    expect(html(<AppSkeleton app="stock" />)).toContain('h-11 w-full rounded-xl');    // the search
    expect(html(<AppSkeleton app="attendance" />)).toContain('grid grid-cols-4 gap-2');   // the Team app: the four counts of today, in a row
    expect(html(<AppSkeleton app="attendance" />)).toContain('max-w-lg');                // in the phone column
    expect(html(<AppSkeleton app="dashboard" />)).toContain('bg-slate-900');          // the dark menu on a computer
    const plants = html(<AppSkeleton app="plants" />);                                   // the Overall card and the plants'
    expect(plants).toContain('data-skeleton="plants"');
    expect(plants).toContain('h-28 w-full rounded-3xl md:h-52');
    expect(plants).toContain('max-w-5xl');
    const overall = html(<AppSkeleton app="overall" />);                                 // all plants on top, then a row each
    expect(overall).toContain('data-skeleton="overall"');
    expect(overall).toContain('max-w-3xl');
    expect(overall).toContain('h-16 w-full rounded-xl');
  });

  it('the plant pages\' loading pages draw the same skeleton as the tap did', async () => {
    const { default: PlantCardsLoading } = await import('@/app/dashboard-app/plants/[app]/loading');
    const { default: OverallLoading } = await import('@/app/dashboard-app/overall/[app]/loading');
    expect(html(<PlantCardsLoading />)).toBe(html(<AppSkeleton app="plants" />));
    expect(html(<OverallLoading />)).toBe(html(<AppSkeleton app="overall" />));
  });

  it('the link is an ordinary link to the app, fetched only when tapped', () => {
    const out = html(<AppSwitchLink href="/inbox" className="tile">Alerts</AppSwitchLink>);
    expect(out).toContain('href="/inbox"');
    expect(out).toContain('Alerts');
  });
});

describe('the home screen on its way (app/dashboard-app/home/[factoryId]/loading.tsx)', () => {
  it('its tiles\' shape, the same as a tap to it shows', async () => {
    const { default: AppHomeLoading } = await import('@/app/dashboard-app/home/[factoryId]/loading');
    expect(html(<AppHomeLoading />)).toBe(html(<AppSkeleton app="home" />));
  });
});
