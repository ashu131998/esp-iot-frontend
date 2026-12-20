/**
 * The Stop summary (components/alerts/stop-summary.tsx) and the reason picker (reason-choice.tsx), rendered with
 * sample days (server render): the day filter, the sentence to read first, the four numbers, the stopped time by
 * reason and by machine, each stop with its times and reason, what an admin can do there and what anyone else
 * sees; a day with no stops, alerts switched off, stops still going from earlier days; English and Hindi.
 *
 * The day is 7 Dec 2026 in the factory, as the owner's phone showed it (Cutter 1: 34 m mechanical fault, 4 m and
 * 21 m without a reason), plus a second machine still stopped.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { AlertsApiError } from '@/lib/alerts-app/api';
import { ApiError } from '@/lib/api';
import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';
import { gu } from '@/lib/i18n/messages/gu';
import { STOPS_STEP, dayKeyAt, shiftDay, stopSummaryKey, type StopRow, type StopSummary } from '@/lib/stop-summary';

const auth: { canWriteFactory: boolean } = { canWriteFactory: true };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth, getClientCsrf: () => 'csrf' }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/stops',
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const { StopSummaryScreen, StopSummarySkeleton } = await import('@/components/alerts/stop-summary');
const { ReasonChoice, alreadyGiven } = await import('@/components/alerts/reason-choice');
const { answeredAlready } = await import('@/components/alerts-app/alert-detail');

const TODAY = dayKeyAt(new Date());
const ist = (time: string, day = TODAY) => new Date(`${day}T${time}+05:30`).toISOString();

const stop = (over: Partial<StopRow>): StopRow => ({
  report_id: 'r', factory_id: 'marble', machine_id: 'cutter-1', machine_name: 'Cutter 1', device_id: 'revb-1',
  down_since: ist('16:55:00'), resolved_at: ist('17:16:00'), reason_code: null, reason_label: null,
  reported_by_worker_id: null, reported_by_name: null, reported_via: null, reason_reported_at: null,
  fixed_at: null, fixed_by_name: null, created_at: ist('16:55:00'), minutes: 21, ...over,
});
const S1 = stop({ report_id: 's1' });
const S2 = stop({ report_id: 's2', down_since: ist('18:51:00'), resolved_at: ist('18:55:00'), minutes: 4 });
const S3 = stop({
  report_id: 's3', down_since: ist('19:00:00'), resolved_at: ist('19:34:00'), minutes: 34,
  reason_code: 'mechanical_fault', reason_label: 'Mechanical fault', reported_by_name: 'ashutosh', reported_via: 'app',
});
const S4 = stop({ report_id: 's4', machine_id: 'cutter-2', machine_name: 'Cutter 2', down_since: ist('20:00:00'), resolved_at: null, minutes: 90 });

const summary = (over: Partial<StopSummary> = {}): StopSummary => ({
  factory_id: 'marble', day: TODAY, from: ist('00:00:00'), to: ist('23:59:59'), today: true, as_of: ist('21:30:00'), alerts_on: true,
  stops: 4, stopped_minutes: 149, still_stopped: 1, without_reason: 3,
  longest: { report_id: 's4', machine_id: 'cutter-2', machine_name: 'Cutter 2', minutes: 90 },
  reasons: [{ code: null, label: null, stops: 3, minutes: 115 }, { code: 'mechanical_fault', label: 'Mechanical fault', stops: 1, minutes: 34 }],
  machines: [{ machine_id: 'cutter-2', machine_name: 'Cutter 2', stops: 1, minutes: 90 }, { machine_id: 'cutter-1', machine_name: 'Cutter 1', stops: 3, minutes: 59 }],
  carried_over: [], carried_over_total: 0,
  reports: [S4, S3, S2, S1], total: 4, limit: STOPS_STEP, offset: 0, ...over,
});

function render(node: ReactNode, data: StopSummary | null = null, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (data) client.setQueryData(stopSummaryKey('marble', TODAY, STOPS_STEP), data);
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={locale} messages={messages}>{node}</LocaleProvider>
    </QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}
/** Where the list of the day's stops begins (its title, before its count); the "Stops" number tile comes earlier. */
const LIST = '>Stops<span';
const screen = (data: StopSummary | null = summary(), messages: Record<string, string> | null = null, locale?: 'en' | 'hi' | 'gu') =>
  render(<StopSummaryScreen factoryId="marble" />, data, messages, locale);
