/**
 * The Team app's screens (components/attendance-app), rendered with sample answers (server render): its frame and
 * bottom bar, today, the workers and the terminal, every state of the registration sheet, a worker's month, what
 * is to fix and the month's sheet; what an admin sees and what anyone else does; English, Hindi and Gujarati.
 *
 * The factory is Inani Marbles on 18 Dec 2026 (factory time). Sheets are drawn in place here (the real one opens
 * over the page, in the browser only).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api';
import {
  attendanceKeys, monthKeyAt, type AttendanceToday, type AttendanceWorkers, type MonthSheet, type PunchEvent, type TeamWorker,
  type Terminal, type ToFix, type TodayRow, type WorkerDays,
} from '@/lib/attendance';
import { LocaleProvider } from '@/lib/i18n/context';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';

const auth: { canWriteFactory: boolean } = { canWriteFactory: true };
const nav: { pathname: string; search: string } = { pathname: '/attendance', search: '' };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth, getClientCsrf: () => 'csrf' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ title, children }: { title: string; children: ReactNode }) => <div data-sheet={title}>{children}</div>,
}));

const { TeamProvider } = await import('@/components/attendance-app/team-context');
const { TeamAppShell } = await import('@/components/attendance-app/shell');
const { TeamToday } = await import('@/components/attendance-app/today');
const { TeamWorkers, TerminalCard } = await import('@/components/attendance-app/workers');
const { RegisterFingerSheet, RegistrationProgress, RegistrationStart } = await import('@/components/attendance-app/register-finger');
const { WorkerMonth } = await import('@/components/attendance-app/worker-month');
const { TeamToFix } = await import('@/components/attendance-app/to-fix');
const { TeamMonth } = await import('@/components/attendance-app/month');
const { AddEntrySheet, AssignPunchSheet, ReasonSheet } = await import('@/components/attendance-app/correction-sheets');
const { LoadProblem, MarkBadges, MonthFilter } = await import('@/components/attendance-app/parts');
const { MonthSkeleton, TodaySkeleton } = await import('@/components/attendance-app/skeletons');

const F = 'inani-marbles';
const MONTH = monthKeyAt(new Date());
const ist = (day: string, clock: string) => new Date(`${day}T${clock}:00+05:30`).toISOString();

const terminal = (over: Partial<Terminal> = {}): Terminal => ({
  board_id: 'revb-371f98', online: true, last_seen_at: ist('2026-12-18', '14:59'), sensor_ok: true, fingers: 3, cap: 200, waiting_bytes: 0,
  clock: 'ok', last_punch_at: ist('2026-12-18', '09:05'), fw: '2.10.0-base', simulated: false, ...over,
});
const row = (over: Partial<TodayRow>): TodayRow => ({
  worker_id: 'ravi', name: 'Ravi', employee_code: 'E-7', role: 'operator', status: 'in', in_at: ist('2026-12-18', '09:00'), out_at: null,
  minutes: null, marks: [], fingers: 2, ...over,
});
const today = (over: Partial<AttendanceToday> = {}): AttendanceToday => ({
  factory_id: F, day: '2026-12-18', as_of: ist('2026-12-18', '15:00'), max_h: 16, unregistered: 2,
  counts: { total: 4, in: 1, left: 1, not_come: 1, exit_missing: 1 },
  workers: [
    row({}),
    row({ worker_id: 'nina', name: 'Nina', status: 'exit_missing', in_at: ist('2026-12-18', '00:10'), marks: ['exit_missing', 'time_uncertain'] }),
    row({ worker_id: 'sita', name: 'Sita', status: 'left', in_at: ist('2026-12-18', '09:05'), out_at: ist('2026-12-18', '13:00'), minutes: 235, marks: ['by_hand'] }),
    row({ worker_id: 'amit', name: 'Amit', status: 'not_come', in_at: null, fingers: 1 }),
  ],
  terminals: [terminal()],
  ...over,
});
const worker = (over: Partial<TeamWorker>): TeamWorker => ({
  worker_id: 'ravi', name: 'Ravi', employee_code: 'E-7', role: 'operator', phone: null, status: 'active', left_at: null,
  consent: { at: ist('2026-12-01', '10:00'), by: 'meena' }, place: 0,
  fingers: [{ finger: 0, device_id: 'revb-371f98', state: 'registered', registered_from: ist('2026-12-01', '10:05') }],
  ...over,
});
const workers = (over: Partial<AttendanceWorkers> = {}): AttendanceWorkers => ({
  factory_id: F,
  workers: [
    worker({ worker_id: 'gita', name: 'Gita', employee_code: null, consent: null, place: null, fingers: [] }),
    worker({}),
    worker({
      worker_id: 'sita', name: 'Sita', employee_code: 'E-9', place: 1,
      fingers: [
        { finger: 2, device_id: 'revb-371f98', state: 'registered', registered_from: ist('2026-12-01', '10:05') },
        { finger: 3, device_id: 'revb-371f98', state: 'removing', registered_from: ist('2026-12-02', '10:05') },
      ],
    }),
    worker({ worker_id: 'omar', name: 'Omar', status: 'left', left_at: ist('2026-12-10', '10:00'), place: null, fingers: [] }),
  ],
  terminals: [terminal()],
  ...over,
});
const event = (over: Partial<PunchEvent>): PunchEvent => ({
  at: ist('2026-12-16', '09:00'), dir: 'in', by_hand: false, changed: false, uncertain: false, punch_id: 11, correction_id: null, reason: null, by: null, ...over,
});
const month = (): WorkerDays => ({
  factory_id: F, month: MONTH, worker: { worker_id: 'ravi', name: 'Ravi', employee_code: 'E-7', status: 'active' },
  days: [
    {
      day: `${MONTH}-02`, in_at: ist(`${MONTH}-02`, '09:00'), out_at: ist(`${MONTH}-02`, '18:05'), minutes: 545, marks: ['by_hand'],
      stays: [{ state: 'complete', day: `${MONTH}-02`, minutes: 545, in: event({ at: ist(`${MONTH}-02`, '09:00') }), out: event({ at: ist(`${MONTH}-02`, '18:05'), dir: 'out', by_hand: true, punch_id: null, correction_id: 41, reason: 'forgot to punch out', by: 'meena' }) }],
    },
    {
      day: `${MONTH}-03`, in_at: ist(`${MONTH}-03`, '09:00'), out_at: null, minutes: null, marks: ['exit_missing'],
      stays: [{ state: 'exit_missing', day: `${MONTH}-03`, minutes: null, in: event({ at: ist(`${MONTH}-03`, '09:00'), punch_id: 12 }), out: null }],
    },
  ],
  totals: { days_present: 2, minutes: 545, incomplete_days: 1 },
});
const fix = (over: Partial<ToFix> = {}): ToFix => ({
  factory_id: F, from_day: '2026-11-01',
  exits_missing: [{ worker_id: 'ravi', name: 'Ravi', employee_code: 'E-7', role: 'operator', day: '2026-12-16', in: event({}) }],
  entries_missing: [{ worker_id: 'sita', name: 'Sita', employee_code: 'E-9', role: 'operator', day: '2026-12-05', out: event({ at: ist('2026-12-05', '18:00'), dir: 'out', punch_id: 13 }) }],
  unknown_punches: [{ punch_id: 14, at: ist('2026-12-17', '09:00'), dir: 'in', device_id: 'revb-371f98', finger: 40, uncertain: true }],
  fingers_lost: [{ worker_id: 'sita', name: 'Sita', employee_code: 'E-9', role: 'operator', device_id: 'revb-371f98', finger: 3, lost_at: ist('2026-12-15', '10:00') }],
  total: 4,
  ...over,
});
const sheet = (): MonthSheet => ({
  factory_id: F, as_of: ist('2026-12-18', '15:00'), month: MONTH,
  rows: [
    { worker_id: 'gita', name: 'Gita', employee_code: null, role: 'operator', status: 'active', days_present: 0, minutes: 0, incomplete_days: 0 },
    { worker_id: 'ravi', name: 'Ravi', employee_code: 'E-7', role: 'operator', status: 'active', days_present: 3, minutes: 1050, incomplete_days: 1 },
    { worker_id: 'omar', name: 'Omar', employee_code: null, role: 'operator', status: 'left', days_present: 1, minutes: 360, incomplete_days: 0 },
  ],
  totals: { workers: 3, days_present: 4, minutes: 1410, incomplete_days: 1 },
});

type Seed = (client: QueryClient) => void;
function render(node: ReactNode, seed: Seed = () => {}, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en', base = '/attendance') {
  // retryOnMount off: a call that already failed is drawn as failed, not as loading again
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, retryOnMount: false } } });
  seed(client);
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={locale} messages={messages}>
        <TeamProvider factoryId={F} base={base}>{node}</TeamProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}
const failed = (key: readonly unknown[], error: unknown): Seed => (client) => {
  const cache = client.getQueryCache();
  const query = cache.build(client, { queryKey: key });
  query.setState({ ...query.state, status: 'error', error: error as Error, fetchStatus: 'idle' });
};
const asViewer = (draw: () => string) => {
  auth.canWriteFactory = false;
  try {
    return draw();
  } finally {
    auth.canWriteFactory = true;
  }
};
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
/** The phone's parts of a frame (its top bar, its page, its bottom bar): the computer's sidebar taken out. */
const phone = (html: string) => html.replace(/<aside data-frame="sidebar"[\s\S]*?<\/aside>/, '');

