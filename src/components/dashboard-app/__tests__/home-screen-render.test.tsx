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

  it('no alerts of their own: no unread count, no inbox line, no asking to ring', () => {
    const html = staff();
    expect(html).not.toContain('unread');
    expect(html).not.toContain('No new alerts');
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

  it('its line says who is in now', () => {
    const html = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={[...tiles]} />, null, today({ total: 50, in: 42 }));
    expect(html).toContain('42 of 50 workers in');
  });

  it('a factory with nobody to count says why: no terminal yet, or no worker registered yet', () => {
    const none = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={[...tiles]} />, null, today({ total: 0, in: 0 }, []));
    expect(none).toContain('No terminal yet');
    const nobody = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={[...tiles]} />, null, today({ total: 0, in: 0 }));
    expect(nobody).toContain('No worker registered yet');
  });

  it('our staff open the factory\'s own Team app; in Hindi the tile is टीम', () => {
    const staff = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={['dashboard', 'attendance']} staff />);
    expect(hrefs(staff)).toEqual(['/', '/devices', '/factories/shree-mills', '/factories/shree-mills/attendance']);
    const hindi = render(<AppHomeScreen factoryId="shree-mills" factoryName="Shree Mills" logoSrc={null} tiles={[...tiles]} />, hi, today({ total: 50, in: 42 }));
    expect(hindi).toContain('>टीम</span>');
    expect(hindi).toContain(hi['{in} of {total} workers in'].replace('{total}', '50').replace('{in}', '42'));
  });
});
