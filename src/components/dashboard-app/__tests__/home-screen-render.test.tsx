/**
 * The FloorBeat app's home screen of apps, rendered (server render): for a factory's people, and for our staff on the
 * factory they picked (2026-11-27: "in desktop too i need list of apps in the next step"), whose tiles open the
 * factory's own pages and who have no alerts of their own.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ user: null, loading: false, logout: vi.fn(async () => {}), refresh: vi.fn(async () => {}) }), getClientCsrf: () => 'csrf' }));

const { AppHomeScreen } = await import('@/components/dashboard-app/home-screen');

function render(node: ReactNode, messages: Record<string, string> | null = null, seed: (client: QueryClient) => void = () => {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seed(client);
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={messages ? 'hi' : 'en'} messages={messages}>{node}</LocaleProvider>
    </QueryClientProvider>,
  ).replace(/<!-- -->/g, '');
}

const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);

describe('the home screen of a worker (the owner, 2026-12-24: "workers -> having access to alert app, teams app")', () => {
  const tilesHere = (tiles: Parameters<typeof AppHomeScreen>[0]['tiles'], messages: Record<string, string> | null = null) => render(
    <AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={tiles} />, messages,
  );

  it('their two apps: their alerts and the Team app, at the app\'s own addresses', () => {
    const html = tilesHere(['alerts', 'attendance']);
    expect(hrefs(html)).toEqual(['/devices', '/inbox', '/attendance']);
    expect(html).not.toContain('data-no-apps');
  });

  it('a factory that has neither on for them: one line says so, never a blank page', () => {
    const html = tilesHere([]);
    expect(hrefs(html)).toEqual(['/devices']);
    expect(html).toContain('data-no-apps');
    expect(html).toContain('No app is switched on for you here yet. Ask your factory&#x27;s admin.');
    expect(tilesHere([], hi)).toContain('यहाँ अभी आपके लिए कोई ऐप चालू नहीं है।');
  });
});

describe('the home screen for our staff, on the factory they picked', () => {
  const staff = () => render(
    <AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={['alerts', 'dashboard', 'stock']} staff />,
  );

  it('its apps open the factory\'s own: its Alerts app, its dashboard, its Stock app; and the way back to the factories', () => {
    const html = staff();
    // the devices page beside Sign out (2026-12-18), then the apps
    expect(hrefs(html)).toEqual(['/', '/devices', '/factories/shree-mills/inbox', '/factories/shree-mills', '/factories/shree-mills/ims/stock']);
    expect(html).toContain('All factories');
    expect(html).toContain('Shree Mills');
    for (const name of ['Alerts', 'Dashboard', 'Stock']) expect(html).toContain(`>${name}</span>`);
  });

  it('no alerts of their own: no unread count, no asking to ring', () => {
    const html = staff();
    expect(html).not.toContain('unread');
    expect(html).not.toContain('Turn on notifications');
  });

  it('in Hindi', () => {
    const html = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={['alerts', 'dashboard']} staff />, hi);
    expect(html).toContain(hi['All factories']);
    expect(html).toContain(hi.Dashboard);
  });
});

describe('the home screen for the factory\'s people (as before)', () => {
  it('its apps at the app\'s own addresses; no way to other factories', () => {
    const html = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={['dashboard', 'stock']} />);
    expect(hrefs(html)).toEqual(['/devices', '/overview', '/ims/stock']);
    expect(html).not.toContain('All factories');
    expect(html).toContain('FloorBeat');
  });
});

describe('the fourth app: Team (attendance from the fingerprint terminal, 2026-12-18)', () => {
  const tiles = ['alerts', 'dashboard', 'stock', 'attendance'] as const;
  const today = (counts: { total: number; in: number }, terminals: unknown[] = [{}]) => (client: QueryClient) => {
    client.setQueryData(['attendance', 'shree-mills', 'today'], { counts: { left: 0, not_come: 0, exit_missing: 0, ...counts }, terminals });
  };

  it('a tile of its own, named Team, opening at /attendance; four tiles sit two by two, then in one row', () => {
    const html = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={[...tiles]} />);
    expect(hrefs(html)).toEqual(['/devices', '/inbox', '/overview', '/ims/stock', '/attendance']);
    for (const name of ['Alerts', 'Dashboard', 'Stock', 'Team']) expect(html).toContain(`>${name}</span>`);
    expect(html.match(/>Stock<\/span>/g)).toHaveLength(1);   // the new tile is not called by another's name
    expect(html).toContain('md:grid-cols-2 xl:grid-cols-4');
  });

  it('a card is its icon and its name, nothing under it (the owner, 2026-12-20: "no need of sub text")', () => {
    const html = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={[...tiles]} />, null, today({ total: 50, in: 42 }));
    expect(html).not.toContain('workers in');
    expect(html).not.toContain('No terminal yet');
    expect(html).not.toContain('machines running');
    expect(html).not.toContain('In stock');
    expect(html).not.toContain('new alert');
    expect(html.match(/data-tile="/g)).toHaveLength(4);
  });

  it('a client with several plants: every tile opens its page of plant cards (2026-12-20)', () => {
    const html = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Group" logoSrc={null} tiles={[...tiles]} plantCards />);
    expect(hrefs(html)).toEqual(['/devices', '/plants/alerts', '/plants/dashboard', '/plants/stock', '/plants/attendance']);
    expect(html).toContain('Shree Group');
  });

  it('our staff open the factory\'s own Team app; in Hindi the tile is टीम', () => {
    const staff = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={['dashboard', 'attendance']} staff />);
    expect(hrefs(staff)).toEqual(['/', '/devices', '/factories/shree-mills', '/factories/shree-mills/attendance']);
    const hindi = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={[...tiles]} />, hi, today({ total: 50, in: 42 }));
    expect(hindi).toContain('>टीम</span>');
  });
});