describe('the frame', () => {
  const shell = (pathname: string, seed: Seed = () => {}, base = '/attendance', extra: { home?: string; factoryName?: string } = {}) => {
    nav.pathname = pathname;
    return render(<TeamAppShell factoryId={F} base={base} {...extra}><p>page</p></TeamAppShell>, seed, null, 'en', base);
  };

  it('"Team" on top with the way home; four tabs below: Attendance, Workers, To fix, Month', () => {
    const html = shell('/attendance');
    expect(html).toContain('>Team</p>');
    expect(hrefs(phone(html))).toEqual(['/', '/attendance', '/attendance/workers', '/attendance/to-fix', '/attendance/month']);
    const bar = html.slice(html.indexOf('<nav aria-label="Main pages"'));
    expect([...bar.matchAll(/<span class="max-w-full truncate px-1">([^<]+)<\/span>/g)].map((m) => m[1])).toEqual(['Attendance', 'Workers', 'To fix', 'Month']);
    expect(html).toContain('>page</p>');
  });

  it.each([
    ['/attendance', 'Attendance'],
    ['/attendance/workers', 'Workers'],
    ['/attendance/workers/wkr-1', 'Workers'],   // a worker's month is under Workers
    ['/attendance/to-fix', 'To fix'],
    ['/attendance/month', 'Month'],
  ])('at %s the %s tab is the current one', (pathname, label) => {
    const html = phone(shell(pathname));
    const current = [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>[\s\S]*?<span class="max-w-full truncate px-1">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(current).toEqual([label]);
  });

  it('To fix wears how many things wait; nothing when there are none', () => {
    const waiting = shell('/attendance', (c) => c.setQueryData(attendanceKeys.toFix(F), fix()));
    expect(waiting).toContain('aria-label="4 to fix"');
    expect(waiting).toMatch(/aria-label="4 to fix">4<\/span>/);
    const none = shell('/attendance', (c) => c.setQueryData(attendanceKeys.toFix(F), fix({ total: 0 })));
    expect(none).not.toContain('to fix"');
    expect(shell('/attendance', (c) => c.setQueryData(attendanceKeys.toFix(F), fix({ total: 140 })))).toContain('>99+</span>');
  });

  it('our staff: the factory\'s name beside the title, its screens at the factory\'s long address, Home back to its apps', () => {
    const base = '/factories/inani-marbles/attendance';
    const html = shell(`${base}/month`, () => {}, base, { home: '/factories/inani-marbles/apps', factoryName: 'Inani Marbles' });
    expect(html).toContain('Inani Marbles');
    expect(hrefs(phone(html))).toEqual(['/factories/inani-marbles/apps', base, `${base}/workers`, `${base}/to-fix`, `${base}/month`]);
    expect(html).toMatch(/aria-current="page"[^>]*>[\s\S]*?Month/);
  });

  it('on a computer: a dark sidebar as the dashboard\'s (Team, All apps, the four pages, To fix\'s count), no bottom bar', () => {
    const html = shell('/attendance/to-fix', (c) => c.setQueryData(attendanceKeys.toFix(F), fix()));
    const side = html.slice(html.indexOf('<aside data-frame="sidebar"'), html.indexOf('</aside>'));
    expect(side).toContain('lg:flex');
    expect(side).toContain('>Team</span>');
    expect([...side.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]).slice(0, 5)).toEqual(['/', '/attendance', '/attendance/workers', '/attendance/to-fix', '/attendance/month']);
    expect(side).toContain('All apps');
    expect(side).toMatch(/aria-current="page"[^>]*>[\s\S]*?To fix/);
    expect(side).toContain('aria-label="4 to fix"');
    expect(html).toMatch(/<nav aria-label="Main pages" data-frame="bottom-bar" class="[^"]*lg:hidden/);
    expect(html).toMatch(/<header class="[^"]*lg:hidden/);
  });

  it('in Hindi and Gujarati the first tab is हाज़िरी / હાજરી and the app is टीम / ટીમ', () => {
    nav.pathname = '/attendance';
    const hindi = render(<TeamAppShell factoryId={F} base="/attendance"><p /></TeamAppShell>, () => {}, hi);
    expect(hindi).toContain('>हाज़िरी</span>');
    expect(hindi).toContain('>टीम</p>');
    const gujarati = render(<TeamAppShell factoryId={F} base="/attendance"><p /></TeamAppShell>, () => {}, gu, 'gu');
    expect(gujarati).toContain('>હાજરી</span>');
    expect(gujarati).toContain('>ટીમ</p>');
  });
});

