/**
 * The staff console's presence-punches card (components/internal/presence-card.tsx), rendered with fixed answers
 * (server render). The owner, 2026-12-24: "keep it configurable from superadmin dashboard": our super admin alone
 * changes it, other staff read it, and it cannot be switched on while a terminal would take the touch as an exit.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api';
import { attendanceKeys, type PresenceChecks } from '@/lib/attendance';

const auth = { isSuperAdmin: true };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth, getClientCsrf: () => 'csrf' }));

const { PresenceCard } = await import('@/components/internal/presence-card');

const F = 'inani-marbles';
const checks = (over: Partial<PresenceChecks> = {}): PresenceChecks => ({
  factory_id: F, minutes: 15, alert: false, minutes_choices: [5, 10, 15, 20, 30, 45], default_minutes: 15, available: true, live: false,
  terminals: [{ board_id: 'revb-371f98', fw: '2.11.0-base', knows: true, in_step: false }],
  whatsapp: { available: true, template: 'floorbeat_punch_alert' }, refusal: null, last: null, ...over,
});
type Seed = (client: QueryClient) => void;
function render(node: ReactNode, seed: Seed) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, retryOnMount: false } } });
  seed(client);
  return renderToString(<QueryClientProvider client={client}>{node}</QueryClientProvider>).replaceAll('<!-- -->', '');
}
const card = (data: PresenceChecks) => render(<PresenceCard factoryId={F} />, (c) => c.setQueryData(attendanceKeys.checks(F), data));
const failed = (error: unknown): Seed => (client) => {
  const query = client.getQueryCache().build(client, { queryKey: attendanceKeys.checks(F) });
  query.setState({ ...query.state, status: 'error', error: error as Error, fetchStatus: 'idle' });
};
const textOf = (html: string) => html.replace(/<[^>]+>/g, '');
/** The minutes buttons: [minutes, words, chosen, off]. */
const minutesOf = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-presence-minutes="(\d+)"( disabled="")?[^>]*>([^<]*)<\/button>/g)]
  .map((m) => [Number(m[2]), m[4], m[1] === 'true', Boolean(m[3])]);
/** The reminder's buttons: [minutes, words, chosen, off]. */
const remindOf = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-presence-remind-choice="(\d+)"( disabled="")?[^>]*>([^<]*)<\/button>/g)]
  .map((m) => [Number(m[2]), m[4], m[1] === 'true', Boolean(m[3])]);
const windowOf = (html: string) => textOf(/<p class="[^"]*" data-presence-window="true">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '');
const asOtherStaff = (draw: () => string) => {
  auth.isSuperAdmin = false;
  try {
    return draw();
  } finally {
    auth.isSuperAdmin = true;
  }
};

