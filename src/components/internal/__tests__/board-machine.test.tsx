/**
 * Which machine a board is for, asked in the Claim and Move windows (the owner, 2026-12-28: "while assigning board, you
 * need to ask which machine board is being assigned to: currently one "Cutter" is already there, next is "Gangsaw"").
 * Server render; the choosing itself is lib/__tests__/machine-kinds.test.ts.
 */
import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ user: { role: 'super_admin' } }), getClientCsrf: () => 'csrf' }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => '/internal/boards', useSearchParams: () => new URLSearchParams() }));

const { BoardMachineFields, MachineTypeSelect } = await import('@/components/internal/board-machine-fields');
const { ClaimBoardDialog } = await import('@/components/internal/boards-panel');
const { NO_PICK, machineChoice } = await import('@/lib/machine-kinds');
type MachinePick = import('@/lib/machine-kinds').MachinePick;
type PickFrom = import('@/lib/machine-kinds').PickFrom;
type AdminBoard = import('@/lib/board-status').AdminBoard;

const F = 'inani-marbles';
const KINDS = [{ id: 'cutter', name: 'Cutter' }, { id: 'gangsaw', name: 'Gangsaw' }];
const CUTTER_1 = { machine_id: 'm-1', name: 'Cutter 1', type: null, factory_id: F, line_id: 'line-1', devices: {}, target_cycle_time_sec: null, target_units_per_hour: null, voltage_v: 415 };
const client = (seed: (c: QueryClient) => void = () => {}) => {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, retryOnMount: false } } });
  seed(c);
  return c;
};
const render = (node: ReactNode, seed?: (c: QueryClient) => void) => renderToString(<QueryClientProvider client={client(seed)}>{node}</QueryClientProvider>).replaceAll('<!-- -->', '');
const textOf = (html: string) => html.replace(/<[^>]+>/g, '').replaceAll('&#x27;', '\'');
/** The kinds offered: [words, chosen]. */
const kindsOf = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-machine-kind="[^"]*"[^>]*>([^<]*)<\/button>/g)].map((m) => [m[2], m[1] === 'true']);
/** A select's options: [words, chosen]. */
const optionsOf = (html: string, label: string) => [...(new RegExp(`<select[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</select>`).exec(html)?.[1] ?? '')
  .matchAll(/<option value="[^"]*"( selected="")?>([^<]*)<\/option>/g)].map((m) => [m[2], Boolean(m[1])]);

describe('which machine a board is for', () => {
  const from = (over: Partial<PickFrom> = {}): PickFrom => ({
    kinds: KINDS, machines: [CUTTER_1], boardsOn: new Map([['m-1', ['revb-372034']]]), inputs: [{ slot: 'I1', type: 'current' }, { slot: 'I3', type: 'current' }, { slot: 'P1', type: 'proximity' }], now: [], ...over,
  });
  const fields = (pick: Partial<MachinePick> = {}, over: Partial<PickFrom> = {}) => {
    const f = from(over);
    return render(<BoardMachineFields from={f} choice={machineChoice({ ...NO_PICK, ...pick }, f)} onPick={() => {}} />);
  };

  it('the kind first: Cutter, Gangsaw, another machine, or none yet; none chosen for a new board, and nothing more asked until one is', () => {
    const html = fields();
    expect(textOf(html)).toContain('Which machine is this board for?');
    expect(kindsOf(html)).toEqual([['Cutter', false], ['Gangsaw', false], ['Another machine', false], ['None yet', false]]);
    expect(html).not.toContain('<select');
    expect(html).not.toContain('role="alert"');
    // a kind added to the server's list is offered with nothing changed here
    expect(kindsOf(fields({}, { kinds: [...KINDS, { id: 'polisher', name: 'Polisher' }] })).map(([name]) => name)).toEqual(['Cutter', 'Gangsaw', 'Polisher', 'Another machine', 'None yet']);
  });

  it('Gangsaw: a new one with its name filled in, on the first current clamp', () => {
    const html = fields({ kind: 'gangsaw' });
    expect(kindsOf(html).filter(([, on]) => on)).toEqual([['Gangsaw', true]]);
    expect(optionsOf(html, 'Machine')).toEqual([['A new Gangsaw', true]]);
    expect(html).toMatch(/<input[^>]*aria-label="Its name"[^>]*value="Gangsaw 1"/);
    expect(optionsOf(html, 'Its sensor is on')).toEqual([['I1 · current clamp', true], ['I3 · current clamp', false], ['P1 · proximity', false]]);
  });

  it('Cutter: Cutter 1 is offered with the board it has; chosen all the same, that is said', () => {
    const html = fields({ kind: 'cutter' });
    expect(optionsOf(html, 'Machine')).toEqual([['Cutter 1 (has revb-372034)', false], ['A new Cutter', true]]);
    expect(html).toMatch(/aria-label="Its name"[^>]*value="Cutter 2"/);
    expect(html).not.toContain('data-machine-taken');
    const same = fields({ kind: 'cutter', machine: 'm-1' });
    expect(textOf(same)).toContain('This machine has revb-372034 already.');
    expect(same).not.toContain('aria-label="Its name"');
  });

  it('a name the factory has is refused in words; "None yet" asks nothing more', () => {
    expect(textOf(fields({ kind: 'cutter', name: 'cutter 1', machine: 'new' }))).toContain('This factory has a Cutter 1 already');
    const none = fields({ kind: 'none' });
    expect(none).not.toContain('<select');
    expect(textOf(none)).toContain('A spare, or one on the desk.');
  });

  it('a board that stays linked elsewhere says so: nothing is unlinked in silence', () => {
    const now = [{ machine_id: 'm-1', name: 'Cutter 1', kind: 'cutter', slots: ['I3'] }];
    expect(textOf(fields({ kind: 'gangsaw' }, { now }))).toContain('Still linked: I3 on Cutter 1. Change that under Sensors.');
    expect(fields({}, { now })).not.toContain('data-stays-linked');              // it stays on Cutter 1: nothing to say
    expect(fields({ kind: 'gangsaw', slot: 'I3' }, { now })).not.toContain('data-stays-linked');   // that very input goes to the new one
  });
});

describe('the Claim and Move windows', () => {
  const board = (over: Partial<AdminBoard> = {}) => ({
    board_id: 'revb-372034', factory_id: F, line_id: 'line-1', kind: 'board', beat: { fw: '2.9.14-base', hw: 'base' }, settings: null, own_login: true, online: true, last_beat_at: null,
    machines: [{ machine_id: 'm-1', name: 'Cutter 1', kind: 'cutter', slots: ['I3'] }], ...over,
  }) as unknown as AdminBoard;
  const seed = (c: QueryClient) => {
    c.setQueryData(['admin-machine-kinds'], { kinds: KINDS });
    c.setQueryData(['admin-factories'], { factories: [{ factory_id: F, name: 'Main Plant', company: { company_id: F, name: 'Inani Marbles' } }] });
    c.setQueryData(['factory-machines', F], { factory_id: F, machines: [CUTTER_1] });
  };
  const dialog = (b: AdminBoard, s: (c: QueryClient) => void = seed) => render(<ClaimBoardDialog board={b} boards={[b]} onClose={() => {}} />, s);
  const button = (html: string, words: string) => new RegExp(`<button[^>]*>${words}</button>`).exec(html)?.[0] ?? '';

  it('Move: opens on the machine the board is on and its input, ready to send', () => {
    const html = dialog(board());
    expect(kindsOf(html).filter(([, on]) => on)).toEqual([['Cutter', true]]);
    expect(optionsOf(html, 'Machine').find(([, on]) => on)).toEqual(['Cutter 1', true]);
    expect(optionsOf(html, 'Its sensor is on').find(([, on]) => on)).toEqual(['I3 · current clamp', true]);
    expect(button(html, 'Move board')).not.toContain('disabled=""');
    expect(textOf(html)).toContain('The board gets its factory, its machine, these settings');
  });

  it('a board on no machine: asked, and nothing can be sent until it is answered', () => {
    const html = dialog(board({ machines: [] }));
    expect(kindsOf(html).some(([, on]) => on)).toBe(false);
    expect(button(html, 'Move board')).toContain('disabled=""');
  });

  it('a new board: the factory first, then its machine', () => {
    const html = dialog(board({ board_id: 'revb-new', factory_id: 'unclaimed', machines: [] }));
    expect(textOf(html)).not.toContain('Which machine is this board for?');
    expect(button(html, 'Claim board')).toContain('disabled=""');
  });

  it('never asked of a camera or an attendance terminal at the gate', () => {
    expect(textOf(dialog(board({ kind: 'cam', machines: [] })))).not.toContain('Which machine');
    const gate = dialog(board({ beat: { fw: '2.11.2-base', hw: 'base', fp: 1 } as never, machines: [], settings: { channels: [], thresholds: { on_amps: 0.12, confirm_samples: 5 } } as never }));
    expect(textOf(gate)).not.toContain('Which machine');
    expect(button(gate, 'Move board')).not.toContain('disabled=""');
  });

  it('a camera is asked what it is for, a gangsaw\'s trolleys or trucks (the owner, 2026-12-31), and is not sent until it is said', () => {
    const cam = (over: Partial<AdminBoard> = {}) => dialog(board({ board_id: 'cam-478998', kind: 'cam', machines: [], ...over }));
    const asked = (html: string) => optionsOf(html, 'What this camera is for');
    expect(asked(cam()).map(([name]) => name)).toEqual(['Choose…', 'Gangsaw trolley', 'Truck']);
    expect(button(cam(), 'Move camera')).toContain('disabled=""');
    const truck = cam({ settings: { cam: {}, use: 'truck' } as never });
    expect(asked(truck).find(([, on]) => on)).toEqual(['Truck', true]);
    expect(textOf(truck)).toContain('It tells when a truck comes in. It never counts blocks.');
    expect(button(truck, 'Move camera')).not.toContain('disabled=""');
    // a new one: its factory first, too
    expect(button(cam({ factory_id: 'unclaimed' }), 'Claim camera')).toContain('disabled=""');
    expect(textOf(dialog(board()))).not.toContain('What this camera is for');
  });

  it('a server from before the question: the board is claimed as it was then', () => {
    const html = dialog(board({ machines: undefined }), (c) => {
      seed(c);
      const query = c.getQueryCache().build(c, { queryKey: ['admin-machine-kinds'] });
      query.setState({ ...query.state, data: undefined, status: 'error', error: new Error('404'), fetchStatus: 'idle' });
    });
    expect(textOf(html)).not.toContain('Which machine');
    expect(button(html, 'Move board')).not.toContain('disabled=""');
    expect(textOf(html)).toContain('The board gets its factory, these settings');
  });
});

describe('a machine\'s type, where a machine is made', () => {
  const select = (value: string) => render(<MachineTypeSelect value={value} onChange={() => {}} />, (c) => c.setQueryData(['admin-machine-kinds'], { kinds: KINDS }));
  const chosen = (value: string) => optionsOf(select(value), 'Type').find(([, on]) => on)?.[0];

  it('one of the kinds in any spelling, any other word, or nothing', () => {
    expect(optionsOf(select(''), 'Type').map(([name]) => name)).toEqual(['Not said', 'Cutter', 'Gangsaw', 'Another…']);
    expect([chosen(''), chosen('Cutter'), chosen('gang saw'), chosen('loom')]).toEqual(['Not said', 'Cutter', 'Gangsaw', 'Another…']);
    expect(select('loom')).toMatch(/<input[^>]*aria-label="Type: which"[^>]*value="loom"/);     // what was typed before is kept and shown
    expect(select('Cutter')).not.toContain('<input');
  });
});