describe('Attendance today', () => {
  const screen = (data: AttendanceToday | null = today(), messages: Record<string, string> | null = null, locale?: 'en' | 'hi' | 'gu') =>
    render(<TeamToday />, (c) => { if (data) c.setQueryData(attendanceKeys.today(F), data); }, messages, locale);

  it('each worker of today can be called with one tap, when their number is known; no filter of any kind', () => {
    const html = screen(today({ workers: [row({ phone: '9876543210' }), row({ worker_id: 'amit', name: 'Amit', status: 'not_come', in_at: null })] }));
    expect(html).toMatch(/<a href="tel:9876543210" aria-label="Call Ravi"/);
    expect(html.match(/href="tel:/g)).toHaveLength(1);
    expect(html).not.toContain('aria-pressed');   // the counts are figures, not filters
    expect(html).not.toContain('data-plant-filter');
  });

  it('one sentence first, then the four counts', () => {
    const html = screen();
    expect(html).toContain('1 of 4 workers are in');
    expect(html).toContain('1 exit is missing');
    for (const [label, value] of [['In now', '1'], ['Left', '1'], ['Not come', '1'], ['Exit missing', '1']]) {
      expect(html, label).toMatch(new RegExp(`${label}</p><p[^>]*>${value}</p>`));
    }
  });

  it('"42 of 50 workers are in", and who has not come when no exit is missing', () => {
    const html = screen(today({ counts: { total: 50, in: 42, left: 5, not_come: 3, exit_missing: 0 } }));
    expect(html).toContain('42 of 50 workers are in');
    expect(html).toContain('3 have not come');
  });

  it('each worker: what they did and when, today\'s hours, and their marks; a dash where the hours are not known', () => {
    const html = screen();
    const rows = [...html.matchAll(/<a [^>]*data-status="([a-z_]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ status: m[1], html: m[2] }));
    expect(rows.map((r) => r.status)).toEqual(['in', 'exit_missing', 'left', 'not_come']);
    expect(rows[0].html).toContain('Ravi');
    expect(rows[0].html).toContain('In since 09:00 am');
    expect(rows[0].html).toContain('>—</span>');            // still inside: no hours yet, never 0
    expect(rows[1].html).toContain('In at 12:10 am, no exit');
    expect(rows[1].html).toContain('data-mark="time_uncertain"');
    expect(rows[1].html).not.toContain('data-mark="exit_missing"');   // the line already says it
    expect(rows[2].html).toContain('09:05 am to 01:00 pm');
    expect(rows[2].html).toContain('>3 h 55 m</span>');
    expect(rows[2].html).toContain('>By hand</span>');
    expect(rows[3].html).toContain('Not come');
    expect(rows[3].html).toContain('>—</span>');
    expect(html).not.toMatch(/>0 m</);
  });

  it('a tap on a worker opens their month; the unregistered are a quiet line that leads to Workers', () => {
    const html = screen();
    expect(hrefs(html)).toEqual(['/attendance/workers', '/attendance/workers/ravi', '/attendance/workers/nina', '/attendance/workers/sita', '/attendance/workers/amit']);
    expect(html).toContain('2 workers have no finger registered');
    expect(screen(today({ unregistered: 0 }))).not.toContain('no finger registered');
    expect(screen(today({ unregistered: 1 }))).toContain('1 worker has no finger registered');
  });

  it('a night shift\'s entry was yesterday: its date is written with its time', () => {
    const html = screen(today({ workers: [row({ in_at: ist('2026-12-17', '22:00') })], counts: { total: 1, in: 1, left: 0, not_come: 0, exit_missing: 0 } }));
    expect(html).toContain('In since 17 Dec, 10:00 pm');
  });

  it('a factory with no terminal, or with nobody registered, says so instead of counting nobody', () => {
    const none = { total: 0, in: 0, left: 0, not_come: 0, exit_missing: 0 };
    const noTerminal = screen(today({ counts: none, workers: [], terminals: [], unregistered: 12 }));
    expect(noTerminal).toContain('No terminal yet');
    expect(noTerminal).not.toContain('In now');
    expect(noTerminal).toContain('12 workers have no finger registered');
    const nobody = screen(today({ counts: none, workers: [], unregistered: 12 }));
    expect(nobody).toContain('No worker has a finger registered yet');
  });

  it('before the answer is here: the page in the shape of what follows', () => {
    expect(screen(null)).toContain('animate-pulse');
    expect(screen(null)).toContain('aria-busy="true"');
    expect(render(<TodaySkeleton />)).toContain('animate-pulse');
  });

  it('a refusal is said in the server\'s own words (a subscription that ended); the app switched off says that', () => {
    const ended = render(<TeamToday />, failed(attendanceKeys.today(F), new ApiError('Your FloorBeat subscription ended on 30 Nov 2026.', 403, { code: 'subscription_ended' })));
    expect(ended).toContain('Your FloorBeat subscription ended on 30 Nov 2026.');
    const off = render(<TeamToday />, failed(attendanceKeys.today(F), new ApiError('Not found', 404, null)));
    expect(off).toContain('The Team app is not switched on for this factory.');
    expect(off).not.toContain('Try again');
    const fault = render(<TeamToday />, failed(attendanceKeys.today(F), new Error('network')));
    expect(fault).toContain('Could not load the attendance.');
    expect(fault).toContain('Try again');
  });

  it('in Hindi and Gujarati', () => {
    const hindi = screen(today(), hi);
    expect(hindi).toContain(hi['In now']);
    expect(hindi).toContain(hi['Not come']);
    expect(hindi).toContain('4 में से 1 कारीगर अंदर हैं');
    const gujarati = screen(today(), gu, 'gu');
    expect(gujarati).toContain(gu['Exit missing']);
    expect(gujarati).toContain('4 માંથી 1 કારીગર અંદર છે');
  });
});

describe('Workers', () => {
  const screen = (data: AttendanceWorkers | null = workers(), messages: Record<string, string> | null = null) =>
    render(<TeamWorkers />, (c) => { if (data) c.setQueryData(attendanceKeys.workers(F), data); }, messages);

  it('a worker with a phone number has a button that calls them; one without has none (the owner, 2026-12-20)', () => {
    const html = screen(workers({ workers: [worker({ worker_id: 'gita', name: 'Gita', phone: '+91 98765 43210' }), worker({ worker_id: 'ravi', name: 'Ravi', phone: null })] }));
    expect(html).toMatch(/<a href="tel:\+919876543210" aria-label="Call Gita"/);
    expect(html.match(/href="tel:/g)).toHaveLength(1);
    expect(html).not.toContain('Call Ravi');
  });

  it('every worker with the fingers the terminal holds for them; those who left at the end', () => {
    const html = screen();
    const rows = [...html.matchAll(/<div class="[^"]*" data-worker="([a-z]+)">([\s\S]*?)<\/a>/g)].map((m) => ({ id: m[1], html: m[2] }));
    expect(rows.map((r) => r.id)).toEqual(['gita', 'ravi', 'sita', 'omar']);
    expect(rows[0].html).toContain('No finger registered');
    expect(rows[1].html).toContain('1 finger registered');
    expect(rows[1].html).toContain('E-7');
    expect(rows[2].html).toContain('1 finger registered');
    expect(rows[2].html).toContain('1 being removed');
    expect(rows[3].html).toContain('Left the factory');
    expect(html).toMatch(/Workers<span[^>]*> · 3<\/span>/);
    expect(html).toMatch(/Left the factory<span[^>]*> · 1<\/span>/);
    expect(html).toMatch(/opacity-60[^>]*data-worker="omar"/);
  });

  it('a tap on a worker opens their month', () => {
    expect(hrefs(screen())).toEqual(['/attendance/workers/gita', '/attendance/workers/ravi', '/attendance/workers/sita', '/attendance/workers/omar']);
  });

  it('an admin adds a worker and manages each one who works here; anyone else reads', () => {
    const admin = screen();
    expect(admin).toContain('Add a worker');
    expect(admin.match(/>Manage</g)).toHaveLength(3);   // not the one who left
    const viewer = asViewer(() => screen());
    expect(viewer).not.toContain('Add a worker');
    expect(viewer).not.toContain('>Manage<');
    expect(viewer).toContain('Ravi');
  });

  it('the terminal: on air and its last punch, nothing more (the owner, 2026-12-20: no fingers count, waiting punches or clock)', () => {
    const html = render(<TerminalCard terminals={[terminal()]} />);
    expect(html).toContain('>Online</p>');
    expect(html).toContain('18 Dec, 09:05 am');
    for (const gone of ['Fingers stored', '3 of 200', 'Punches waiting on the terminal', 'Its clock']) expect(html).not.toContain(gone);
    expect(html).not.toContain('Fingerprint sensor');
    expect(html).not.toContain('Simulated terminal');
  });

  it('a terminal off air and its sensor silent: each is said; what it holds and its clock still are not', () => {
    const html = render(<TerminalCard terminals={[terminal({ online: false, waiting_bytes: 4096, clock: 'estimated', sensor_ok: false, fingers: null, last_punch_at: null })]} />);
    expect(html).toContain('>Offline</p>');
    expect(html).toContain('Last seen 18 Dec, 02:59 pm');
    expect(html).toMatch(/Fingerprint sensor<\/span><span[^>]*text-red-600[^>]*>Not answering<\/span>/);
    expect(html).toMatch(/Last punch received<\/span><span[^>]*>None yet<\/span>/);
    for (const gone of ['Punches waiting on the terminal', 'Its clock', 'Fingers stored']) expect(html).not.toContain(gone);
    expect(render(<TerminalCard terminals={[terminal({ online: false, last_seen_at: null })]} />)).toContain('Never seen');
  });

  it('no terminal yet is said; stage\'s simulated one is marked', () => {
    expect(render(<TerminalCard terminals={[]} />)).toContain('No terminal yet. FloorBeat sets the fingerprint terminal up at your gate.');
    expect(render(<TerminalCard terminals={[terminal({ simulated: true })]} />)).toContain('Simulated terminal');
  });

  it('in Hindi', () => {
    const html = screen(workers(), hi);
    expect(html).toContain(hi['No finger registered']);
    expect(html).toContain(hi['Add a worker']);
    expect(html).toContain(hi['Left the factory']);
  });
});

describe('registering a finger', () => {
  const start = (over: Partial<Parameters<typeof RegistrationStart>[0]> = {}) => render(
    <RegistrationStart needsConsent agreed={false} onAgree={() => {}} pending={false} refusal={null} refusalMessage={null} onStart={() => {}} onClose={() => {}} {...over} />,
  );
  const progress = (phase: Parameters<typeof RegistrationProgress>[0]['phase'], over: Partial<Parameters<typeof RegistrationProgress>[0]> = {}) => render(
    <RegistrationProgress phase={phase} cancelling={false} cancelFailed={false} onCancel={() => {}} onClose={() => {}} onAgain={() => {}} {...over} />,
  );

  it('the sheet opens on the worker\'s consent when none is on record, and Start waits for it', () => {
    const html = render(<RegisterFingerSheet worker={{ worker_id: 'gita', name: 'Gita', consent: null }} onClose={() => {}} />);
    expect(html).toContain('data-sheet="Register a finger: Gita"');
    expect(html).toContain('The worker agrees to their fingerprint being registered');
    expect(html).toContain('The fingerprint stays inside the terminal&#x27;s sensor.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Start<\/button>/);
  });

  it('with consent on record nothing is asked again: Start is ready', () => {
    const html = render(<RegisterFingerSheet worker={{ worker_id: 'ravi', name: 'Ravi', consent: { at: ist('2026-12-01', '10:00'), by: 'meena' } }} onClose={() => {}} />);
    expect(html).not.toContain('The worker agrees');
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Start<\/button>/);
    expect(start({ needsConsent: true, agreed: true })).toMatch(/<button(?![^>]*disabled="")[^>]*>Start<\/button>/);
  });

  it('while the command goes: "Sending to the terminal…", and nothing can be sent twice', () => {
    expect(start({ needsConsent: false, pending: true })).toMatch(/<button[^>]*disabled=""[^>]*>Sending to the terminal…<\/button>/);
  });

  it.each([
    ['terminal_offline', 'The terminal is offline. Check its power and its WiFi, then try again.'],
    ['terminal_busy', 'The terminal is busy with another registration. Try again in a minute.'],
    ['no_free_place', 'The terminal is full: it has no place for another worker.'],
    ['consent_missing', 'The worker&#x27;s consent is needed before a finger is registered.'],
    ['no_terminal', 'This factory has no attendance terminal yet.'],
    ['worker_left', 'This worker no longer works here.'],
    ['both_fingers', 'Both of this worker&#x27;s fingers are registered already.'],
    ['other', 'Could not start the registration. Try again.'],
  ] as const)('refused with %s: said in plain words, at once', (refusal, words) => {
    const html = start({ needsConsent: false, refusal });
    expect(html).toContain(`data-refusal="${refusal}"`);
    expect(html).toContain(words);
    expect(html).toContain('role="alert"');
    expect(html).toMatch(/>Try again<\/button>/);
  });

  it('a subscription that ended is said in the server\'s own words', () => {
    const html = start({ needsConsent: false, refusal: 'subscription_ended', refusalMessage: 'Your FloorBeat subscription ended on 30 Nov 2026.' });
    expect(html).toContain('Your FloorBeat subscription ended on 30 Nov 2026.');
  });

  it('sending, then the terminal\'s own steps, each with Cancel', () => {
    const sending = progress({ kind: 'sending' });
    expect(sending).toContain('data-phase="sending"');
    expect(sending).toContain('Sending to the terminal');
    expect(sending).toMatch(/>Cancel<\/button>/);

    const touch = progress({ kind: 'touch', of: 6 });
    expect(touch).toContain('Put the finger on the sensor');
    expect(touch).toContain('The ring breathes purple.');
    expect(touch).toMatch(/>Cancel<\/button>/);

    const reading = progress({ kind: 'reading', step: 2, of: 6 });
    expect(reading).toContain('Reading 2 of 6 taken');
    expect(reading).toContain('Lift the finger and touch again.');
    expect(reading.match(/bg-violet-500/g)).toHaveLength(2);    // two of six bars filled
    expect(reading.match(/h-2 w-6 rounded-full/g)).toHaveLength(6);
    expect(progress({ kind: 'reading', step: 3, of: null })).toContain('Reading 3 taken');
  });

  it('ten seconds with nothing from the terminal: it did not answer; it can be cancelled or left', () => {
    const html = progress({ kind: 'silent' });
    expect(html).toContain('The terminal did not answer.');
    expect(html).toContain('Check that it is switched on and connected, then try again.');
    expect(html).toMatch(/>Cancel<\/button>/);
    expect(html).toMatch(/>Close<\/button>/);
  });

  it('saved: Done, and nothing more to cancel', () => {
    const html = progress({ kind: 'saved' });
    expect(html).toContain('>Saved</p>');
    expect(html).toContain('The finger is registered. The worker can punch with it now.');
    expect(html).toMatch(/>Done<\/button>/);
    expect(html).not.toMatch(/>Cancel<\/button>/);
    expect(html).not.toMatch(/>Try again<\/button>/);
  });

  it('cancelled: nothing was saved', () => {
    const html = progress({ kind: 'cancelled' });
    expect(html).toContain('>Cancelled</p>');
    expect(html).toContain('Nothing was saved.');
    expect(html).toMatch(/>Try again<\/button>/);
  });

  it.each([
    ['no_finger', 'No finger came. Nothing was saved.'],
    ['unclear', 'The readings were not clear. Wipe the finger and the sensor, then try again.'],
    ['busy', 'The terminal is busy with another registration. Try again in a minute.'],
    ['no_answer', 'The terminal did not answer.'],
    ['clock', 'The terminal has not got the time yet. Wait until it is online, then try again.'],
    ['sensor', 'The fingerprint sensor is not answering.'],
    ['other', 'It did not work. Try again.'],
  ] as const)('failed (%s): why, in plain words, with Try again and Close', (why, words) => {
    const html = progress({ kind: 'failed', why, owner: null });
    expect(html).toContain('data-phase="failed"');
    expect(html).toContain('Not registered');
    expect(html).toContain(words);
    expect(html).toMatch(/>Try again<\/button>/);
    expect(html).toMatch(/>Close<\/button>/);
  });

  it('a finger that is already registered names its owner', () => {
    expect(progress({ kind: 'failed', why: 'exists', owner: 'Sita' })).toContain('This finger is already registered for Sita.');
    expect(progress({ kind: 'failed', why: 'exists', owner: null })).toContain('This finger is already registered for another worker.');
  });

  it('a cancel that could not reach the terminal says so, and what happens then', () => {
    const html = progress({ kind: 'touch', of: 6 }, { cancelFailed: true });
    expect(html).toContain('Could not reach the terminal to cancel. It stops by itself if no finger comes.');
    expect(progress({ kind: 'touch', of: 6 }, { cancelling: true })).toMatch(/<button[^>]*disabled=""[^>]*>Cancelling…<\/button>/);
  });

  it('in Hindi and Gujarati', () => {
    const hindi = render(<RegistrationProgress phase={{ kind: 'reading', step: 2, of: 6 }} cancelling={false} cancelFailed={false} onCancel={() => {}} onClose={() => {}} onAgain={() => {}} />, () => {}, hi);
    expect(hindi).toContain('6 में से 2 रीडिंग हो गई');
    const gujarati = render(<RegistrationProgress phase={{ kind: 'saved' }} cancelling={false} cancelFailed={false} onCancel={() => {}} onClose={() => {}} onAgain={() => {}} />, () => {}, gu, 'gu');
    expect(gujarati).toContain(gu.Saved);
  });
});

describe('a worker\'s month', () => {
  const screen = (data: WorkerDays | null = month(), messages: Record<string, string> | null = null) => {
    nav.search = '';
    return render(<WorkerMonth workerId="ravi" />, (c) => { if (data) c.setQueryData(attendanceKeys.workerDays(F, 'ravi', MONTH), data); }, messages);
  };

  it('This month chosen at first; the way back to Workers; the worker\'s name and code', () => {
    const html = screen();
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>This month<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>Last month<\/button>/);
    expect(html).toContain('Pick a month');
    expect(hrefs(html)).toEqual(['/attendance/workers']);
    expect(html).toContain('Ravi');
    expect(html).toContain('E-7');
  });

  it('the totals: days present, hours, and the days that are not whole (left out of the hours)', () => {
    const html = screen();
    expect(html).toMatch(/Days present<\/p><p[^>]*>2<\/p>/);
    expect(html).toMatch(/Hours<\/p><p[^>]*>9 h 5 m<\/p>/);
    expect(html).toMatch(/Days not complete<\/p><p[^>]*>1<\/p>/);
    expect(html).toContain('Left out of the hours');
  });

  it('one row per day, newest first: entry and exit, hours, marks; unknown hours are a dash', () => {
    const html = screen();
    const rows = [...html.matchAll(/<button[^>]*data-day="([0-9-]+)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => ({ day: m[1], html: m[2] }));
    expect(rows.map((r) => r.day)).toEqual([`${MONTH}-03`, `${MONTH}-02`]);
    expect(rows[0].html).toContain('In at 09:00 am');
    expect(rows[0].html).toContain('>—</span>');
    expect(rows[0].html).toContain('data-mark="exit_missing"');
    expect(rows[1].html).toContain('09:00 am to 06:05 pm');
    expect(rows[1].html).toContain('>9 h 5 m</span>');
    expect(rows[1].html).toContain('data-mark="by_hand"');
  });

  it('an admin adds an entry or exit; anyone else only reads', () => {
    expect(screen()).toContain('Add an entry or exit');
    expect(asViewer(() => screen())).not.toContain('Add an entry or exit');
  });

  it('a month with nothing in it says so, with no hours invented', () => {
    const html = screen({ ...month(), days: [], totals: { days_present: 0, minutes: 0, incomplete_days: 0 } });
    expect(html).toContain('No entry or exit in this month.');
    expect(html).toMatch(/Hours<\/p><p[^>]*>—<\/p>/);
    expect(html).not.toContain('Days not complete');
  });

  it('the month asked for in the address is the one shown', () => {
    nav.search = 'month=2026-08';
    const html = render(<WorkerMonth workerId="ravi" />, (c) => c.setQueryData(attendanceKeys.workerDays(F, 'ravi', '2026-08'), { ...month(), month: '2026-08', days: [] }));
    nav.search = '';
    expect(html).toContain('August 2026');
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>This month<\/button>/);
  });

  it('before the answer is here, the way back is already there', () => {
    const html = screen(null);
    expect(html).toContain('animate-pulse');
    expect(hrefs(html)).toEqual(['/attendance/workers']);
    expect(render(<MonthSkeleton />)).toContain('animate-pulse');
  });
});

describe('corrections by hand', () => {
  it('adding an entry or exit: which, the day, the time, and the reason; it will show marked "By hand"', () => {
    const html = render(<AddEntrySheet worker={{ worker_id: 'ravi', name: 'Ravi' }} day="2026-12-16" dir="out" onClose={() => {}} />);
    expect(html).toContain('data-sheet="Add an entry or exit: Ravi"');
    expect(html).toMatch(/<button[^>]*aria-checked="true"[^>]*>Exit<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-checked="false"[^>]*>Entry<\/button>/);
    expect(html).toMatch(/<input[^>]*type="date"[^>]*value="2026-12-16"/);
    expect(html).toMatch(/<input[^>]*type="time"/);
    expect(html).toContain('>Reason</label>');
    expect(html).toContain('It shows marked &quot;By hand&quot;, with your name and this reason.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add exit<\/button>/);   // no time and no reason yet
    expect(html).not.toContain('>Worker</label>');
  });

  it('with no worker named, one is picked from those who work here', () => {
    const html = render(<AddEntrySheet day="2026-12-16" onClose={() => {}} />, (c) => c.setQueryData(attendanceKeys.workers(F), workers()));
    expect(html).toContain('>Worker</label>');
    expect([...html.matchAll(/<option value="([a-z]*)"/g)].map((m) => m[1])).toEqual(['', 'gita', 'ravi', 'sita']);   // not the one who left
    expect(html).toMatch(/>Add entry<\/button>/);
  });

  it('a correction that needs only its reason says what will happen, and waits for the reason', () => {
    const html = render(<ReasonSheet title="Do not count" what="Ravi's punch will no longer count." label="Do not count" danger body={(reason) => ({ kind: 'cancel', punch_id: 11, reason })} onClose={() => {}} />);
    expect(html).toContain('Ravi&#x27;s punch will no longer count.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*bg-red-600|<button[^>]*bg-red-600[^>]*disabled=""/);
    expect(html).toContain('maxLength="200"');
  });

  it('a punch nobody owned: the worker it belongs to, and why', () => {
    const html = render(<AssignPunchSheet punchId={14} when="An entry at 17 Dec, 09:00 am." onClose={() => {}} />, (c) => c.setQueryData(attendanceKeys.workers(F), workers()));
    expect(html).toContain('data-sheet="Whose punch is this?"');
    expect(html).toContain('An entry at 17 Dec, 09:00 am.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Assign<\/button>/);
  });
});

describe('To fix', () => {
  const screen = (data: ToFix | null = fix(), messages: Record<string, string> | null = null) =>
    render(<TeamToFix />, (c) => { if (data) c.setQueryData(attendanceKeys.toFix(F), data); }, messages);

  it('how much there is, then each group with what is wrong', () => {
    const html = screen();
    expect(html).toContain('4 things to fix');
    expect(html).toMatch(/Missing exits and entries<span[^>]*> · 2<\/span>/);
    expect(html).toMatch(/Punches from unknown fingers<span[^>]*> · 1<\/span>/);
    expect(html).toMatch(/Fingers to register again<span[^>]*> · 1<\/span>/);
    expect(html).toContain('In at 16 Dec, 09:00 am, no exit');
    expect(html).toContain('Out at 5 Dec, 06:00 pm, no entry');
    expect(html).toContain('A finger no worker owned then (place 21 on the terminal).');
    expect(html).toContain('Time not certain');
    expect(html).toContain('Finger 2 is no longer on the terminal (since 15 Dec 2026).');
  });

  it('an admin has an action for each; anyone else reads the same lists without them', () => {
    const admin = screen();
    for (const action of ['Add the exit', 'Add the entry', 'Assign to a worker', 'Do not count', 'Register again']) expect(admin, action).toMatch(new RegExp(`>${action}</button>`));
    const viewer = asViewer(() => screen());
    expect(viewer).not.toContain('<button');
    expect(viewer).toContain('In at 16 Dec, 09:00 am, no exit');
  });

  it('a group with nothing in it is left out; nothing at all is "Nothing to fix"', () => {
    const some = screen(fix({ unknown_punches: [], fingers_lost: [], total: 2 }));
    expect(some).toContain('2 things to fix');
    expect(some).not.toContain('Punches from unknown fingers');
    expect(some).not.toContain('Fingers to register again');
    const one = screen(fix({ entries_missing: [], unknown_punches: [], fingers_lost: [], total: 1 }));
    expect(one).toContain('1 thing to fix');
    const none = screen(fix({ exits_missing: [], entries_missing: [], unknown_punches: [], fingers_lost: [], total: 0 }));
    expect(none).toContain('Nothing to fix');
    expect(none).toContain('Every entry has its exit, and every punch its worker.');
  });

  it('in Gujarati', () => {
    const html = render(<TeamToFix />, (c) => c.setQueryData(attendanceKeys.toFix(F), fix()), gu, 'gu');
    expect(html).toContain(gu['Missing exits and entries']);
    expect(html).toContain(gu['Register again']);
  });
});

describe('the month\'s sheet', () => {
  const screen = (data: MonthSheet | null = sheet()) => render(<TeamMonth />, (c) => { if (data) c.setQueryData(attendanceKeys.month(F, MONTH), data); });

  it('the totals, then one row per worker with days present and hours, then the total', () => {
    const html = screen();
    expect(html).toMatch(/Workers<\/p><p[^>]*>3<\/p>/);
    expect(html).toMatch(/Days present<\/p><p[^>]*>4<\/p>/);
    expect(html).toMatch(/Hours<\/p><p[^>]*>23 h 30 m<\/p>/);
    const rows = [...html.matchAll(/<a [^>]*data-worker="([a-z]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ id: m[1], html: m[2] }));
    expect(rows.map((r) => r.id)).toEqual(['gita', 'ravi', 'omar']);
    expect(rows[0].html).toContain('0 days present');
    expect(rows[0].html).toContain('>—</span>');                 // no hours known: a dash, never 0
    expect(rows[1].html).toContain('3 days present');
    expect(rows[1].html).toContain('1 day not complete');
    expect(rows[1].html).toContain('>17 h 30 m</span>');
    expect(rows[2].html).toContain('Left the factory');
    expect(html).toMatch(/data-total="true"[\s\S]*?>Total<\/p>[\s\S]*?4 days present[\s\S]*?>23 h 30 m<\/span>/);
  });

  it('each row opens that worker\'s month, the same month', () => {
    expect(hrefs(screen())).toEqual([`/attendance/workers/gita?month=${MONTH}`, `/attendance/workers/ravi?month=${MONTH}`, `/attendance/workers/omar?month=${MONTH}`]);
  });

  it('Download is there for a sheet with rows (on a computer), not for an empty one', () => {
    expect(screen()).toMatch(/<button(?![^>]*disabled="")[^>]*hidden sm:inline-flex[^>]*>[\s\S]*?Download<\/button>/);
    const empty = screen({ ...sheet(), rows: [], totals: { workers: 0, days_present: 0, minutes: 0, incomplete_days: 0 } });
    expect(empty).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Download<\/button>/);
    expect(empty).toContain('No workers yet.');
    expect(empty).not.toContain('data-total');
  });

  it('the month filter: this month, last month, or any of the last two years', () => {
    const html = render(<MonthFilter choice={{ kind: 'month', month: '2026-08' }} month="2026-08" onChoose={() => {}} now={new Date('2026-12-18T09:30:00Z')} />);
    expect(html).toMatch(/aria-current="date"/);
    expect(html).toContain('August 2026');
    expect(html.match(/<option /g)).toHaveLength(24);
    expect(html).toMatch(/<option value="2026-12"[^>]*>December 2026<\/option>/);
    expect(html).toMatch(/<option value="2025-01"/);
    expect(html).not.toMatch(/<option value="2027-01"/);
  });
});

describe('the small pieces', () => {
  it('a day\'s marks, each in its own colour', () => {
    const html = render(<MarkBadges marks={['in', 'exit_missing', 'entry_missing', 'by_hand', 'time_uncertain']} />);
    expect([...html.matchAll(/data-mark="([a-z_]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual([
      ['in', 'In now'], ['exit_missing', 'Exit missing'], ['entry_missing', 'Entry missing'], ['by_hand', 'By hand'], ['time_uncertain', 'Time not certain'],
    ]);
    expect(render(<MarkBadges marks={[]} />)).toBe('');
  });

  it('a page that could not load: the words given, and a way to try again', () => {
    const html = render(<LoadProblem error={new Error('x')} words="Could not load the month." onRetry={() => {}} />);
    expect(html).toContain('Could not load the month.');
    expect(html).toContain('Try again');
  });
});