describe('the presence punches card', () => {
  it('on by default: a quarter of an hour chosen (and marked the default); nothing is saved until something changes', () => {
    const html = card(checks());
    expect(minutesOf(html)).toEqual([
      [0, 'Off', false, false], [5, '5 min', false, false], [10, '10 min', false, false], [15, '15 min (default)', true, false],
      [20, '20 min', false, false], [30, '30 min', false, false], [45, '45 min', false, false],
    ]);
    expect(html).toContain('data-presence-state="waiting"');                 // on, not taken by the terminal yet
    expect(textOf(html)).toContain('On, not at the terminal yet');
    // no reminder until one is chosen: Off, 15, 20 or 30 minutes before; with none, a punch opens two minutes early
    expect(remindOf(html)).toEqual([[0, 'Off', true, false], [15, '15 min before', false, false], [20, '20 min before', false, false], [30, '30 min before', false, false]]);
    expect(windowOf(html)).toBe('No message. For one due at 2:00 pm, a touch from 1:58 pm to 2:15 pm counts.');
    expect(textOf(html)).not.toContain('floorbeat_punch_alert');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Save<\/button>/);     // nothing changed yet
    expect(textOf(html)).toContain('On for every factory unless switched off here');
    expect(textOf(html)).toContain('hours never change');
    expect(textOf(html)).toContain('revb-371f982.11.0-base · waiting for the setting');
  });

  it('a terminal on firmware that would take the touch as an exit: said in words; the minutes can still be set', () => {
    const html = card(checks({
      available: false,
      refusal: 'The terminal revb-371f98 needs firmware 2.11.0 or later first: on older firmware a presence punch would clock the worker out',
      terminals: [{ board_id: 'revb-371f98', fw: '2.10.3-base', knows: false, in_step: false }],
    }));
    expect(textOf(html)).toContain('needs firmware 2.11.0 or later first');
    expect(minutesOf(html).every((m) => m[3] === false)).toBe(true);        // nothing held back: saving is never refused
    expect(textOf(html)).toContain('2.10.3-base: needs 2.11.0 or later');
  });

  it('a reminder 20 minutes ahead, at work: the punch opens with it (the owner: "window starts at the time of 15/20/30"), the last message and why one was not sent', () => {
    const html = card(checks({
      remind_min: 20, remind_choices: [0, 15, 20, 30], remind_ready: true, early_s: 1200, alert: true, live: true,
      terminals: [{ board_id: 'revb-371f98', fw: '2.11.1-base', knows: true, opens_early: true, in_step: true }],
      last: { due_at: '2026-12-18T08:30:00.000Z', sent: 12, failed: 1, error: 'not a WhatsApp number' },
    }));
    expect(remindOf(html).find((r) => r[2])).toEqual([20, '20 min before', true, false]);
    expect(windowOf(html)).toBe('The punch opens when the reminder goes. For one due at 2:00 pm: the message at 1:40 pm, and a touch from 1:40 pm to 2:15 pm counts.');
    expect(html).not.toContain('data-presence-remind-waiting');
    expect(html).toContain('data-presence-state="live"');
    expect(textOf(html)).toContain('At work');
    expect(textOf(html)).toContain('revb-371f982.11.1-base · has the setting');
    expect(textOf(html)).toContain('floorbeat_punch_alert');
    expect(textOf(html)).toContain('Each message is paid for');
    expect(textOf(html)).toMatch(/Last message, for .*: 12 sent, 1 not sent\./);
    expect(textOf(html)).toContain('not a WhatsApp number');
    expect(textOf(card(checks({ last: { due_at: '2026-12-18T08:30:00.000Z', sent: 3, failed: 0, error: null } })))).not.toContain('not a WhatsApp number');
  });

  it('a reminder chosen while a terminal runs 2.11.0: kept, and it says the reminder waits for 2.11.1', () => {
    const html = card(checks({
      remind_min: 30, remind_ready: false, early_s: 120, alert: true, live: true,
      terminals: [{ board_id: 'revb-371f98', fw: '2.11.0-base', knows: true, opens_early: false, in_step: true }],
    }));
    expect(remindOf(html).find((r) => r[2])).toEqual([30, '30 min before', true, false]);
    expect(textOf(html)).toContain('Waits for every terminal to run firmware 2.11.1: until then a punch opens two minutes early and no reminder goes.');
    expect(textOf(html)).toContain('revb-371f982.11.0-base: needs 2.11.1 for the reminder · has the setting');
    expect(windowOf(html)).toContain('the message at 1:30 pm, and a touch from 1:30 pm to 2:15 pm counts');
  });

  it('after it closes: still counted, late, once every terminal runs 2.11.2; until then a touch is an exit, and it says so (the owner, 2026-12-28)', () => {
    const waiting = (html: string) => textOf(/<p class="[^"]*" data-presence-late-waiting="true">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '');
    const ready = card(checks({ late_ready: true, terminals: [{ board_id: 'revb-371f98', fw: '2.11.2-base', knows: true, opens_early: true, in_step: true }] }));
    expect(windowOf(ready)).toBe('No message. For one due at 2:00 pm, a touch from 1:58 pm to 2:15 pm counts. After 2:15 pm it still counts, late, with a penalty from 2:00 pm.');
    expect(waiting(ready)).toBe('');
    const old = card(checks({ late_ready: false }));
    expect(windowOf(old)).toBe('No message. For one due at 2:00 pm, a touch from 1:58 pm to 2:15 pm counts.');
    expect(waiting(old)).toBe('After 2:15 pm a touch is an exit until every terminal runs firmware 2.11.2; from then on it still counts, late, with a penalty.');
    expect(waiting(card(checks({ late_ready: false, terminals: [] })))).toBe('');    // no terminal: that is said already
    expect(waiting(card(checks()))).toBe('');                                          // a server from before it
    expect(textOf(ready)).toContain('with a penalty, counted from when it was due until they touch the terminal again; hours never change.');
  });

  it('working hours of a worker\'s own (2.11.4): said to wait while a terminal goes by the whole shift; the counts\' note alone where that waits too', () => {
    const waiting = (html: string) => textOf(/<p class="[^"]*" data-presence-hours-waiting="true">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '');
    expect(waiting(card(checks({ counts_ready: true, hours_ready: false }))))
      .toBe('Until every terminal runs firmware 2.11.4, a worker with working hours of their own is asked over the whole shift.');
    expect(waiting(card(checks({ counts_ready: true, hours_ready: true })))).toBe('');
    const older = card(checks({ counts_ready: false, hours_ready: false }));
    expect(waiting(older)).toBe('');
    expect(older).toContain('data-presence-counts-waiting');
    expect(waiting(card(checks({ counts_ready: true, hours_ready: false, terminals: [] })))).toBe('');
    expect(waiting(card(checks({ minutes: 0, counts_ready: true, hours_ready: false })))).toBe('');
    expect(waiting(card(checks()))).toBe('');                                          // a server from before it
  });

  it('a server from before the reminder had minutes: its message on reads as 15 minutes before', () => {
    expect(remindOf(card(checks({ alert: true }))).find((r) => r[2])).toEqual([15, '15 min before', true, false]);
    expect(remindOf(card(checks({ alert: false }))).find((r) => r[2])).toEqual([0, 'Off', true, false]);
  });

  it('switched off: Off chosen, said so, no message to switch on, no word about the terminal\'s firmware', () => {
    const html = card(checks({ minutes: 0, available: false, refusal: 'The terminal revb-371f98 needs firmware 2.11.0 or later first' }));
    expect(minutesOf(html).find((m) => m[2])).toEqual([0, 'Off', true, false]);
    expect(html).toContain('data-presence-state="off"');
    expect(textOf(html)).toContain('Switched off');
    expect(html).not.toContain('data-presence-remind');
    expect(html).not.toContain('data-presence-refusal');
  });

  it('a server with no WhatsApp says so beside the reminder', () => {
    const html = card(checks({ remind_min: 20, whatsapp: { available: false, template: 'floorbeat_punch_alert' } }));
    expect(textOf(html)).toContain('WhatsApp is not set up on this server, so nothing can be sent from it.');
    expect(textOf(card(checks({ remind_min: 20 })))).not.toContain('WhatsApp is not set up');
    expect(textOf(card(checks({ whatsapp: { available: false, template: 'floorbeat_punch_alert' } })))).not.toContain('WhatsApp is not set up');   // no reminder chosen
  });

  it('our other staff read it and change nothing', () => {
    const html = asOtherStaff(() => card(checks({ remind_min: 20 })));
    expect(minutesOf(html).every((m) => m[3])).toBe(true);
    expect(remindOf(html).every((r) => r[3])).toBe(true);
    expect(textOf(html)).toContain('Only the super admin changes this.');
    expect(html).not.toMatch(/>Save<\/button>/);
  });

  it('a factory whose Team app is off has no card; a failure to load says so; loading says so', () => {
    expect(render(<PresenceCard factoryId={F} />, failed(new ApiError('Not found', 404)))).toBe('');
    const broken = render(<PresenceCard factoryId={F} />, failed(new ApiError('boom', 500)));
    expect(textOf(broken)).toContain('Could not load them.');
    expect(broken).toContain('role="alert"');
    expect(textOf(render(<PresenceCard factoryId={F} />, () => {}))).toContain('Loading…');
  });
});
