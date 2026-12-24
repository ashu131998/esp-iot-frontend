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
/** The message's tick box as drawn (its tag), whatever order its attributes come in. */
const alertBox = (html: string) => /<input[^>]*data-presence-alert[^>]*>/.exec(html)?.[0] ?? '';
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
    expect(alertBox(html)).not.toContain('checked');                         // the message is off until switched on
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

  it('with the message, at work: the message ticked, each terminal\'s part in it, the last message and why one was not sent', () => {
    const html = card(checks({
      alert: true, live: true, terminals: [{ board_id: 'revb-371f98', fw: '2.11.0-base', knows: true, in_step: true }],
      last: { due_at: '2026-12-18T08:30:00.000Z', sent: 12, failed: 1, error: 'not a WhatsApp number' },
    }));
    expect(alertBox(html)).toContain('checked=""');
    expect(html).toContain('data-presence-state="live"');
    expect(textOf(html)).toContain('At work');
    expect(textOf(html)).toContain('revb-371f982.11.0-base · has the setting');
    expect(textOf(html)).toContain('floorbeat_punch_alert');
    expect(textOf(html)).toContain('Each message is paid for');
    expect(textOf(html)).toMatch(/Last message, for .*: 12 sent, 1 not sent\./);
    expect(textOf(html)).toContain('not a WhatsApp number');
    expect(textOf(card(checks({ last: { due_at: '2026-12-18T08:30:00.000Z', sent: 3, failed: 0, error: null } })))).not.toContain('not a WhatsApp number');
  });

  it('switched off: Off chosen, said so, no message to switch on, no word about the terminal\'s firmware', () => {
    const html = card(checks({ minutes: 0, available: false, refusal: 'The terminal revb-371f98 needs firmware 2.11.0 or later first' }));
    expect(minutesOf(html).find((m) => m[2])).toEqual([0, 'Off', true, false]);
    expect(html).toContain('data-presence-state="off"');
    expect(textOf(html)).toContain('Switched off');
    expect(html).not.toContain('data-presence-alert');
    expect(html).not.toContain('data-presence-refusal');
  });

  it('a server with no WhatsApp says so beside the message', () => {
    const html = card(checks({ whatsapp: { available: false, template: 'floorbeat_punch_alert' } }));
    expect(textOf(html)).toContain('WhatsApp is not set up on this server, so nothing can be sent from it.');
    expect(textOf(card(checks()))).not.toContain('WhatsApp is not set up');
  });

  it('our other staff read it and change nothing', () => {
    const html = asOtherStaff(() => card(checks({ alert: true })));
    expect(minutesOf(html).every((m) => m[3])).toBe(true);
    expect(alertBox(html)).toContain('disabled=""');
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