const asViewer = (draw: () => string) => {
  auth.canWriteFactory = false;
  try {
    return draw();
  } finally {
    auth.canWriteFactory = true;
  }
};

describe('the day filter', () => {
  it('Today, Yesterday, or a day from the calendar; Today chosen at first; no day after today', () => {
    const html = screen();
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Today<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>Yesterday<\/button>/);
    expect(html).toContain('Pick a day');
    expect(html).toMatch(new RegExp(`<input[^>]*type="date"[^>]*max="${TODAY}"`));
    expect(html).toMatch(new RegExp(`<input[^>]*value="${TODAY}"`));
    expect(html).not.toContain('aria-current="date"');   // no day picked from the calendar yet
  });

  it('it is there before the day\'s stops are: the page in the shape of what follows', () => {
    const html = screen(null);
    expect(html).toContain('>Today<');
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain('No stops');
    expect(render(<StopSummarySkeleton />)).toContain('animate-pulse');
  });
});

describe('a day with stops', () => {
  it('what needs doing first: a machine still stopped, with the day\'s totals under it', () => {
    const html = screen();
    expect(html).toContain('1 machine still stopped');
    expect(html).toContain('4 stops, stopped for 2 h 29 m in all');
  });

  it('nothing still stopped: the stops waiting for a reason; all given: all in order', () => {
    const waiting = screen(summary({ still_stopped: 0, without_reason: 2, reports: [S3, S2, S1], stops: 3, total: 3, stopped_minutes: 59 }));
    expect(waiting).toContain('2 stops need a reason');
    expect(waiting).toContain('3 stops, stopped for 59 m in all');
    expect(screen(summary({ still_stopped: 0, without_reason: 1, stops: 1, total: 1, reports: [S1], stopped_minutes: 21 }))).toContain('1 stop needs a reason');
    const done = screen(summary({ still_stopped: 0, without_reason: 0, stops: 1, total: 1, reports: [S3], stopped_minutes: 34, reasons: [{ code: 'mechanical_fault', label: 'Mechanical fault', stops: 1, minutes: 34 }] }));
    expect(done).toContain('Every stop has its reason');
    expect(done).toContain('1 stop, stopped for 34 m in all');
  });

  it('the day in four numbers', () => {
    const html = screen();
    const tile = (label: string) => html.slice(html.indexOf(`</span>${label}</p>`) === -1 ? html.indexOf(`>${label}</p>`) : html.indexOf(`</span>${label}</p>`)).slice(0, 400);
    expect(tile('Stops')).toContain('>4</p>');
    expect(tile('Stopped for')).toContain('>2 h 29 m</p>');
    expect(tile('Longest stop')).toContain('>1 h 30 m</p>');
    expect(tile('Longest stop')).toContain('Cutter 2');
    expect(tile('No reason yet')).toContain('>3</p>');
  });

  it('why it stopped: the stopped time by reason, each with its share; no reason given stands out', () => {
    const html = screen();
    const why = html.slice(html.indexOf('Why it stopped'), html.indexOf('By machine'));
    expect(why).toContain('of the stopped time');
    expect(why.indexOf('No reason given')).toBeLessThan(why.indexOf('Mechanical fault'));   // most stopped time first
    expect(why).toContain('3 stops');
    expect(why).toContain('1 h 55 m');
    expect(why).toContain('77%');
    expect(why).toContain('1 stop');
    expect(why).toContain('34 m');
    expect(why).toContain('23%');
    expect(why).toContain('bg-red-500');   // "No reason given" has the red dot
  });

  it('by machine, when more than one stopped', () => {
    const html = screen();
    const by = html.slice(html.indexOf('By machine'), html.indexOf(LIST));
    expect(by.indexOf('Cutter 2')).toBeLessThan(by.indexOf('Cutter 1'));
    expect(by).toContain('60%');
    expect(by).toContain('40%');
    const one = screen(summary({ machines: [{ machine_id: 'cutter-1', machine_name: 'Cutter 1', stops: 4, minutes: 149 }] }));
    expect(one).not.toContain('By machine');
    expect(html).not.toContain('Show all');   // two machines: both listed
  });

  it('a shed with many machines: the five with the most stopped time, the rest a tap away', () => {
    const machines = Array.from({ length: 20 }, (_, i) => ({ machine_id: `loom-${i + 1}`, machine_name: `Loom #${i + 1}`, stops: 4, minutes: 120 - i }));
    const html = screen(summary({ machines, stopped_minutes: machines.reduce((n, m) => n + m.minutes, 0) }));
    const by = html.slice(html.indexOf('By machine'), html.indexOf(LIST));
    for (const shown of ['Loom #1<', 'Loom #5<']) expect(by, shown).toContain(shown);
    expect(by).not.toContain('Loom #6<');
    expect(by).toContain('>Show all 20 machines</button>');
    // exactly five: nothing to show more of
    const five = screen(summary({ machines: machines.slice(0, 5) }));
    expect(five.slice(five.indexOf('By machine'), five.indexOf(LIST))).not.toContain('Show all');
  });

  it('each stop: the machine, how long, from when to when in factory time, running again or not, its reason and who gave it', () => {
    const html = screen();
    expect(html.indexOf(LIST)).toBeGreaterThan(html.indexOf('By machine'));
    const list = html.slice(html.indexOf(LIST));
    expect(list.startsWith(`${LIST} class="font-normal text-muted"> · 4</span>`)).toBe(true);   // how many
    expect(list.indexOf('Cutter 2')).toBeLessThan(list.indexOf('Cutter 1'));   // newest first, as the server sends them
    expect(list).toContain('Since 08:00 pm');
    expect(list).toContain('Still down');
    expect(list).toContain('07:00 pm to 07:34 pm');
    expect(list).toContain('Back up');
    expect(list).toContain('Mechanical fault');
    expect(list).toContain('· ashutosh');
    expect(list).toContain('06:51 pm to 06:55 pm');
    expect(list).toContain('>4 m</span>');
    expect(list).toContain('04:55 pm to 05:16 pm');
    expect(list).toContain('>21 m</span>');
  });

  it('a stop past midnight names the day it ended on', () => {
    const late = stop({ report_id: 's9', down_since: ist('23:50:00'), resolved_at: ist('00:20:00', shiftDay(TODAY, 1)), minutes: 30 });
    const html = screen(summary({ reports: [late], stops: 1, total: 1 }));
    expect(html).toMatch(/11:50 pm to \d{1,2} \w{3}, 12:20 am/);
  });

  it('an admin gives the reason from the stop (it has none), or marks one with a reason fixed', () => {
    const html = screen();
    expect(html.match(/>Give reason<\/button>/g)).toHaveLength(3);   // S4, S2, S1
    expect(html.match(/>Mark fixed<\/button>/g)).toHaveLength(1);    // S3
    const fixed = screen(summary({ reports: [{ ...S3, fixed_at: ist('19:40:00'), fixed_by_name: 'Ravi' }], stops: 1, total: 1 }));
    expect(fixed).toContain('Fixed by Ravi');
    expect(fixed).not.toContain('Mark fixed');
    expect(fixed).not.toContain('Give reason');
  });

  it('anyone who cannot change the factory\'s settings sees the stops, with nothing to press', () => {
    const html = asViewer(() => screen());
    expect(html).toContain('No reason given');
    expect(html).not.toContain('Give reason');
    expect(html).not.toContain('Mark fixed');
  });

  it('more stops than are listed: how many are shown, and the way to more', () => {
    const html = screen(summary({ stops: 120, total: 120 }));
    expect(html).toContain('Showing 4 of 120');
    expect(html).toContain('Show more');
    expect(screen()).not.toContain('Show more');
  });
});

