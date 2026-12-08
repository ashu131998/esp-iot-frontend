/**
 * The Status Timeline card (server render): the "% running" beside the 24 h bar is that bar's own
 * share (timeline_availability_percent), never the date range's figure — on the page that is the
 * current shift's, and showed 2 % beside a bar that ran 29 % (Inani Marbles, 2026-12-08).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { FactoryRefsProvider } from '@/lib/factory-refs-context';
import { LocaleProvider } from '@/lib/i18n/context';
import type { UptimeMachine, UptimeResponse } from '@/lib/types';
import { expandUptimeMachines } from '@/lib/uptime-streams';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/factories/marble-01/status-timeline',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

const { StatusTimelineBody } = await import('@/components/uptime/status-timeline-body');

const F = 'marble-01';
const FROM = '2026-12-07T13:09:00.000Z';
const TO = '2026-12-08T13:09:00.000Z';
const refs = { machines: [], lines: [], minDate: null, maxDate: null, shifts: [], display: {} } as never;

const segment = (from: string, to: string, status: 'up' | 'down') => ({
  from, to, status, duration_seconds: (Date.parse(to) - Date.parse(from)) / 1000,
});
const DAY = [segment(FROM, '2026-12-08T02:43:00.000Z', 'up'), segment('2026-12-08T02:43:00.000Z', TO, 'down')];

function cutter(extra: Partial<UptimeMachine> = {}): UptimeMachine {
  return {
    machine_id: 'm-cut', machine_name: 'Cutter 1', line_id: 'line-1', device_id: 'revb-1',
    up_hours: 0.2, down_hours: 10.4, offline_hours: 0,
    availability_percent: 2, timeline_availability_percent: 29.1,
    live_status: 'down', live_since: '2026-12-08T02:43:47.000Z',
    timeline: DAY, detail_timeline: [segment('2026-12-08T11:09:00.000Z', TO, 'down')], power_cuts: [],
    ...extra,
  };
}

function render(machines: UptimeMachine[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const data: UptimeResponse = {
    factory_id: F, from: '2026-12-08T02:30:00.000Z', to: TO, timeline_from: FROM, timeline_to: TO,
    detail_from: '2026-12-08T11:09:00.000Z', detail_to: TO, total_up_hours: 0.2, total_down_hours: 10.4, machines,
  } as UptimeResponse;
  client.setQueryData(['uptime', F, 'live', 'live', '', ''], data);
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale="en" messages={null}>
        <FactoryRefsProvider value={refs}>
          <StatusTimelineBody factoryId={F} />
        </FactoryRefsProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}

describe('Status Timeline: the figure beside the 24 h bar', () => {
  it("is the bar's own running share, not the current shift's", () => {
    const html = render([cutter()]);
    expect(html).toContain('Cutter 1');
    expect(html).toContain('29% running');
    expect(html).not.toContain('2% running');
  });

  it('each channel of a machine shows its own bar\'s share', () => {
    const stream = (label: string, pct: number) => ({
      binding_id: `b-${label}`, label, up_hours: 1, down_hours: 1, availability_percent: 5,
      timeline_availability_percent: pct, timeline: DAY,
    });
    const html = render([cutter({ streams: [stream('Saw', 61.2), stream('Pump', 12.4)] })]);
    expect(html).toContain('61% running');
    expect(html).toContain('12% running');
    expect(html).not.toContain('5% running');
  });

  it('a server without the 24 h figure shows none, rather than the shift\'s', () => {
    const html = render([cutter({ timeline_availability_percent: undefined })]);
    expect(html).toContain('Cutter 1');
    expect(html).not.toContain('% running');
  });
});

describe('expandUptimeMachines carries the 24 h share', () => {
  it('for a machine, and for each of its channels', () => {
    expect(expandUptimeMachines([cutter()])[0].timeline_availability_percent).toBe(29.1);
    const rows = expandUptimeMachines([cutter({
      streams: [{ binding_id: 'b1', label: 'Saw', up_hours: 1, down_hours: 0, availability_percent: 100, timeline_availability_percent: 80, timeline: DAY }],
    })]);
    expect(rows.map((r) => [r.display_name, r.timeline_availability_percent, r.availability_percent])).toEqual([['Cutter 1 · Saw', 80, 100]]);
  });
});
