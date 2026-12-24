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
  factory_id: F, minutes: 0, alert: false, minutes_choices: [5, 10, 15, 20, 30, 45], live: false,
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
  it('off to begin with: every length a worker can be given is offered, and nothing is saved until one is picked', () => {
    const html = card(checks());
    expect(minutesOf(html)).toEqual([
      [0, 'Off', true, false], [5, '5 min', false, false], [10, '10 min', false, false], [15, '15 min', false, false],
      [20, '20 min', false, false], [30, '30 min', false, false], [45, '45 min', false, false],
    ]);
    expect(html).toContain('data-presence-state="off"');
    expect(html).not.toContain('data-presence-alert');                       // no message to switch on where there are none
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Save<\/button>/);     // nothing changed yet
    expect(textOf(html)).toContain('hours never change');
    expect(textOf(html)).toContain('revb-371f98');
    expect(textOf(html)).toContain('2.11.0-base');
  });

  it('a terminal on firmware that would take the touch as an exit: said in words, and it cannot be switched on', () => {
    const html = card(checks({
      refusal: 'The terminal revb-371f98 needs firmware 2.11.0 or later first: on older firmware a presence punch would clock the worker out',
      terminals: [{ board_id: 'revb-371f98', fw: '2.10.3-base', knows: false, in_step: false }],
    }));
    expect(textOf(html)).toContain('needs firmware 2.11.0 or later first');
    expect(minutesOf(html).map((m) => [m[0], m[3]])).toEqual([[0, false], [5, true], [10, true], [15, true], [20, true], [30, true], [45, true]]);
    expect(textOf(html)).toContain('2.10.3-base: needs 2.11.0 or later');
  });

  it('on, with the message: the minutes chosen, the message ticked, each terminal\'s part in it', () => {
    const html = card(checks({
      minutes: 15, alert: true, live: false,
      terminals: [{ board_id: 'revb-371f98', fw: '2.11.0-base', knows: true, in_step: true }, { board_id: 'revb-000002', fw: '2.11.0-base', knows: true, in_step: false }],
    }));
    expect(minutesOf(html).find((m) => m[2])).toEqual([15, '15 min', true, false]);
    expect(alertBox(html)).toContain('checked=""');
    expect(alertBox(card(checks({ minutes: 15, alert: false })))).not.toContain('checked');
    expect(html).toContain('data-presence-state="waiting"');
    expect(textOf(html)).toContain('On, not at the terminal yet');
    expect(textOf(html)).toContain('revb-371f982.11.0-base · has the setting');
    expect(textOf(html)).toContain('revb-0000022.11.0-base · waiting for the setting');
    expect(textOf(html)).toContain('floorbeat_punch_alert');
    expect(textOf(html)).toContain('Each message is paid for');
  });

  it('at work once every terminal has it; the last message is said, with why one was not sent', () => {
    const html = card(checks({
      minutes: 15, alert: true, live: true, terminals: [{ board_id: 'revb-371f98', fw: '2.11.0-base', knows: true, in_step: true }],
      last: { due_at: '2026-12-18T08:30:00.000Z', sent: 12, failed: 1, error: 'not a WhatsApp number' },
    }));
    expect(html).toContain('data-presence-state="live"');
    expect(textOf(html)).toContain('At work');
    expect(textOf(html)).toMatch(/Last message, for .*: 12 sent, 1 not sent\./);
    expect(textOf(html)).toContain('not a WhatsApp number');
    expect(textOf(card(checks({ minutes: 15, last: { due_at: '2026-12-18T08:30:00.000Z', sent: 3, failed: 0, error: null } })))).not.toContain('not a WhatsApp number');
  });

  it('a server with no WhatsApp says so beside the message', () => {
    const html = card(checks({ minutes: 15, whatsapp: { available: false, template: 'floorbeat_punch_alert' } }));
    expect(textOf(html)).toContain('WhatsApp is not set up on this server, so nothing can be sent from it.');
    expect(textOf(card(checks({ minutes: 15 })))).not.toContain('WhatsApp is not set up');
  });

  it('our other staff read it and change nothing', () => {
    const html = asOtherStaff(() => card(checks({ minutes: 15, alert: true })));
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