describe('a day without stops', () => {
  const quiet = (over: Partial<StopSummary> = {}) => summary({
    stops: 0, stopped_minutes: 0, still_stopped: 0, without_reason: 0, longest: null, reasons: [], machines: [], reports: [], total: 0, ...over,
  });

  it('today: no stops, and nothing else to read', () => {
    const html = screen(quiet());
    expect(html).toContain('No stops today');
    expect(html).toContain('A stop shows here as soon as a machine stops.');
    for (const gone of ['Why it stopped', 'By machine', 'Longest stop', 'No reason yet', LIST]) expect(html, gone).not.toContain(gone);
  });

  it('an earlier day: said of that day', () => {
    const html = screen(quiet({ today: false }));
    expect(html).toContain('No stops on this day');
    expect(html).toContain('No machine stop was recorded.');
  });

  it('a day whose stops were not being recorded (alerts off, before 21 Dec 2026): never "no stops"', () => {
    const html = screen(quiet({ today: false, alerts_on: false, recorded: false }));
    expect(html).toContain('No stops recorded on this day');
    expect(html).toContain('Back then, stops were recorded only while alerts were on.');
    expect(html).not.toContain('No stops on this day');
  });

  it('alerts off now, but the day\'s stops were recorded (they are, on or off): no stops is no stops', () => {
    const html = screen(quiet({ alerts_on: false, recorded: true }));
    expect(html).toContain('No stops today');
    expect(html).not.toContain('No stops recorded on this day');
  });

  it('a machine still stopped from an earlier day is never missed: listed with today, with its day', () => {
    const since = stop({ report_id: 'old', machine_id: 'cutter-3', machine_name: 'Cutter 3', down_since: ist('23:10:00', shiftDay(TODAY, -1)), resolved_at: null, minutes: 600 });
    const html = screen(quiet({ carried_over: [since], carried_over_total: 1 }));
    expect(html).toContain('1 machine still stopped');
    expect(html).toContain('No new stops today.');
    expect(html).toContain('Still stopped from earlier days');
    expect(html).toMatch(/Since \d{1,2} \w{3}, 11:10 pm/);
    expect(html).toContain('>10 h</span>');
    expect(html).toContain('Give reason');
  });
});

