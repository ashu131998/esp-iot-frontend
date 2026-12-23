/**
 * A client with several plants (the owner, 2026-12-20): the page of plant cards that comes after each app's tile, and
 * each app's Overall page ("only plant wise and overall data in that, no linewise machinewise in overall"), rendered
 * (server render).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { attendanceKeys } from '@/lib/attendance';
import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';

vi.mock('next/navigation', () => ({
  usePathname: () => '/plants/dashboard',
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ user: null, loading: false, logout: vi.fn(async () => {}), refresh: vi.fn(async () => {}) }), getClientCsrf: () => 'csrf' }));

const { OverallScreen, PlantsScreen } = await import('@/components/dashboard-app/plants-screen');

const SHIFTS = [{ shift_id: 'A', name: 'Day Shift', start_hour: 6, end_hour: 18, duration_hours: 12, label: '06:00 – 18:00' }];
const KISHANGARH = { factory_id: 'inani-kishangarh', name: 'Kishangarh', shifts: SHIFTS };
const MAKRANA = { factory_id: 'inani-makrana', name: 'Makrana', shifts: SHIFTS };
const PLANTS = [KISHANGARH, MAKRANA];

function render(node: ReactNode, seed: (client: QueryClient) => void = () => {}, messages: Record<string, string> | null = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  seed(client);
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={messages ? 'hi' : 'en'} messages={messages}>{node}</LocaleProvider>
    </QueryClientProvider>,
  ).replace(/<!-- -->/g, '');
}
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
const cards = (html: string) => [...html.matchAll(/data-plant="([^"]+)"/g)].map((m) => m[1]);

describe('the page of plant cards after an app\'s tile', () => {
  const page = (app: 'alerts' | 'dashboard' | 'stock' | 'attendance', messages: Record<string, string> | null = null) =>
    render(<PlantsScreen app={app} companyName="Inani Marbles" logoSrc={null} plants={PLANTS} sessionPlant="inani-kishangarh" />, () => {}, messages);

  it('an Overall card first, then a card per plant; the app\'s name on top and the way back to the apps', () => {
    const html = page('attendance');
    expect(cards(html)).toEqual(['overall', 'inani-kishangarh', 'inani-makrana']);
    expect(html).toContain('>Team</h1>');
    expect(html).toContain('Inani Marbles');
    expect(hrefs(html)).toEqual(['/', '/overall/attendance']);   // All apps, and the Overall card; a plant's card is a button
    expect(html).toContain('>Overall</span>');
    expect(html).toContain('>Kishangarh</span>');
    expect(html).toContain('>Makrana</span>');
  });

  it.each([['alerts', 'Alerts'], ['dashboard', 'Dashboard'], ['stock', 'Stock'], ['attendance', 'Team']] as const)('the %s app has its own page, named %s, with its own Overall', (app, name) => {
    const html = page(app);
    expect(html).toContain(`>${name}</h1>`);
    expect(hrefs(html)).toContain(`/overall/${app}`);
  });

  it('a long plant name stays inside its card: up to two lines, never one line running out of it (2026-12-20)', () => {
    const name = 'Demo Textile Mill – Ichalkaranji Weaving Unit';
    const html = render(<PlantsScreen app="dashboard" companyName="Demo Textiles" logoSrc={null} plants={[{ factory_id: 'p1', name }, { factory_id: 'p2', name: 'B' }]} sessionPlant="p1" />);
    const label = new RegExp(`<span class="([^"]*)">${name}</span>`).exec(html)?.[1] ?? '';
    expect(label).toContain('line-clamp-2');
    expect(label).toContain('md:w-full');
    expect(label).not.toContain('truncate');
    expect(label).not.toContain('whitespace-nowrap');
  });

  it('a card is its icon and its name, nothing under it', () => {
    const html = page('dashboard');
    for (const words of ['machines running', 'workers', 'In stock', 'new alert']) expect(html).not.toContain(words);
  });

  it('in Hindi', () => {
    const html = page('attendance', hi);
    expect(html).toContain(`>${hi.Overall}</span>`);
    expect(html).toContain(`>${hi.Team}</h1>`);
    expect(html).toContain(hi['All apps']);
  });
});

describe('an app\'s Overall page: plant-wise figures and all plants together, nothing finer', () => {
  const overall = (app: 'alerts' | 'dashboard' | 'stock' | 'attendance', seed: (c: QueryClient) => void = () => {}, messages: Record<string, string> | null = null) =>
    render(<OverallScreen app={app} companyName="Inani Marbles" logoSrc={null} plants={PLANTS} sessionPlant="inani-kishangarh" />, seed, messages);
  const machine = (name: string, status: string, availability_percent: number | null) => ({ machine_id: name, machine_name: name, line_id: 'l1', uptime_minutes: 0, downtime_minutes: 0, availability_percent, status });

  it('the Dashboard\'s: machines running, stopped and silent, and this shift\'s availability; each plant, then all', () => {
    const html = overall('dashboard', (c) => {
      c.setQueryData(['overall-dashboard', 'inani-kishangarh'], [machine('Cutter 1', 'up', 90), machine('Cutter 2', 'up', 90), machine('Polisher 1', 'up', 90)]);
      c.setQueryData(['overall-dashboard', 'inani-makrana'], [machine('Gang Saw 1', 'down', 30)]);
    });
    expect(html).toContain('>Dashboard · Overall</h1>');
    expect(html).toContain('3 of 4 machines running');           // every plant together
    expect(html).toContain('75.0%');                              // every machine's mean, never the mean of the plants' means (60)
    expect(html).toContain('3 of 3 machines running');           // Kishangarh
    expect(html).toContain('0 of 1 machines running · 1 stopped');   // Makrana
    expect(html).toContain('30.0%');
    expect(cards(html)).toEqual(['inani-kishangarh', 'inani-makrana']);
    // no machine-wise or line-wise data
    for (const name of ['Cutter 1', 'Polisher 1', 'Gang Saw 1']) expect(html).not.toContain(name);
    // back to the app's plant cards
    expect(hrefs(html)).toEqual(['/plants/dashboard']);
  });

  it('a total waits for every plant: one that leaves a plant out is never shown', () => {
    const html = overall('dashboard', (c) => c.setQueryData(['overall-dashboard', 'inani-kishangarh'], [machine('Cutter 1', 'up', 90)]));
    expect(html).toContain('1 of 1 machines running');   // the plant that answered
    expect(html).not.toContain('Availability this shift');
    expect(html).toContain('Loading…');
  });

  it('the Team\'s: who is in at each plant, and in all; no worker is named', () => {
    const today = (inside: number, total: number, extra: Record<string, number> = {}) => ({
      factory_id: 'x', day: '2026-12-20', as_of: '2026-12-20T05:00:00.000Z', unregistered: 0, max_h: 16, terminals: [{}],
      counts: { total, in: inside, left: 0, not_come: total - inside, exit_missing: 0, ...extra },
      workers: [{ worker_id: 'w1', name: 'Suresh Iyer', employee_code: null, role: null, status: 'in', in_at: null, out_at: null, minutes: null, marks: [], fingers: 1 }],
    });
    const html = overall('attendance', (c) => {
      c.setQueryData(attendanceKeys.today('inani-kishangarh'), today(12, 15));
      c.setQueryData(attendanceKeys.today('inani-makrana'), today(8, 10));
    });
    expect(html).toContain('>Team · Overall</h1>');
    expect(html).toContain('20 of 25 workers are in');
    expect(html).toContain('12 of 15 workers are in · 3 have not come');
    expect(html).toContain('8 of 10 workers are in · 2 have not come');
    expect(html).not.toContain('Suresh Iyer');
    // "Not come" is red, as in the Team app (the owner, 2026-12-24)
    expect(html).toMatch(/<span class="h-2\.5 w-2\.5 rounded-full bg-red-500"><\/span>Not come<\/p>/);
  });

  it('the Alerts\': new alerts and the last day\'s, by plant and in all', () => {
    const html = overall('alerts', (c) => c.setQueryData(['overall-alerts'], { plants: [
      { factory_id: 'inani-kishangarh', name: 'Kishangarh', unread: 3, last_24h: 7 },
      { factory_id: 'inani-makrana', name: 'Makrana', unread: 2, last_24h: 4 },
      { factory_id: 'a-plant-without-the-app', name: 'Old', unread: 9, last_24h: 9 },   // not one of the cards: left out
    ] }));
    expect(html).toContain('5 new alerts');
    expect(html).toContain('7 alerts in the last 24 hours');
    expect(html).toContain('4 alerts in the last 24 hours');
    expect(html).not.toContain('14 new alerts');
  });

  it('the Stock\'s: each plant\'s stock by unit, the same units added up, units never added to each other', () => {
    const html = overall('stock', (c) => {
      c.setQueryData(['overall-stock', 'inani-kishangarh'], [{ unit: 'm', qty: 1200 }, { unit: 'pcs', qty: 30 }]);
      c.setQueryData(['overall-stock', 'inani-makrana'], [{ unit: 'm', qty: 40 }]);
    });
    expect(html).toContain('In stock: 1,240 m · 30 pcs');
    expect(html).toContain('1,200 m · 30 pcs');
    expect(html).toContain('>40 m<');
  });

  it('in Hindi', () => {
    const html = overall('dashboard', () => {}, hi);
    expect(html).toContain(hi.Overall);
    expect(html).toContain(hi.Plants);
  });
});