describe('in Hindi and Gujarati', () => {
  it('the page, the reasons and the lengths', () => {
    const html = screen(summary(), hi);
    for (const key of ['Today', 'Yesterday', 'Pick a day', 'Why it stopped', 'By machine', 'Stops', 'Stopped for', 'Longest stop', 'No reason yet', 'Give reason', 'Mark fixed', 'Still down', 'Back up', 'No reason given', 'Mechanical fault'] as const) {
      expect(html, key).toContain(hi[key]);
    }
    expect(html).toContain('1 मशीन अब भी रुकी है');
    expect(html).toContain('2 घं 29 मि');
    expect(html).not.toContain('Why it stopped');
    const gujarati = screen(summary(), gu, 'gu');
    expect(gujarati).toContain(gu['Stopped for']);
    expect(gujarati).toContain(gu['Give reason']);
  });
});

describe('the reason picker', () => {
  const OPTIONS = [{ id: 'yarn_breakage', label: 'Yarn breakage' }, { id: 'mechanical_fault', label: 'Mechanical fault' }, { id: 'custom', label: 'Blade change' }];
  const pick = (pending = false, messages: Record<string, string> | null = null) => render(<ReasonChoice options={OPTIONS} pending={pending} onSubmit={() => {}} />, null, messages);

  it('the reasons, none picked for the person; Submit waits for a pick; it says the reason is final', () => {
    const html = pick();
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html.match(/aria-checked="false"/g)).toHaveLength(3);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Submit<\/button>/);
    expect(html).toContain('Check before you submit: the reason cannot be changed later.');
  });

  it('while it is sent nothing can be changed or sent again', () => {
    const html = pick(true);
    expect(html.match(/role="radio"[^>]*disabled=""|disabled=""[^>]*role="radio"/g)).toHaveLength(3);
    expect(html).toContain('>Sending…</button>');
  });

  it('the factory\'s reasons in the person\'s language; one of its own as written', () => {
    const html = pick(false, hi);
    expect(html).toContain(hi['Yarn breakage']);
    expect(html).toContain(hi['Mechanical fault']);
    expect(html).toContain('Blade change');
    expect(html).toContain(`>${hi.Submit}</button>`);
  });
});

describe('a reason given first somewhere else', () => {
  it('the dashboard\'s refusal names the reason that stays', () => {
    expect(alreadyGiven(new ApiError('given', 409, { error: 'given', report: { reason_label: 'Yarn breakage' } }))).toBe('Yarn breakage');
    expect(alreadyGiven(new ApiError('given', 409, { error: 'given' }))).toBe('');
    expect(alreadyGiven(new ApiError('nope', 404, null))).toBeNull();
    expect(alreadyGiven(new Error('network'))).toBeNull();
    expect(alreadyGiven(null)).toBeNull();
  });

  it('an alert\'s refusal carries the answer it already has', () => {
    expect(answeredAlready(new AlertsApiError('Already answered', 409, { error: 'Already answered', resolution: 'Mechanical fault' }))).toBe('Mechanical fault');
    expect(answeredAlready(new AlertsApiError('Already answered', 409, { error: 'Already answered', resolution: null }))).toBeNull();
    expect(answeredAlready(new AlertsApiError('Already answered', 409, null))).toBeNull();
    expect(answeredAlready(new AlertsApiError('nope', 422, { resolution: 'X' }))).toBeNull();
    expect(answeredAlready(new Error('network'))).toBeNull();
  });
});
