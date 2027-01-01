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
  NO_FILTER, PROFILE_OPTIONS, attendanceKeys, monthKeyAt, type AttendanceToday, type AttendanceWorkers, type DayRow, type Leave, type Leaves, type MonthSheet,
  type PresencePunch, type PunchEvent,
  type PunchReminder, type ShiftToday, type Stay, type TeamShift, type TeamWorker, type Terminal, type ToFix, type TodayRow, type TodayStatus,
  type WorkerDays, type WorkerFilter,
} from '@/lib/attendance';
import { dayKeyToDate, formatFullDate } from '@/lib/format';
import { LocaleProvider } from '@/lib/i18n/context';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';

// who is signed in: a factory's admin to start with (changes things, and manages its people)
const auth: { canWriteFactory: boolean; canManagePeople: boolean; isInternalStaff: boolean } = { canWriteFactory: true, canManagePeople: true, isInternalStaff: false };
const nav: { pathname: string; search: string } = { pathname: '/attendance', search: '' };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth, getClientCsrf: () => 'csrf' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
// the screen: a phone's (rows) unless a test says a computer's (tables; components/attendance-app on a computer)
const display = { computer: false };
vi.mock('@/lib/use-wide-screen', () => ({ useComputerScreen: () => display.computer, useWideScreen: () => display.computer }));
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ title, children }: { title: string; children: ReactNode }) => <div data-sheet={title}>{children}</div>,
}));

const { TeamProvider } = await import('@/components/attendance-app/team-context');
const { TeamAppShell } = await import('@/components/attendance-app/shell');
const { TeamToday, TodayWorkers } = await import('@/components/attendance-app/today');
const { AddWorkerSheet, AppRoleFields, ManageWorkerSheet, TeamWorkers, TerminalCard, WorkerLists } = await import('@/components/attendance-app/workers');
const { DetailsFields, DetailsLine, EditDetailsSheet } = await import('@/components/attendance-app/worker-details');
const { ReminderLine, ReminderSheet } = await import('@/components/attendance-app/reminder');
const { WorkHoursSheet } = await import('@/components/attendance-app/work-hours');
const { DayShiftBlock, DayShiftSheet } = await import('@/components/attendance-app/day-shift');
const { PresenceList, PresenceMarks, PunchAlertField } = await import('@/components/attendance-app/presence');
const { AddLeaveSheet, LeaveSheet, TeamLeaves } = await import('@/components/attendance-app/leaves');
const { RegisterFingerSheet, RegistrationProgress, RegistrationStart } = await import('@/components/attendance-app/register-finger');
const { CancelSheet, DaySheet, WorkerMonth } = await import('@/components/attendance-app/worker-month');
const { TeamToFix } = await import('@/components/attendance-app/to-fix');
const { TeamMonth } = await import('@/components/attendance-app/month');
const { AddEntrySheet, AssignPunchSheet, ChangeTimeSheet, CheckReviewSheet, ReasonSheet } = await import('@/components/attendance-app/correction-sheets');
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

// a day shift of twelve hours, 08:00 to 20:00, as the server works it out; and the same while a terminal waits for its update
const AT_12 = [['14:00'],
  ['12:00', '16:00'],
  ['11:00', '14:00', '17:00'],
  ['10:25', '12:50', '15:10', '17:35'],
  ['10:00', '12:00', '14:00', '16:00', '18:00'],
  ['09:45', '11:25', '13:10', '14:50', '16:35', '18:15'],
  ['09:30', '11:00', '12:30', '14:00', '15:30', '17:00', '18:30'],
  ['09:20', '10:40', '12:00', '13:20', '14:40', '16:00', '17:20', '18:40']];
const TWELVE = { times: AT_12.map((at, i) => ({ times: i + 1, at, ready: true })), now: { times: 1, at: AT_12[0] } };
const OLDER = { times: AT_12.map((at, i) => ({ times: i + 1, at, ready: i < 3 })), now: { times: 3, at: AT_12[2] } };
/** Inani's shifts: day 08:00 to 20:00, night 20:00 to 08:00. */
const SHIFTS: TeamShift[] = [
  { shift_id: 'A', name: 'Day Shift', start_hour: 8, end_hour: 20, duration_hours: 12, label: '08:00 – 20:00', by_day: true },
  { shift_id: 'B', name: 'Night Shift', start_hour: 20, end_hour: 8, duration_hours: 12, label: '20:00 – 08:00', by_day: false },
];
const dayShift = (over: Partial<ShiftToday> = {}): ShiftToday => ({
  shift_id: 'A', name: 'Day Shift', by_day: true, start_at: ist('2026-12-18', '08:00'), end_at: ist('2026-12-18', '20:00'), state: 'now', expected: 20, signed_in: 17, ...over,
});
const nightShift = (over: Partial<ShiftToday> = {}): ShiftToday => ({
  shift_id: 'B', name: 'Night Shift', by_day: false, start_at: ist('2026-12-17', '20:00'), end_at: ist('2026-12-18', '08:00'), state: 'ended', expected: 5, signed_in: 5, ...over,
});
/** What is written (the tags taken out): what a person reads, not what a screen reader is told. */
const textOf = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '');
/** The options of the list labelled `label`: [value, text, chosen]. */
const optionsOf = (html: string, label: string) => {
  const list = new RegExp(`<select[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</select>`).exec(html)?.[1] ?? '';
  return [...list.matchAll(/<option value="([^"]*)"( selected="")?>([^<]*)<\/option>/g)].map((m) => [m[1], m[3], Boolean(m[2])] as const);
};
const chosenOf = (html: string, label: string) => optionsOf(html, label).find((o) => o[2])?.[1] ?? null;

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
  auth.canManagePeople = false;
  try {
    return draw();
  } finally {
    auth.canWriteFactory = true;
    auth.canManagePeople = true;
  }
};
/** As one of our staff who only look: reads everything, changes nothing. */
const asStaff = (draw: () => string) => {
  auth.canWriteFactory = false;
  auth.canManagePeople = false;
  auth.isInternalStaff = true;
  try {
    return draw();
  } finally {
    auth.canWriteFactory = true;
    auth.canManagePeople = true;
    auth.isInternalStaff = false;
  }
};
/** As the factory's operator: changes things as an admin does, but does not add workers or mark them as left. */
const asOperator = (draw: () => string) => {
  auth.canManagePeople = false;
  try {
    return draw();
  } finally {
    auth.canManagePeople = true;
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

  const barOf = (html: string) => [...html.slice(html.indexOf('<nav aria-label="Main pages"')).matchAll(/<span class="max-w-full truncate px-1">([^<]+)<\/span>/g)].map((m) => m[1]);

  it('"Team" on top with the way home; five tabs below for an admin: Attendance, Workers, To fix, Month, Leaves', () => {
    const html = shell('/attendance');
    expect(html).toContain('>Team</p>');
    expect(hrefs(phone(html))).toEqual(['/', '/attendance', '/attendance/workers', '/attendance/to-fix', '/attendance/month', '/attendance/leaves']);
    expect(barOf(html)).toEqual(['Attendance', 'Workers', 'To fix', 'Month', 'Leaves']);
    expect(html).toContain('>page</p>');
  });

  it('Leaves is the admins\' and operators\' tab (and our staff\'s to read): a worker\'s bar has the four others', () => {
    expect(barOf(asOperator(() => shell('/attendance')))).toEqual(['Attendance', 'Workers', 'To fix', 'Month', 'Leaves']);
    expect(barOf(asStaff(() => shell('/attendance')))).toEqual(['Attendance', 'Workers', 'To fix', 'Month', 'Leaves']);
    const worker = asViewer(() => shell('/attendance'));
    expect(barOf(worker)).toEqual(['Attendance', 'Workers', 'To fix', 'Month']);
    expect(hrefs(phone(worker))).not.toContain('/attendance/leaves');
  });

  it.each([
    ['/attendance', 'Attendance'],
    ['/attendance/workers', 'Workers'],
    ['/attendance/workers/wkr-1', 'Workers'],   // a worker's month is under Workers
    ['/attendance/to-fix', 'To fix'],
    ['/attendance/month', 'Month'],
    ['/attendance/leaves', 'Leaves'],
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
    expect(hrefs(phone(html))).toEqual(['/factories/inani-marbles/apps', base, `${base}/workers`, `${base}/to-fix`, `${base}/month`, `${base}/leaves`]);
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
  /** The workers of today on their own: with a count picked, and a filter set. */
  const list = (data: AttendanceToday, picked: TodayStatus | null = null, filter: WorkerFilter = NO_FILTER, messages: Record<string, string> | null = null, locale?: 'en' | 'hi' | 'gu') =>
    render(<TodayWorkers today={data} picked={picked} onPick={() => {}} filter={filter} onFilter={() => {}} base="/attendance" />, () => {}, messages, locale);
  const rowsOf = (html: string) => [...html.matchAll(/<a [^>]*data-status="([a-z_]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ status: m[1], html: m[2] }));
  const namesOf = (html: string) => rowsOf(html).map((r) => /<p class="truncate font-medium text-foreground">([^<]+)</.exec(r.html)?.[1]);
  /** The four counts: which is shown, its number, its dot, its words. */
  const stripOf = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-status-pick="([a-z_]+)"[^>]*><span[^>]*>([^<]*)<\/span><span[^>]*><span class="h-2 w-2 shrink-0 rounded-full ([a-z0-9-]+)" aria-hidden="true"><\/span><span class="min-w-0 break-words">([^<]+)<\/span>/g)]
    .map((m) => ({ shown: m[1] === 'true', status: m[2], count: m[3], dot: m[4], label: m[5] }));
  /** A row's line of shift and department: its sun or moon, and the words written. */
  const detailOf = (rowHtml: string) => {
    const line = /<p class="[^"]*" data-details="true">([\s\S]*?)<\/p>/.exec(rowHtml)?.[1];
    return line === undefined ? null : [/data-shift-sign="([a-z]+)"/.exec(line)?.[1] ?? null, textOf(line)];
  };
  const only = (...statuses: TodayStatus[]) => today({ workers: today().workers.filter((w) => statuses.includes(w.status)) });

  it('what matters first: the sentence, each shift, then the workers one status at a time; what is still to set up comes last', () => {
    const html = screen(today({ shifts: [dayShift(), nightShift()], no_shift: 1 }));
    const order = ['1 of 4 workers are in', '>Shifts</h3>', 'data-workers-today', 'data-status-list', 'data-to-set-up'].map((mark) => html.indexOf(mark));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('one sentence first', () => {
    const html = screen();
    expect(html).toContain('1 of 4 workers are in');
    expect(html).toContain('1 exit is missing');
  });

  it('"42 of 50 workers are in", and who has not come when no exit is missing', () => {
    const html = screen(today({ counts: { total: 50, in: 42, left: 5, not_come: 3, exit_missing: 0 } }));
    expect(html).toContain('42 of 50 workers are in');
    expect(html).toContain('3 have not come');
  });

  it('not everybody at once (the owner, 2026-12-24): the four counts are buttons, and who has not come is listed first, nobody else', () => {
    const html = screen();
    expect(stripOf(html).map((s) => [s.status, s.count, s.label, s.shown])).toEqual([
      ['not_come', '1', 'Not come', true], ['in', '1', 'In now', false], ['left', '1', 'Left', false], ['exit_missing', '1', 'Exit missing', false],
    ]);
    expect(html).toContain('data-status-list="not_come"');
    expect(rowsOf(html).map((r) => r.status)).toEqual(['not_come']);
    expect(namesOf(html)).toEqual(['Amit']);
    expect(html).toMatch(/Workers<span[^>]*> · 4<\/span>/);
  });

  it('when everybody has come, the list starts with an exit that is missing; else with who is in; else with who has left', () => {
    expect(rowsOf(screen(only('in', 'left', 'exit_missing'))).map((r) => r.status)).toEqual(['exit_missing']);
    expect(rowsOf(screen(only('in', 'left'))).map((r) => r.status)).toEqual(['in']);
    expect(rowsOf(screen(only('left'))).map((r) => r.status)).toEqual(['left']);
  });

  it('a count that is picked lists its workers: what they did and when, today\'s hours, their marks; a dash where the hours are not known', () => {
    const inside = list(today(), 'in');
    expect(stripOf(inside).filter((s) => s.shown).map((s) => s.status)).toEqual(['in']);
    expect(namesOf(inside)).toEqual(['Ravi']);
    expect(rowsOf(inside)[0].html).toContain('In since 09:00 am');
    expect(rowsOf(inside)[0].html).toContain('>—</span>');            // still inside: no hours yet, never 0
    const missing = rowsOf(list(today(), 'exit_missing'));
    expect(missing).toHaveLength(1);
    expect(missing[0].html).toContain('In at 12:10 am, no exit');
    expect(missing[0].html).toContain('data-mark="time_uncertain"');
    expect(missing[0].html).not.toContain('data-mark="exit_missing"');   // the line already says it
    const gone = rowsOf(list(today(), 'left'));
    expect(gone).toHaveLength(1);
    expect(gone[0].html).toContain('09:05 am to 01:00 pm');
    expect(gone[0].html).toContain('>3 h 55 m</span>');
    expect(gone[0].html).toContain('>By hand</span>');
    for (const html of [inside, list(today(), 'left'), list(today(), 'exit_missing')]) expect(html).not.toMatch(/>0 m</);
  });

  it('who has not come: their name and the button that calls them; no time, no hours, not even a dash', () => {
    const html = list(today({ workers: [
      row({ worker_id: 'amit', name: 'Amit', status: 'not_come', in_at: null, phone: '9876543210' }),
      row({ worker_id: 'gita', name: 'Gita', status: 'not_come', in_at: null }),
    ] }));
    const [amit] = rowsOf(html);
    expect(amit.html).toContain('Amit');
    expect(amit.html).not.toContain('Not come');
    expect(amit.html).not.toContain('>—</span>');
    expect(html).toMatch(/<a href="tel:9876543210" aria-label="Call Amit"/);
    expect(html.match(/href="tel:/g)).toHaveLength(1);   // Gita's number is not known
    expect(html).not.toContain('data-plant-filter');
  });

  it('a count of nobody says so in plain words when it is picked', () => {
    expect(list(only('in'), 'not_come')).toContain('Everybody has come.');
    expect(list(only('left'), 'in')).toContain('Nobody is in now.');
    expect(list(only('in'), 'left')).toContain('Nobody has left yet.');
    expect(list(only('in'), 'exit_missing')).toContain('No exit is missing.');
    expect(list(only('in'), 'left')).not.toContain('data-status="');
  });

  it('"Not come" is red (the owner, 2026-12-24): its count while anybody has not come, and each such worker\'s dot', () => {
    const html = screen();
    expect(stripOf(html).map((s) => [s.status, s.dot])).toEqual([
      ['not_come', 'bg-red-500'], ['in', 'bg-emerald-500'], ['left', 'bg-gray-300'], ['exit_missing', 'bg-red-500'],
    ]);
    expect(html).toMatch(/data-status="not_come"[^>]*><span class="h-2\.5 w-2\.5 shrink-0 rounded-full bg-red-500"/);
    // everybody came, no exit missing: nothing to flag
    expect(stripOf(list(only('in', 'left'))).map((s) => [s.status, s.dot])).toEqual([
      ['not_come', 'bg-gray-300'], ['in', 'bg-emerald-500'], ['left', 'bg-gray-300'], ['exit_missing', 'bg-gray-300'],
    ]);
    expect(html).not.toContain('bg-amber-400');   // amber is gone from this screen
  });

  it('a tap on a worker opens their month; what is still to set up is a quiet line that leads to Workers', () => {
    const html = screen();
    expect(hrefs(html)).toEqual(['/attendance/workers/amit', '/attendance/workers']);
    expect(html).toContain('2 workers have no finger registered');
    expect(screen(today({ unregistered: 0 }))).not.toContain('no finger registered');
    expect(screen(today({ unregistered: 0 }))).not.toContain('data-to-set-up');
    expect(screen(today({ unregistered: 1 }))).toContain('1 worker has no finger registered');
  });

  it('a long list comes twenty at a time', () => {
    const many = today({ workers: Array.from({ length: 45 }, (_, i) => row({ worker_id: `w${i}`, name: `Worker ${i}`, status: 'not_come', in_at: null })) });
    const html = screen(many);
    expect(rowsOf(html)).toHaveLength(20);
    expect(html).toContain('Showing 20 of 45');
    expect(stripOf(html)[0]).toMatchObject({ status: 'not_come', count: '45' });
    expect(screen()).not.toContain('Showing ');   // a short one has no such line
  });

  describe('filters: one shift, one department (the owner, 2026-12-24)', () => {
    const data = today({
      shifts: [dayShift(), nightShift()],
      workers: [
        row({ worker_id: 'ravi', name: 'Ravi', status: 'in', department: 'Cutting', shift_id: 'A' }),
        row({ worker_id: 'sita', name: 'Sita', status: 'not_come', in_at: null, department: 'Gangsaw', shift_id: 'A' }),
        row({ worker_id: 'amit', name: 'Amit', status: 'not_come', in_at: null, department: 'Cutting', shift_id: 'B' }),
        row({ worker_id: 'nina', name: 'Nina', status: 'left', out_at: ist('2026-12-18', '13:00'), minutes: 240 }),   // no shift, no department
      ],
    });
    const chipsOf = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)"(?: aria-label="([^"]*)")? data-shift-filter="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)]
      .map((m) => ({ on: m[1] === 'true', name: m[2] ?? null, id: m[3], sign: /data-shift-sign="([a-z]+)"/.exec(m[4])?.[1] ?? null, words: textOf(m[4]) }));
    const counts = (html: string) => stripOf(html).map((s) => [s.status, s.count]);

    it('a button a shift, each its sun or moon with no name, and the departments in a list; everybody at first', () => {
      const html = list(data);
      expect(chipsOf(html)).toEqual([
        { on: true, name: null, id: '', sign: null, words: 'All' },
        { on: false, name: 'Day Shift', id: 'A', sign: 'sun', words: '' },
        { on: false, name: 'Night Shift', id: 'B', sign: 'moon', words: '' },
      ]);
      expect(optionsOf(html, 'Department').map((o) => o[1])).toEqual(['All departments', 'Cutting', 'Gangsaw']);
      expect(chosenOf(html, 'Department')).toBe('All departments');
      expect(counts(html)).toEqual([['not_come', '2'], ['in', '1'], ['left', '1'], ['exit_missing', '0']]);
      expect(namesOf(html)).toEqual(['Sita', 'Amit']);
    });

    it('one shift kept: the counts and the list are that shift\'s', () => {
      const html = list(data, null, { shift: 'A', department: '', role: '' });
      expect(chipsOf(html).filter((c) => c.on).map((c) => c.id)).toEqual(['A']);
      expect(counts(html)).toEqual([['not_come', '1'], ['in', '1'], ['left', '0'], ['exit_missing', '0']]);
      expect(namesOf(html)).toEqual(['Sita']);
      expect(html).toMatch(/Workers<span[^>]*> · 2<\/span>/);
    });

    it('one department kept; a shift and a department together', () => {
      const cutting = list(data, null, { shift: '', department: 'Cutting', role: '' });
      expect(chosenOf(cutting, 'Department')).toBe('Cutting');
      expect(counts(cutting)).toEqual([['not_come', '1'], ['in', '1'], ['left', '0'], ['exit_missing', '0']]);
      expect(namesOf(cutting)).toEqual(['Amit']);
      const nightCutting = list(data, 'in', { shift: 'B', department: 'Cutting', role: '' });
      expect(counts(nightCutting)).toEqual([['not_come', '1'], ['in', '0'], ['left', '0'], ['exit_missing', '0']]);
      expect(nightCutting).toContain('Nobody is in now.');
    });

    it('a filter nobody of the list fits any more is dropped: everybody again, never an empty list with no way back', () => {
      const html = list(data, null, { shift: 'Z', department: 'Dispatch', role: 'Pilot' });
      expect(chipsOf(html).filter((c) => c.on).map((c) => c.id)).toEqual(['']);
      expect(chosenOf(html, 'Department')).toBe('All departments');
      expect(namesOf(html)).toEqual(['Sita', 'Amit']);
    });

    it('nothing to choose between, nothing drawn: no filters while nobody has a shift or a department', () => {
      expect(list(today())).not.toContain('data-worker-filters');
      const departmentsOnly = list(today({ workers: [row({ department: 'Cutting' })] }));
      expect(departmentsOnly).toContain('data-department-filter');
      expect(departmentsOnly).not.toContain('data-shift-filter');
      const shiftsOnly = list(today({ shifts: [dayShift(), nightShift()], workers: [row({ shift_id: 'B' })] }));
      expect(chipsOf(shiftsOnly).map((c) => c.id)).toEqual(['', 'B']);   // only a shift somebody of the list is on
      expect(shiftsOnly).not.toContain('data-department-filter');
      // one role for everybody is nothing to choose between; two are
      expect(list(today())).not.toContain('data-role-filter');
      const twoRoles = list(today({ workers: [row({ role: 'Helper' }), row({ worker_id: 'sita', name: 'Sita', role: 'Accountant', status: 'not_come', in_at: null })] }));
      expect(optionsOf(twoRoles, 'Role').map((o) => o[1])).toEqual(['All roles', 'Accountant', 'Helper']);
    });

    it('a role kept: the counts and the list are its workers\'', () => {
      const data = today({ workers: [row({ role: 'Helper' }), row({ worker_id: 'sita', name: 'Sita', role: 'Accountant', status: 'not_come', in_at: null })] });
      const html = list(data, null, { shift: '', department: '', role: 'Accountant' });
      expect(chosenOf(html, 'Role')).toBe('Accountant');
      expect(counts(html)).toEqual([['not_come', '1'], ['in', '0'], ['left', '0'], ['exit_missing', '0']]);
      expect(namesOf(html)).toEqual(['Sita']);
    });

    it('two shifts by day: a sun would not say which, so each of those says its name too', () => {
      const three = [
        dayShift({ shift_id: 'M', name: 'Morning' }), dayShift({ shift_id: 'E', name: 'Afternoon' }), nightShift({ shift_id: 'N', name: 'Night' }),
      ];
      const html = list(today({ shifts: three, workers: [row({ shift_id: 'M' }), row({ worker_id: 'b', shift_id: 'E' }), row({ worker_id: 'c', shift_id: 'N' })] }), 'in');
      expect(chipsOf(html).map((c) => [c.id, c.sign, c.words])).toEqual([['', null, 'All'], ['M', 'sun', 'Morning'], ['E', 'sun', 'Afternoon'], ['N', 'moon', '']]);
      expect(rowsOf(html).map((r) => detailOf(r.html))).toEqual([['sun', 'Morning'], ['sun', 'Afternoon'], ['moon', '']]);
    });

    it('in Hindi: "सभी", "सभी विभाग"; the factory\'s own departments as typed', () => {
      const html = list(data, null, NO_FILTER, hi);
      expect(chipsOf(html)[0].words).toBe('सभी');
      expect(chipsOf(html)[1].name).toBe('दिन की शिफ्ट');
      expect(optionsOf(html, hi.Department).map((o) => o[1])).toEqual(['सभी विभाग', 'Cutting', 'Gangsaw']);
    });
  });

  describe('each shift: how many of its workers were expected, how many signed in', () => {
    const shiftRows = (html: string) => [...html.matchAll(/<div class="[^"]*" data-shift="([^"]+)" data-shift-state="([a-z]+)">([\s\S]*?)<\/div><\/div>/g)]
      .map((m) => ({ id: m[1], state: m[2], html: m[3] }));
    const whenOf = (rowHtml: string) => /data-shift-when="true">([^<]*)</.exec(rowHtml)?.[1] ?? null;

    it('one row a shift: its name, whether it runs now, and the two figures; not its hours, which are the same every day', () => {
      const html = screen(today({ shifts: [dayShift(), nightShift({ start_at: ist('2026-12-18', '20:00'), end_at: ist('2026-12-19', '08:00'), state: 'starting' })], no_shift: 0 }));
      expect(html).toMatch(/<h3[^>]*>Shifts<\/h3>/);
      const rows = shiftRows(html);
      expect(rows.map((r) => [r.id, r.state])).toEqual([['A', 'now'], ['B', 'starting']]);
      expect(rows[0].html).toContain('>Day Shift</span>');
      expect(rows[0].html).toMatch(/bg-emerald-50[^>]*>Now<\/span>/);
      expect(whenOf(rows[0].html)).toBeNull();
      expect(rows[0].html).not.toContain('08:00');
      expect(rows[0].html).toMatch(/data-figure="expected">Expected: 20<\/span>/);
      expect(rows[0].html).toMatch(/data-figure="signed-in">Signed in: 17<\/span>/);
      expect(rows[1].html).toContain('>Night Shift</span>');
      expect(rows[1].html).toMatch(/Expected: 5<\/span>/);
      expect(rows[1].html).toMatch(/Signed in: 5<\/span>/);
    });

    it('a third figure, "Extra", only when somebody came for the shift who was not planned on it; never for none', () => {
      const figures = (rowHtml: string) => [...rowHtml.matchAll(/data-figure="([a-z-]+)">([^<]*)<\/span>/g)].map((m) => [m[1], m[2]]);
      const rows = shiftRows(screen(today({ shifts: [dayShift({ expected: 7, signed_in: 5, extra: 1 }), nightShift({ extra: 0 })] })));
      expect(figures(rows[0].html)).toEqual([['expected', 'Expected: 7'], ['signed-in', 'Signed in: 5'], ['extra', 'Extra: 1']]);
      expect(figures(rows[1].html)).toEqual([['expected', 'Expected: 5'], ['signed-in', 'Signed in: 5']]);
      // a server from before this says nothing of extras: two figures, as before
      expect(figures(shiftRows(screen(today({ shifts: [dayShift()] })))[0].html).map((f) => f[0])).toEqual(['expected', 'signed-in']);
      const hindi = shiftRows(render(<TeamToday />, (c) => c.setQueryData(attendanceKeys.today(F), today({ shifts: [dayShift({ extra: 2 })] })), hi));
      expect(figures(hindi[0].html).map((f) => f[1])).toEqual(['आने थे: 20', 'आए: 17', 'और आए: 2']);
      const gujarati = shiftRows(render(<TeamToday />, (c) => c.setQueryData(attendanceKeys.today(F), today({ shifts: [dayShift({ extra: 2 })] })), gu, 'gu'));
      expect(figures(gujarati[0].html).map((f) => f[1])).toEqual(['આવવાના હતા: 20', 'આવ્યા: 17', 'બીજા આવ્યા: 2']);
    });

    it('a shift that began yesterday evening is written with its day and hours (the owner: a list of mixed days shows each one\'s)', () => {
      const rows = shiftRows(screen(today({ shifts: [dayShift(), nightShift()] })));
      expect(rows[1].html).toMatch(/>Ended<\/span>/);
      expect(whenOf(rows[1].html)).toBe('17 Dec, 08:00 pm to 08:00 am');
      expect(whenOf(rows[0].html)).toBeNull();   // today's own needs no date
      // after midnight the night shift that runs began the day before
      const night = screen(today({ day: '2026-12-19', shifts: [nightShift({ state: 'now', start_at: ist('2026-12-18', '20:00'), end_at: ist('2026-12-19', '08:00') })] }));
      expect(whenOf(shiftRows(night)[0].html)).toBe('18 Dec, 08:00 pm to 08:00 am');
      expect(shiftRows(night)[0].html).toMatch(/>Now<\/span>/);
    });

    it('a shift about to start says when, with whoever has come for it already', () => {
      const html = screen(today({ shifts: [dayShift(), nightShift({ state: 'starting', start_at: ist('2026-12-18', '20:00'), end_at: ist('2026-12-19', '08:00'), signed_in: 2 })] }));
      const row = shiftRows(html)[1];
      expect(row.html).toMatch(/bg-sky-50[^>]*>Starting soon<\/span>/);
      expect(whenOf(row.html)).toBe('Starts at 08:00 pm');
      expect(row.html).toMatch(/Signed in: 2<\/span>/);
    });

    it('a day shift has a sun and a night shift a moon (the owner, 2026-12-24): as the server says, by its hours, whatever it is called', () => {
      const icons = (html: string) => shiftRows(html).map((r) => [/data-shift-icon="([a-z]+)"/.exec(r.html)?.[1], /class="lucide lucide-([a-z]+) /.exec(r.html)?.[1]]);
      expect(icons(screen(today({ shifts: [dayShift(), nightShift()] })))).toEqual([['sun', 'sun'], ['moon', 'moon']]);
      // named the other way round: the hours decide
      const renamed = [dayShift({ name: 'Night Shift' }), nightShift({ name: 'Day Shift' })];
      expect(icons(screen(today({ shifts: renamed })))).toEqual([['sun', 'sun'], ['moon', 'moon']]);
      // the sun is amber, the moon indigo, each in a soft circle; no status dot beside them
      const rows = shiftRows(screen(today({ shifts: [dayShift({ expected: 20, signed_in: 17 }), nightShift()] })));
      expect(rows[0].html).toMatch(/<span class="[^"]*bg-amber-50 text-amber-500" data-shift-icon="sun" aria-hidden="true">/);
      expect(rows[1].html).toMatch(/<span class="[^"]*bg-indigo-50 text-indigo-500" data-shift-icon="moon" aria-hidden="true">/);
      for (const row of rows) expect(row.html).not.toMatch(/h-2\.5 w-2\.5/);
    });

    it('workers on no shift are a quiet line at the end that leads to Workers, where a shift is given', () => {
      const html = screen(today({ shifts: [dayShift(), nightShift()], no_shift: 3, unregistered: 0 }));
      expect(html).toMatch(/<a (?=[^>]*href="\/attendance\/workers")(?=[^>]*data-shifts="some-on-none")[^>]*><span>3 workers are on no shift<\/span>/);
      expect(html.indexOf('data-shifts="some-on-none"')).toBeGreaterThan(html.indexOf('data-status-list'));
      expect(screen(today({ shifts: [dayShift()], no_shift: 1 }))).toContain('1 worker is on no shift');
      expect(screen(today({ shifts: [dayShift()], no_shift: 0 }))).not.toContain('on no shift');
    });

    it('while nobody is on a shift: one line that says where shifts are given, no rows of nobody', () => {
      const html = screen(today({ shifts: [dayShift({ expected: 0, signed_in: 0 }), nightShift({ expected: 0, signed_in: 0 })], no_shift: 4 }));
      expect(html).toContain('No worker is on a shift yet');
      expect(html).toContain('Give each worker a shift under Workers.');
      expect(html).toMatch(/<a (?=[^>]*href="\/attendance\/workers")(?=[^>]*data-shifts="none")[^>]*>/);
      expect(shiftRows(html)).toEqual([]);
      expect(html).not.toMatch(/<h3[^>]*>Shifts<\/h3>/);
    });

    it('nothing of shifts from a server that does not send them, or where nobody can punch yet', () => {
      for (const html of [screen(), screen(today({ shifts: [] })), screen(today({ shifts: [dayShift({ expected: 0, signed_in: 0 })], no_shift: 0 }))]) {
        expect(html).not.toMatch(/<h3[^>]*>Shifts<\/h3>/);
        expect(html).not.toContain('data-shift=');
        expect(html).not.toContain('on a shift yet');
      }
    });

    it('below the list of shifts a shift is never called by its name: a worker\'s row has its sun or moon, then the department (the owner, 2026-12-24)', () => {
      const html = list(today({
        shifts: [dayShift(), nightShift()],
        workers: [
          row({ role: 'Machine Operator', department: 'Cutting', shift_id: 'A' }),
          row({ worker_id: 'amit', name: 'Amit', shift_id: 'B' }),
          row({ worker_id: 'sita', name: 'Sita', department: 'Gangsaw' }),
          row({ worker_id: 'nina', name: 'Nina', shift_id: 'Z' }),          // a shift the factory does not have
        ],
      }), 'in');
      expect(rowsOf(html).map((r) => detailOf(r.html))).toEqual([['sun', 'Cutting'], ['moon', ''], [null, 'Gangsaw'], null]);
      const visible = textOf(html.slice(html.indexOf('data-status-list')));
      expect(visible).not.toContain('Day Shift');
      expect(visible).not.toContain('Night Shift');
      expect(html).toContain('role="img" aria-label="Day Shift"');   // said to a screen reader, not written
      expect(visible).not.toContain('Machine Operator');              // the profile is on the Workers tab
    });

    it('a long department goes on to a second line of its row; it is never cut short', () => {
      const html = list(today({ shifts: [dayShift()], workers: [row({ department: 'Polishing and finishing line number 2', shift_id: 'A' })] }), 'in');
      const line = /<p class="([^"]*)" data-details="true">/.exec(html)?.[1] ?? '';
      expect(line).toContain('break-words');
      expect(line).not.toContain('truncate');
      expect(detailOf(rowsOf(html)[0].html)).toEqual(['sun', 'Polishing and finishing line number 2']);
    });

    it('a shift\'s long name wraps inside its row; nothing is cut and nothing leaves the card', () => {
      const html = screen(today({ shifts: [dayShift({ name: 'General shift of the gangsaw and block cutting departments' })] }));
      expect(html).toMatch(/<span class="min-w-0 break-words">General shift of the gangsaw and block cutting departments<\/span>/);
      expect(shiftRows(html)[0].html).not.toContain('truncate');
    });

    it('in Hindi and Gujarati', () => {
      const data = today({ shifts: [dayShift(), nightShift()], no_shift: 2 });
      const hindi = screen(data, hi);
      expect(hindi).toContain('>शिफ्टें</h3>');
      expect(hindi).toContain('>दिन की शिफ्ट</span>');
      expect(hindi).toContain('आने थे: 20');
      expect(hindi).toContain('आए: 17');
      expect(hindi).toContain('>अभी</span>');
      expect(hindi).toContain('ख़त्म हुई');
      expect(hindi).toContain('2 कारीगरों की शिफ्ट तय नहीं');
      const gujarati = screen(data, gu, 'gu');
      expect(gujarati).toContain('આવવાના હતા: 20');
      expect(gujarati).toContain('આવ્યા: 17');
      expect(gujarati).toContain('2 કારીગરોની શિફ્ટ નક્કી નથી');
      const starting = today({ shifts: [nightShift({ state: 'starting', start_at: ist('2026-12-18', '20:00'), end_at: ist('2026-12-19', '08:00') })] });
      expect(screen(starting, hi)).toContain('08:00 pm पर शुरू होगी');
      expect(screen(starting, gu, 'gu')).toContain('08:00 PM વાગ્યે શરૂ થશે');
      const empty = today({ shifts: [dayShift({ expected: 0, signed_in: 0 })], no_shift: 4 });
      expect(screen(empty, hi)).toContain(hi['No worker is on a shift yet']);
      expect(screen(empty, gu, 'gu')).toContain(gu['No worker is on a shift yet']);
    });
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
    expect(noTerminal).not.toContain('data-status-pick');
    expect(noTerminal).toContain('12 workers have no finger registered');
    const nobody = screen(today({ counts: none, workers: [], unregistered: 12 }));
    expect(nobody).toContain('No worker has a finger registered yet');
  });

  it('before the answer is here: the page in the shape of what follows', () => {
    expect(screen(null)).toContain('animate-pulse');
    expect(screen(null)).toContain('aria-busy="true"');
    expect(render(<TodaySkeleton />)).toContain('animate-pulse');
    expect(render(<TodaySkeleton />)).toContain('grid-cols-4');   // the four counts in a row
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
    expect(list(only('in'), 'not_come', NO_FILTER, hi)).toContain(hi['Everybody has come.']);
    const gujarati = screen(today(), gu, 'gu');
    expect(gujarati).toContain(gu['Exit missing']);
    expect(gujarati).toContain('4 માંથી 1 કારીગર અંદર છે');
    expect(list(only('in'), 'left', NO_FILTER, gu, 'gu')).toContain(gu['Nobody has left yet.']);
  });
});

describe('Workers', () => {
  const screen = (data: AttendanceWorkers | null = workers(), messages: Record<string, string> | null = null) =>
    render(<TeamWorkers />, (c) => { if (data) c.setQueryData(attendanceKeys.workers(F), data); }, messages);
  const noop = () => {};
  /** The lists on their own, with a filter set ({ everyone: true }: "All", with those who left). */
  const lists = (data: AttendanceWorkers, filter: WorkerFilter = NO_FILTER, messages: Record<string, string> | null = null) =>
    render(<WorkerLists data={data} base="/attendance" filter={filter} onFilter={noop} onAdd={noop} canManage />, () => {}, messages);
  const ALL: WorkerFilter = { ...NO_FILTER, everyone: true };
  const rowsOf = (html: string) => [...html.matchAll(/<div class="[^"]*" data-worker="([a-z0-9]+)">([\s\S]*?)<\/a>/g)].map((m) => ({ id: m[1], html: m[2] }));
  /** A row's line of details: its sun or moon, and the words written. */
  const detailOf = (rowHtml: string) => {
    const line = /<p class="[^"]*" data-details="true">([\s\S]*?)<\/p>/.exec(rowHtml)?.[1];
    return line === undefined ? null : [/data-shift-sign="([a-z]+)"/.exec(line)?.[1] ?? null, textOf(line)];
  };

  it('a worker with a phone number has a button that calls them; one without has none (the owner, 2026-12-20)', () => {
    const html = screen(workers({ workers: [worker({ worker_id: 'gita', name: 'Gita', phone: '+91 98765 43210' }), worker({ worker_id: 'ravi', name: 'Ravi', phone: null })] }));
    expect(html).toMatch(/<a href="tel:\+919876543210" aria-label="Call Gita"/);
    expect(html.match(/href="tel:/g)).toHaveLength(1);
    expect(html).not.toContain('Call Ravi');
  });

  it('only what matters on a row (the owner, 2026-12-24): of a worker\'s fingers, in words only one being removed; nothing while all is well', () => {
    const html = screen();
    const rows = rowsOf(html);
    expect(rows.map((r) => r.id)).toEqual(['gita', 'ravi', 'sita']);
    // none registered: the struck fingerprint alone, no words besides (the owner: "no more need to show no finger registered?")
    expect(rows[0].html).not.toContain('data-finger-note');
    expect(textOf(rows[0].html)).not.toContain('No finger registered');
    expect(rows[1].html).not.toContain('data-finger-note');      // a finger registered: the green fingerprint says it
    expect(rows[1].html).toContain('E-7');
    expect(rows[2].html).toMatch(/data-finger-note="removing">1 being removed</);
    expect(html).toMatch(/Workers<span[^>]*> · 3<\/span>/);
    // the fingerprint (the owner, 2026-12-24: "use symbol of finger, implying it is registered or not"): green once a
    // finger is registered, struck through in amber while none is; said to a screen reader
    const marks = rows.map((r) => [/data-finger-mark="([a-z]+)"/.exec(r.html)?.[1] ?? null, /role="img" aria-label="([^"]+)"/.exec(r.html)?.[1] ?? null]);
    expect(marks).toEqual([['none', 'No finger registered'], ['registered', 'Finger registered'], ['registered', 'Finger registered']]);
    expect(rows[0].html).toMatch(/text-amber-500/);
    expect(rows[1].html).toMatch(/text-emerald-600/);
    expect(rows.some((r) => /bg-amber-400|bg-emerald-500/.test(r.html))).toBe(false);     // no coloured dot on a row any more
  });

  it('"All | Active": the list opens on those who work here; "All" adds those who left, greyed, after the others', () => {
    const html = screen();
    expect(html).toMatch(/<button type="button" aria-pressed="false" data-shift-filter="" data-who="all"[^>]*>All<\/button>/);
    expect(html).toMatch(/<button type="button" aria-pressed="true" data-who="active"[^>]*>Active<\/button>/);
    expect(html).not.toContain('data-worker="omar"');
    expect(html).not.toContain('data-left-list');              // no folded line any more
    const all = lists(workers(), ALL);
    expect(all).toMatch(/aria-pressed="true" data-shift-filter="" data-who="all"/);
    expect(rowsOf(all).map((r) => r.id)).toEqual(['gita', 'ravi', 'sita', 'omar']);
    expect(all).toMatch(/opacity-60[^>]*data-worker="omar"/);
    expect(all).toMatch(/Workers<span[^>]*> · 4<\/span>/);
    // one who left keeps the grey dot, has no fingerprint, and is not managed from here
    const omar = rowsOf(all).find((r) => r.id === 'omar');
    expect(omar?.html).toMatch(/rounded-full bg-gray-300/);
    expect(omar?.html).not.toContain('data-finger-mark');
    expect(all).not.toContain('>Manage</button>');   // nobody's row has one: their page's Manage tab does it
  });

  it('a shift with "All": those who work here on that shift (a shift is nobody\'s who left)', () => {
    const data = workers({ shifts: SHIFTS, workers: [worker({ shift_id: 'A' }), worker({ worker_id: 'omar', name: 'Omar', status: 'left', shift_id: 'A' })] });
    const html = lists(data, { ...ALL, shift: 'A' });
    expect(rowsOf(html).map((r) => r.id)).toEqual(['ravi']);
    expect(html).toMatch(/aria-pressed="false" data-shift-filter="" data-who="all"/);
    expect(html).toMatch(/aria-pressed="false" data-who="active"/);
  });

  it('the role filter beside the department\'s: each role of the list once; one chosen keeps those who have it', () => {
    const data = workers({
      workers: [
        worker({ worker_id: 'gita', name: 'Gita', role: 'Accountant', department: 'Office' }), worker({ role: 'Machine Operator', department: 'Cutting' }),
        worker({ worker_id: 'sita', name: 'Sita', role: 'machine operator', department: 'Cutting' }),
      ],
    });
    const html = lists(data);
    expect(optionsOf(html, 'Role').map((o) => o[1])).toEqual(['All roles', 'Accountant', 'Machine Operator']);
    expect(chosenOf(html, 'Role')).toBe('All roles');
    const operators = lists(data, { ...NO_FILTER, role: 'Machine Operator' });
    expect(chosenOf(operators, 'Role')).toBe('Machine Operator');
    expect(rowsOf(operators).map((r) => r.id)).toEqual(['ravi', 'sita']);   // the same word in other letters' case
    expect(lists(data, { ...NO_FILTER, role: 'Pilot' })).toMatch(/Workers<span[^>]*> · 3<\/span>/);   // a role nobody has: everybody
    // in Hindi
    const hindi = lists(data, NO_FILTER, hi);
    expect(optionsOf(hindi, 'भूमिका')[0][1]).toBe('सभी भूमिकाएँ');
    expect(hindi).toContain('>चालू</button>');
  });

  it('a tap on a worker opens their month', () => {
    expect(hrefs(screen())).toEqual(['/attendance/workers/gita', '/attendance/workers/ravi', '/attendance/workers/sita']);
    expect(hrefs(lists(workers(), ALL))).toEqual(['/attendance/workers/gita', '/attendance/workers/ravi', '/attendance/workers/sita', '/attendance/workers/omar']);
  });

  it('an admin adds a worker; a row has no Manage button: the worker\'s own page manages them (the owner, 2026-12-25: "why manage button here is needed when we already have manage inside")', () => {
    const admin = screen();
    expect(admin).toContain('Add a worker');
    expect(admin).not.toContain('>Manage<');
    expect(admin).not.toContain('role="dialog"');
    expect(hrefs(admin)).toEqual(['/attendance/workers/gita', '/attendance/workers/ravi', '/attendance/workers/sita']);   // each row opens the worker's page
    const viewer = asViewer(() => screen());
    expect(viewer).not.toContain('Add a worker');
    expect(viewer).not.toContain('>Manage<');
    expect(viewer).toContain('Ravi');
  });

  it('the factory\'s operator has no way to add a worker', () => {
    const operator = asOperator(() => screen());
    expect(operator).not.toContain('Add a worker');
    expect(operator).not.toContain('>Manage<');
  });

  it('a long list comes twenty at a time', () => {
    const many = workers({ workers: Array.from({ length: 30 }, (_, i) => worker({ worker_id: `w${i}`, name: `Worker ${i}` })) });
    const html = screen(many);
    expect(rowsOf(html)).toHaveLength(20);
    expect(html).toContain('Showing 20 of 30');
    expect(html).toMatch(/Workers<span[^>]*> · 30<\/span>/);
    expect(screen()).not.toContain('Showing ');
  });

  describe('each worker\'s shift, profile and department', () => {
    const team = (over: Partial<AttendanceWorkers> = {}) => workers({
      shifts: SHIFTS, profiles: ['Accountant', 'Block Cutter', 'Machine Operator'], departments: ['Cutting', 'Gangsaw'],
      workers: [
        worker({ role: 'Machine Operator', department: 'Cutting', shift_id: 'A' }),
        worker({ worker_id: 'sita', name: 'Sita', role: 'Accountant', department: null, shift_id: 'B' }),
        worker({ worker_id: 'gita', name: 'Gita', role: 'Block Cutter', department: 'Gangsaw', shift_id: 'Z' }),   // a shift that is gone
      ],
      ...over,
    });
    const ravi = team().workers[0];
    const detailRows = (html: string) => [...html.matchAll(/<dt[^>]*>([^<]*)<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [m[1], /data-shift-sign="([a-z]+)"/.exec(m[2])?.[1] ?? null, textOf(m[2])]);
    const choices = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)"(?: aria-label="([^"]*)")? data-shift-choice="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)]
      .map((m) => ({ on: m[1] === 'true', name: m[2] ?? null, id: m[3], sign: /data-shift-sign="([a-z]+)"/.exec(m[4])?.[1] ?? null, words: textOf(m[4]) }));

    it('each row: the shift\'s sun or moon first, then the profile and the department; the shift is not named (the owner, 2026-12-24)', () => {
      const html = screen(team());
      expect(rowsOf(html).map((r) => [r.id, detailOf(r.html)])).toEqual([
        ['ravi', ['sun', 'Machine Operator · Cutting']],
        ['sita', ['moon', 'Accountant']],
        ['gita', [null, 'Block Cutter · Gangsaw']],   // its shift is not one of the factory's: no sun, no moon
      ]);
      const visible = textOf(html);
      expect(visible).not.toContain('Day Shift');
      expect(visible).not.toContain('Night Shift');
      // a server that does not send the shifts yet: the profile is still there, as it always was
      expect(detailOf(rowsOf(screen(workers()))[1].html)).toEqual([null, 'operator']);
    });

    it('the line is never cut short: a long one goes on to a second line', () => {
      const html = render(<DetailsLine worker={{ role: 'Maintenance Technician', department: 'Polishing and finishing line number 2', shift_id: 'A' }} shifts={SHIFTS} />);
      expect(textOf(html)).toBe('Maintenance Technician · Polishing and finishing line number 2');
      expect(html).toContain('data-shift-sign="sun"');
      expect(html).toContain('break-words');
      expect(html).not.toContain('truncate');
    });

    it('two shifts by day: a sun would not say which, so those two are named beside it; a server that does not say which is by day gets the name', () => {
      const three: TeamShift[] = [
        { shift_id: 'M', name: 'Morning', label: '06:00 – 14:00', by_day: true }, { shift_id: 'E', name: 'Afternoon', label: '14:00 – 22:00', by_day: true },
        { shift_id: 'N', name: 'Night', label: '22:00 – 06:00', by_day: false },
      ];
      const line = (shiftId: string, shifts: TeamShift[] = three) => {
        const html = render(<DetailsLine worker={{ role: 'Helper', shift_id: shiftId }} shifts={shifts} />);
        return [/data-shift-sign="([a-z]+)"/.exec(html)?.[1] ?? null, textOf(html)];
      };
      expect(line('M')).toEqual(['sun', 'Morning · Helper']);
      expect(line('E')).toEqual(['sun', 'Afternoon · Helper']);
      expect(line('N')).toEqual(['moon', 'Helper']);
      const old: TeamShift[] = [{ shift_id: 'A', name: 'Day Shift', label: '08:00 – 20:00' }, { shift_id: 'B', name: 'Night Shift', label: '20:00 – 08:00' }];
      expect(line('B', old)).toEqual([null, 'Night Shift · Helper']);
    });

    it('the admin\'s sheet of a worker opens on their details, with the way to change them; the shift is its sun or moon', () => {
      const html = render(<ManageWorkerSheet worker={ravi} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />);
      const block = html.slice(html.indexOf('data-details-block'), html.indexOf('>Fingers<'));
      expect(block).toContain('>Details</p>');
      expect(block).toMatch(/<button[^>]*>Edit<\/button>/);
      expect(detailRows(block)).toEqual([['Profile', null, 'Machine Operator'], ['Department', null, 'Cutting'], ['Shift', 'sun', '']]);
      expect(block).toContain('aria-label="Day Shift"');   // said to a screen reader, not written
      const bare = render(<ManageWorkerSheet worker={team().workers[2]} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />);
      expect(detailRows(bare)).toEqual([['Profile', null, 'Block Cutter'], ['Department', null, 'Gangsaw'], ['Shift', null, 'Not set']]);
    });

    it('changing them: each list holds what the factory uses, with the worker\'s own chosen; a shift is one tap on its sun or moon', () => {
      const html = render(<EditDetailsSheet worker={ravi} shifts={SHIFTS} profiles={team().profiles} departments={team().departments} onClose={noop} />);
      expect(html).toContain('data-sheet="Details of Ravi"');
      // the usual profiles, then the factory's own, then the way to type another
      expect(optionsOf(html, 'Profile').map((o) => o[1])).toEqual([...PROFILE_OPTIONS, 'Block Cutter', 'Add a new one…']);
      expect(chosenOf(html, 'Profile')).toBe('Machine Operator');
      expect(optionsOf(html, 'Department').map((o) => o[1])).toEqual(['No department', 'Cutting', 'Gangsaw', 'Add a new one…']);
      expect(chosenOf(html, 'Department')).toBe('Cutting');
      // a button a shift: its sun or moon and its hours, no name written; "No shift" after them
      expect(choices(html)).toEqual([
        { on: true, name: 'Day Shift (08:00 – 20:00)', id: 'A', sign: 'sun', words: '08:00 – 20:00' },
        { on: false, name: 'Night Shift (20:00 – 08:00)', id: 'B', sign: 'moon', words: '20:00 – 08:00' },
        { on: false, name: null, id: '', sign: null, words: 'No shift' },
      ]);
      expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Save<\/button>/);
      expect(html).not.toContain('aria-label="New profile"');   // no line to type until "Add a new one…" is chosen
    });

    it('a worker with none of them: no department, no shift, and their profile as saved even when nobody else has it', () => {
      const odd = worker({ worker_id: 'om', name: 'Om', role: 'Crane Driver', department: null, shift_id: 'Z' });
      const html = render(<EditDetailsSheet worker={odd} shifts={SHIFTS} profiles={['Accountant']} departments={['Cutting']} onClose={noop} />);
      expect(chosenOf(html, 'Profile')).toBe('Crane Driver');
      expect(optionsOf(html, 'Profile').map((o) => o[1])).toEqual([...PROFILE_OPTIONS, 'Crane Driver', 'Add a new one…']);
      expect(chosenOf(html, 'Department')).toBe('No department');
      expect(choices(html).filter((c) => c.on).map((c) => c.words)).toEqual(['No shift']);   // the shift it had is not one of the factory's
    });

    it('a factory with no department yet types its first one; with no shifts sent, no shift is asked', () => {
      const html = render(<DetailsFields form={{ role: 'Manager', department: '', shift_id: '' }} onChange={noop} shifts={undefined} profiles={undefined} departments={[]} />);
      expect(html).toMatch(/<input[^>]*aria-label="New department"[^>]*placeholder="New department"[^>]*maxLength="40"/);
      expect(html).not.toContain('aria-label="Department"');
      expect(html).not.toContain('data-shift-choice');
      expect(chosenOf(html, 'Profile')).toBe('Manager');
    });

    it('a server that does not say which shifts are by day: the shifts to choose from are named, as before', () => {
      const old: TeamShift[] = SHIFTS.map((shift) => ({ shift_id: shift.shift_id, name: shift.name, label: shift.label }));
      const html = render(<DetailsFields form={{ role: 'Manager', department: '', shift_id: 'B' }} onChange={noop} shifts={old} profiles={undefined} departments={undefined} />);
      expect(choices(html).map((c) => [c.on, c.sign, c.words])).toEqual([[false, null, 'Day Shift (08:00 – 20:00)'], [true, null, 'Night Shift (20:00 – 08:00)'], [false, null, 'No shift']]);
    });

    it('adding a worker asks the three with the rest: the first usual profile chosen, no department, no shift', () => {
      const html = render(<AddWorkerSheet here={team()} onClose={noop} />);
      expect(html).toContain('data-sheet="Add a worker"');
      expect(chosenOf(html, 'Profile')).toBe('Machine Operator');
      expect(chosenOf(html, 'Department')).toBe('No department');
      expect(choices(html).map((c) => [c.id, c.on])).toEqual([['A', false], ['B', false], ['', true]]);
      expect(html).not.toContain('Weaver');   // no trade of one industry among the usual profiles
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add a worker<\/button>/);   // no name yet
    });

    it('filters: a button a shift somebody is on, and the departments; one kept, the list and its count are its workers', () => {
      const chipsOf = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)"(?: aria-label="([^"]*)")? data-shift-filter="([^"]*)"/g)].map((m) => [m[3], m[1] === 'true', m[2] ?? null]);
      const all = lists(team());
      // "All" (with those who left) is not the one chosen: "Active" is, which the list opens on
      expect(chipsOf(all)).toEqual([['', false, null], ['A', false, 'Day Shift'], ['B', false, 'Night Shift']]);
      expect(all).toMatch(/aria-pressed="true" data-who="active"/);
      expect(optionsOf(all, 'Department').map((o) => o[1])).toEqual(['All departments', 'Cutting', 'Gangsaw']);
      expect(rowsOf(all).map((r) => r.id)).toEqual(['ravi', 'sita', 'gita']);
      const night = lists(team(), { shift: 'B', department: '', role: '' });
      expect(chipsOf(night).filter((c) => c[1]).map((c) => c[0])).toEqual(['B']);
      expect(rowsOf(night).map((r) => r.id)).toEqual(['sita']);
      expect(night).toMatch(/Workers<span[^>]*> · 1<\/span>/);
      const gangsaw = lists(team(), { shift: '', department: 'Gangsaw', role: '' });
      expect(chosenOf(gangsaw, 'Department')).toBe('Gangsaw');
      expect(rowsOf(gangsaw).map((r) => r.id)).toEqual(['gita']);
      // nobody is on the night shift in Gangsaw
      expect(lists(team(), { shift: 'B', department: 'Gangsaw', role: '' })).toContain('Nobody to show yet.');
      // a filter nobody fits any more is dropped; nothing to choose between, nothing drawn
      expect(rowsOf(lists(team(), { shift: 'Z', department: 'Dispatch', role: 'Pilot' })).map((r) => r.id)).toEqual(['ravi', 'sita', 'gita']);
      // nobody on a shift, no department: only "All | Active", no shift button, no list of departments
      const bare = lists(workers());
      expect(bare).toContain('data-who="active"');
      expect(bare).not.toMatch(/data-shift-filter="[A-Z]/);
      expect(bare).not.toContain('data-department-filter');
    });

    it('in Hindi and Gujarati: the labels and the usual profiles in the person\'s language; the factory\'s own words as typed; a shift by its sun or moon', () => {
      const hindi = render(<EditDetailsSheet worker={ravi} shifts={SHIFTS} profiles={team().profiles} departments={team().departments} onClose={noop} />, () => {}, hi);
      expect(hindi).toContain(`data-sheet="Ravi का विवरण"`);
      expect(chosenOf(hindi, 'पद')).toBe('मशीन ऑपरेटर');
      expect(optionsOf(hindi, 'पद').map((o) => o[1])).toEqual(expect.arrayContaining(['मैनेजर', 'अकाउंटेंट', 'हेल्पर', 'Block Cutter', 'नया जोड़ें…']));
      expect(optionsOf(hindi, 'विभाग').map((o) => o[1])).toEqual(['कोई विभाग नहीं', 'Cutting', 'Gangsaw', 'नया जोड़ें…']);
      expect(choices(hindi).map((c) => [c.name, c.words])).toEqual([['दिन की शिफ्ट (08:00 – 20:00)', '08:00 – 20:00'], ['रात की शिफ्ट (20:00 – 08:00)', '20:00 – 08:00'], [null, 'कोई शिफ्ट नहीं']]);
      const gujarati = render(<ManageWorkerSheet worker={team().workers[1]} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />, () => {}, gu, 'gu');
      expect(detailRows(gujarati)).toEqual([['હોદ્દો', null, 'એકાઉન્ટન્ટ'], ['વિભાગ', null, 'નક્કી નથી'], ['શિફ્ટ', 'moon', '']]);
      const line = render(<DetailsLine worker={ravi} shifts={SHIFTS} />, () => {}, hi);
      expect(textOf(line)).toBe('मशीन ऑपरेटर · Cutting');
      expect(line).toContain('aria-label="दिन की शिफ्ट"');
    });

    describe('and their working hours (the owner, 2026-12-29: "from and to also", "in dropdown show from and to", "simple andi informative")', () => {
      const T = ['08:00-16:00', '09:00-17:00'];
      const nine = { ...ravi, work_times: T[1] };
      const edit = (w: TeamWorker, times: string[] | undefined = T, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') => render(
        <EditDetailsSheet worker={w} shifts={SHIFTS} hours={times} profiles={[]} departments={[]} onClose={noop} />, () => {}, messages, locale,
      );
      const options = (html: string, label = 'Working hours') => optionsOf(html, label).map((o) => [o[0], String(o[1]).toLowerCase(), o[2]]);

      it('a dropdown under the shift: the whole shift, then those the factory defined, each with from, to and how long', () => {
        const html = edit(nine);
        expect(options(html)).toEqual([
          ['', 'whole shift: 08:00 am – 08:00 pm (12 hours)', false], [T[0], '08:00 am – 04:00 pm (8 hours)', false], [T[1], '09:00 am – 05:00 pm (8 hours)', true],
        ]);
        expect(html.indexOf('aria-label="Working hours"')).toBeGreaterThan(html.lastIndexOf('data-shift-choice'));
        expect(html).not.toContain('data-no-work-times');
        expect(options(edit({ ...ravi, shift_id: null }))[0]).toEqual(['', 'whole shift', true]);
        // none defined yet: says where to
        expect(textOf(edit(ravi, []))).toContain('To choose other times, define them first: Workers, then Working hours.');
      });

      it('adding a worker asks for it too; a server from before it is not asked about it', () => {
        expect(options(render(<AddWorkerSheet here={team({ work_times_choices: T })} onClose={noop} />))).toHaveLength(3);
        expect(render(<AddWorkerSheet here={team()} onClose={noop} />)).not.toContain('Working hours');
      });

      it('the Manage tab says from when until when they work', () => {
        const manage = (w: TeamWorker) => detailRows(render(<ManageWorkerSheet worker={w} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />)).slice(3).map((r) => String(r[2]).toLowerCase());
        expect(manage(nine)).toEqual(['09:00 am – 05:00 pm (8 hours)']);
        expect(manage({ ...ravi, work_times: null })).toEqual(['08:00 am – 08:00 pm (12 hours)']);
        expect(manage({ ...ravi, shift_id: null, work_times: null })).toEqual(['whole shift']);
        expect(manage(ravi)).toEqual([]);                                            // a server from before it
      });

      it('defined in one place, a line on Workers and its sheet; those in use stay', () => {
        const data = team({ work_times_choices: T, workers: [nine, { ...ravi, worker_id: 'w2' }] });
        const lineOf = (html: string) => textOf(/data-work-hours-line[^>]*>([\s\S]*?)<\/button>/.exec(html)?.[1] ?? '').toLowerCase();
        expect(lineOf(screen(data))).toBe('working hours08:00 am – 04:00 pm, 09:00 am – 05:00 pm');
        expect(lineOf(screen({ ...data, work_times_choices: [] }))).toBe('working hoursnot set');
        expect(asOperator(() => screen(data))).toContain('data-work-hours-line');
        expect(asViewer(() => screen(data))).not.toContain('data-work-hours-line');
        expect(screen(team())).not.toContain('data-work-hours-line');
        const sheet = render(<WorkHoursSheet data={data} onClose={noop} />);
        expect([...sheet.matchAll(/data-defined-times="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => textOf(m[2]).toLowerCase())).toEqual(['08:00 am – 04:00 pm (8 hours)remove', '09:00 am – 05:00 pm (8 hours)1 worker']);
        expect([String(chosenOf(sheet, 'From')).toLowerCase(), String(chosenOf(sheet, 'To')).toLowerCase()]).toEqual(['09:00 am', '05:00 pm']);
        expect(textOf(sheet)).toContain('Already in the list');
        expect(textOf(render(<WorkHoursSheet data={{ ...data, work_times_choices: [] }} onClose={noop} />)).toLowerCase()).toContain('add 09:00 am – 05:00 pm (8 hours)');
        expect(render(<WorkHoursSheet data={team()} onClose={noop} />)).not.toContain('data-defined-times');
      });

      it('in Hindi and Gujarati', () => {
        expect(options(edit(nine, T, hi), 'काम के घंटे')[0][1]).toMatch(/^पूरी शिफ्ट: .*\(12 घंटे\)$/);
        expect(options(edit(nine, T, gu, 'gu'), 'કામના કલાક')[0][1]).toMatch(/^આખી શિફ્ટ: .*\(12 કલાક\)$/);
      });
    });

    describe('and their machine, of the list every client has (the owner, 2026-12-28: "add machine also while onboarding or manange the worker", "give a dropdown for machine", "right now department is there keep it")', () => {
      const KINDS = [{ id: 'cutter', name: 'Cutter' }, { id: 'gangsaw', name: 'Gangsaw' }];
      const onMachines = (over: Partial<AttendanceWorkers> = {}) => {
        const data = team({ machine_kinds: KINDS, machine_messages: true, ...over });
        const [first, second, third] = data.workers;
        return { ...data, workers: [
          { ...first, machine_kind: 'cutter', phone: '+91 98765 43210', number_ok: true },
          { ...second, machine_kind: 'gangsaw', phone: null, number_ok: false },
          { ...third, machine_kind: null, phone: '12345', number_ok: false },
        ] };
      };
      const noteOf = (html: string) => /data-machine-note="true">([^<]*)</.exec(html)?.[1].replaceAll('&#x27;', "'") ?? null;
      const edit = (w: TeamWorker, data = onMachines(), messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') => render(
        <EditDetailsSheet worker={w} shifts={SHIFTS} kinds={data.machine_kinds} messages={data.machine_messages} profiles={data.profiles} departments={data.departments} onClose={noop} />,
        () => {}, messages, locale,
      );

      it('each row says it after the department', () => {
        const rows = rowsOf(screen(onMachines()));
        expect(rows.map((r) => [r.id, detailOf(r.html)])).toEqual([
          ['ravi', ['sun', 'Machine Operator · Cutting · Cutter']],
          ['sita', ['moon', 'Accountant · Gangsaw']],
          ['gita', [null, 'Block Cutter · Gangsaw']],                  // her department; she has no machine
        ]);
        // who of them gets a machine's WhatsApp alerts is chosen on its own page, and that is where a missing number is told
        expect(screen(onMachines())).not.toContain('data-phone-note');
      });

      it('on a computer a column of its own beside the department; no column from a server that has no list yet', () => {
        const table = (data: AttendanceWorkers) => {
          display.computer = true;
          try { return screen(data); } finally { display.computer = false; }
        };
        const html = table(onMachines());
        expect([...html.matchAll(/<th[^>]*>([^<]*)</g)].map((m) => m[1]).filter(Boolean)).toEqual(['Worker', 'Shift', 'Role', 'Department', 'Machine', 'Phone']);
        expect([...html.matchAll(/<span data-worker-machine="true">([\s\S]*?)<\/td>/g)].map((m) => textOf(m[1]))).toEqual(['Cutter', 'Gangsaw', '—']);
        expect(table(team())).not.toContain('data-worker-machine');
      });

      it('the Manage tab says it under the department', () => {
        const data = onMachines();
        const manage = (w: TeamWorker) => render(
          <ManageWorkerSheet worker={w} shifts={SHIFTS} kinds={data.machine_kinds} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />,
        );
        expect(detailRows(manage(data.workers[0]))).toEqual([['Profile', null, 'Machine Operator'], ['Department', null, 'Cutting'], ['Machine', null, 'Cutter'], ['Shift', 'sun', '']]);
        expect(detailRows(manage(data.workers[1]))[2]).toEqual(['Machine', null, 'Gangsaw']);
        expect(detailRows(manage(data.workers[2]))[2]).toEqual(['Machine', null, 'Not set']);
        expect(detailRows(render(<ManageWorkerSheet worker={ravi} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />)).map((r) => r[0])).toEqual(['Profile', 'Department', 'Shift']);
      });

      it('changing it: a dropdown under the department, the whole list and "No machine", theirs chosen; and where its WhatsApp alerts are given out', () => {
        const { workers: [first, , third] } = onMachines();
        const html = edit(first);
        expect(optionsOf(html, 'Machine')).toEqual([['', 'No machine', false], ['cutter', 'Cutter', true], ['gangsaw', 'Gangsaw', false]]);
        expect(chosenOf(html, 'Department')).toBe('Cutting');           // the department is still there, above it
        expect(html.indexOf('aria-label="Machine"')).toBeGreaterThan(html.indexOf('aria-label="Department"'));
        expect(html.indexOf('data-shift-choice')).toBeGreaterThan(html.indexOf('aria-label="Machine"'));
        expect(noteOf(html)).toBe("Who gets this machine's WhatsApp alerts is chosen on the machine's own page.");
        expect(chosenOf(edit(third), 'Machine')).toBe('No machine');
        expect(noteOf(edit(third))).toBeNull();                         // no machine chosen: nothing to say
        // where no message goes from (WhatsApp not set up, a demo plant) nothing is said of them; a server with no list: not asked
        expect(noteOf(edit(first, onMachines({ machine_messages: false })))).toBeNull();
        expect(edit(first, onMachines({ machine_kinds: undefined }))).not.toContain('aria-label="Machine"');
      });

      it('adding a worker asks for it too, none chosen', () => {
        const html = render(<AddWorkerSheet here={onMachines()} onClose={noop} />);
        expect(optionsOf(html, 'Machine').map((o) => o[1])).toEqual(['No machine', 'Cutter', 'Gangsaw']);
        expect(chosenOf(html, 'Machine')).toBe('No machine');
        expect(chosenOf(html, 'Department')).toBe('No department');
        expect(render(<AddWorkerSheet here={team()} onClose={noop} />)).not.toContain('aria-label="Machine"');
      });

      it('in Hindi and Gujarati', () => {
        const [first] = onMachines().workers;
        expect(optionsOf(edit(first, onMachines(), hi), 'मशीन').map((o) => o[1])).toEqual(['कोई मशीन नहीं', 'कटर', 'गैंगसॉ']);
        expect(noteOf(edit(first, onMachines(), hi))).toBe('इस मशीन के WhatsApp अलर्ट किसे मिलें, यह मशीन के अपने पेज पर चुना जाता है।');
        expect(optionsOf(edit(first, onMachines(), gu, 'gu'), 'મશીન').map((o) => o[1])).toEqual(['કોઈ મશીન નહીં', 'કટર', 'ગેંગસો']);
        expect(noteOf(edit(first, onMachines(), gu, 'gu'))).toBe('આ મશીનના WhatsApp અલર્ટ કોને મળે, તે મશીનના પોતાના પેજ પર પસંદ થાય છે.');
        expect(detailOf(rowsOf(screen(onMachines(), hi))[0].html)?.[1]).toBe('मशीन ऑपरेटर · Cutting · कटर');   // the factory's own word stays as typed
      });
    });

    describe('and the language of their WhatsApp messages (the owner, 2027-01-01: "can we have language selection at worker level?", "default hindi")', () => {
      const talking = (over: Partial<AttendanceWorkers> = {}) => team({ languages: ['hi', 'gu', 'en'], machine_messages: true, ...over });
      const gita = { ...ravi, language: 'gu' as const, phone: '+91 98765 43210', number_ok: true };
      const edit = (w: TeamWorker, data = talking(), messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') => render(
        <EditDetailsSheet worker={w} shifts={SHIFTS} messages={data.machine_messages} languages={data.languages} profiles={[]} departments={[]} onClose={noop} />, () => {}, messages, locale,
      );
      /** The languages to choose from: [what it stands for, its own name, whether it is the chosen one]. */
      const spoken = (html: string) => [...html.matchAll(/<button type="button" lang="([a-z]+)" aria-pressed="(true|false)" data-language-choice="([a-z]+)"[^>]*>([^<]*)<\/button>/g)]
        .map((m) => { expect(m[1]).toBe(m[3]); return [m[3], m[4], m[2] === 'true'] as const; });
      const noteOf = (html: string) => /data-welcome-note="true">([^<]*)</.exec(html)?.[1] ?? null;

      it('adding a worker asks for it under the phone it goes to: Hindi chosen; and says that they are told they were added', () => {
        const html = render(<AddWorkerSheet here={talking()} onClose={noop} />);
        expect(spoken(html)).toEqual([['hi', 'हिन्दी', true], ['gu', 'ગુજરાતી', false], ['en', 'English', false]]);
        expect(textOf(html)).toContain('Language of WhatsApp messages');
        expect(html.indexOf('data-language-choice')).toBeGreaterThan(html.indexOf('>Phone<'));
        expect(html.indexOf('data-language-choice')).toBeLessThan(html.indexOf('aria-label="Profile"'));
        expect(noteOf(html)).toBe('With a mobile number, they get a WhatsApp message that they have been added.');
        // where nothing goes out from (WhatsApp not set up, a demo plant) nothing is promised; a server from before it asks nothing
        expect(noteOf(render(<AddWorkerSheet here={talking({ machine_messages: false })} onClose={noop} />))).toBeNull();
        const old = render(<AddWorkerSheet here={team({ machine_messages: true })} onClose={noop} />);
        expect([spoken(old), noteOf(old)]).toEqual([[], null]);
      });

      it('changing them: theirs chosen, under their mobile number; the note only of one who has had no number to be told on', () => {
        const html = edit(gita);
        expect(spoken(html).filter((l) => l[2]).map((l) => l[0])).toEqual(['gu']);
        expect(html.indexOf('data-language-choice')).toBeGreaterThan(html.indexOf('aria-label="Mobile number"'));
        expect(noteOf(html)).toBeNull();
        expect(noteOf(edit({ ...gita, phone: null, number_ok: false }))).toBe('With a mobile number, they get a WhatsApp message that they have been added.');
        expect(spoken(edit(gita, talking({ languages: undefined })))).toEqual([]);
      });

      it('the Manage tab says it last, by its own name; nothing from a server that does not say it', () => {
        const manage = (w: TeamWorker, messages: Record<string, string> | null = null) => render(<ManageWorkerSheet worker={w} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />, () => {}, messages);
        expect(detailRows(manage(gita)).at(-1)).toEqual(['Language of WhatsApp messages', null, 'ગુજરાતી']);
        expect(detailRows(manage(gita, hi)).at(-1)).toEqual(['WhatsApp संदेशों की भाषा', null, 'ગુજરાતી']);
        expect(detailRows(manage(ravi)).map((r) => r[0])).toEqual(['Profile', 'Department', 'Shift']);
      });

      it('in Hindi and Gujarati', () => {
        const bare = { ...gita, phone: null, number_ok: false };
        expect(textOf(edit(bare, talking(), hi))).toContain('WhatsApp संदेशों की भाषा');
        expect(noteOf(edit(bare, talking(), hi))).toBe('मोबाइल नंबर हो तो उन्हें WhatsApp पर संदेश जाता है कि उन्हें जोड़ लिया गया है।');
        expect(textOf(edit(bare, talking(), gu, 'gu'))).toContain('WhatsApp સંદેશાની ભાષા');
        expect(noteOf(edit(bare, talking(), gu, 'gu'))).toBe('મોબાઇલ નંબર હોય તો તેમને WhatsApp પર સંદેશ જાય છે કે તેમને ઉમેરી લેવાયા છે.');
      });
    });

    it('anyone else reads the details on the rows and has no way to change them', () => {
      const viewer = asViewer(() => screen(team()));
      expect(textOf(viewer)).toContain('Machine Operator · Cutting');
      expect(viewer).not.toContain('>Manage<');
      expect(viewer).not.toContain('>Edit<');
    });
  });

  describe('the reminder to punch (the owner, 2026-12-24: "send remider to each worker 15/20 or maybe 30 min before to punch")', () => {
    const reminder = (over: Partial<PunchReminder> = {}): PunchReminder => ({
      factory_id: F, minutes: 0, choices: { minutes: [15, 20, 30] }, available: true,
      reach: { on_shift: 0, reachable: 0, missing: [] }, last: null, ...over,
    });
    const withReminder = (set: PunchReminder | null, data: AttendanceWorkers = workers(), messages: Record<string, string> | null = null) =>
      render(<TeamWorkers />, (c) => { c.setQueryData(attendanceKeys.workers(F), data); if (set) c.setQueryData(attendanceKeys.reminder(F), set); }, messages);
    const lineOf = (html: string) => /<button type="button" class="[^"]*" data-reminder="(on|off)">([\s\S]*?)<\/button>/.exec(html);
    const sheetOf = (set: PunchReminder, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') =>
      render(<ReminderSheet reminder={set} onClose={noop} />, () => {}, messages, locale);
    /** The buttons of a sheet: [what it stands for, its words, whether it is the chosen one]. */
    const waits = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-reminder-wait="(\d+)"[^>]*>([^<]*)<\/button>/g)].map((m) => [Number(m[2]), m[3], m[1] === 'true'] as const);
    const notes = (html: string) => textOf(/<div class="[^"]*" data-reminder-notes="true">([\s\S]*?)<\/div>/.exec(html)?.[1].replace(/<\/p>|<span/g, (tag) => (tag === '</p>' ? '</p>\n' : '\n<span')) ?? '').trim().split('\n');

    it('for an admin, one quiet line under the workers: off until somebody switches it on', () => {
      const html = withReminder(reminder());
      const line = lineOf(html);
      expect(line?.[1]).toBe('off');
      expect(textOf(line?.[2] ?? '')).toBe('Reminder to punchOff');
      // last on the screen: after the workers and those who left
      expect(html.indexOf('data-reminder="off"')).toBeGreaterThan(html.lastIndexOf('data-worker='));
      expect(html.indexOf('data-reminder="off"')).toBeGreaterThan(html.indexOf('Left the factory'));
    });

    it('switched on, the line says how long before each shift', () => {
      const line = lineOf(withReminder(reminder({ minutes: 20 })));
      expect(line?.[1]).toBe('on');
      expect(textOf(line?.[2] ?? '')).toBe('Reminder to punch20 min before');
      expect(render(<ReminderLine reminder={reminder({ minutes: 30 })} onOpen={noop} />)).toContain('>30 min before<');
    });

    it('nobody but an admin has the line; nor is it drawn before the server has answered (or on a server from before it)', () => {
      expect(asViewer(() => withReminder(reminder({ minutes: 15 })))).not.toContain('data-reminder=');
      expect(withReminder(null)).not.toContain('data-reminder=');
      expect(screen()).not.toContain('Reminder to punch');
    });

    it('while it is on, a worker it would reach but for their number says so on their row; nobody does while it is off', () => {
      const data = workers({
        workers: [
          worker({ worker_id: 'gita', name: 'Gita', phone: null }), worker({ phone: '+91 98765 43210' }),
          worker({ worker_id: 'sita', name: 'Sita', phone: '123' }), worker({ worker_id: 'omar', name: 'Omar', status: 'left', left_at: ist('2026-12-10', '10:00'), phone: null, fingers: [] }),
        ],
      });
      const on = reminder({ minutes: 15, reach: { on_shift: 3, reachable: 1, missing: ['gita', 'sita', 'omar'] } });
      const rows = rowsOf(withReminder(on, data));
      expect(rows.map((r) => [r.id, /data-phone-note="([a-z]+)">([^<]+)</.exec(r.html)?.slice(1) ?? null])).toEqual([
        ['gita', ['none', 'No mobile number']], ['ravi', null], ['sita', ['check', 'Check the mobile number']],
      ]);
      expect(withReminder({ ...on, minutes: 0 }, data)).not.toContain('data-phone-note');
      expect(withReminder(null, data)).not.toContain('data-phone-note');
      expect(asViewer(() => withReminder(on, data))).not.toContain('data-phone-note');   // it is the admins' to put right
      // one who left the factory gets no reminder, and no note
      const open = render(<WorkerLists data={data} base="/attendance" filter={{ ...NO_FILTER, everyone: true }} onFilter={noop} noPhone={new Set(['gita', 'omar'])} onAdd={noop} canManage />);
      expect(rowsOf(open).filter((r) => r.html.includes('data-phone-note')).map((r) => r.id)).toEqual(['gita']);
    });

    it('the sheet: Off and the three waits, the one in force chosen; no language: each worker has their own', () => {
      const off = sheetOf(reminder());
      expect(off).toContain('data-sheet="Reminder to punch"');
      expect(off).toContain('Each worker gets a WhatsApp message in their own language before their shift starts, to remind them to punch in at the gate.');
      expect(waits(off)).toEqual([[0, 'Off', true], [15, '15 min before', false], [20, '20 min before', false], [30, '30 min before', false]]);
      const on = sheetOf(reminder({ minutes: 20 }));
      expect(waits(on).filter((w) => w[2]).map((w) => w[0])).toEqual([20]);
      for (const html of [off, on]) expect(html).not.toMatch(/English|ગુજરાતી/);
      expect(on).toMatch(/<button(?![^>]*disabled="")[^>]*>Save<\/button>/);
      expect(on).toContain('>Cancel<');
    });

    it('whom it reaches, in one sentence: nobody on a shift yet, everyone, or only those with a number', () => {
      expect(notes(sheetOf(reminder()))).toEqual(['No worker is on a shift yet, so nobody would get it.']);
      expect(notes(sheetOf(reminder({ reach: { on_shift: 1, reachable: 1, missing: [] } })))).toEqual(['1 worker gets it.']);
      expect(notes(sheetOf(reminder({ reach: { on_shift: 20, reachable: 20, missing: [] } })))).toEqual(['20 workers get it.']);
      expect(notes(sheetOf(reminder({ reach: { on_shift: 20, reachable: 17, missing: ['a', 'b', 'c'] } }))))
        .toEqual(['17 of 20 workers on a shift have a mobile number. The others get nothing until theirs is added.']);
      expect(sheetOf(reminder({ reach: { on_shift: 20, reachable: 17, missing: ['a', 'b', 'c'] } }))).toContain('data-reminder-reach="some"');
    });

    it('how the last one went, with why one was not sent; and, where WhatsApp is not set up, that nothing can be sent', () => {
      const went = sheetOf(reminder({ minutes: 15, reach: { on_shift: 20, reachable: 20, missing: [] }, last: { shift_start: ist('2026-12-18', '08:00'), sent: 17, failed: 3, error: '(#131026) Message undeliverable' } }));
      expect(notes(went)).toEqual(['20 workers get it.', 'For the shift of 18 Dec, 08:00 am: 17 sent, 3 not sent.', '(#131026) Message undeliverable']);
      const well = sheetOf(reminder({ minutes: 15, last: { shift_start: ist('2026-12-18', '20:00'), sent: 5, failed: 0, error: null } }));
      expect(notes(well)[1]).toBe('For the shift of 18 Dec, 08:00 pm: 5 sent, 0 not sent.');
      expect(well).not.toContain('text-amber-700');
      // an old failure's words are not shown beside a shift that went well
      expect(notes(sheetOf(reminder({ last: { shift_start: ist('2026-12-18', '20:00'), sent: 5, failed: 0, error: 'stale' } })))).toHaveLength(2);
      expect(sheetOf(reminder())).not.toContain('data-reminder-last');
      const none = sheetOf(reminder({ available: false }));
      expect(none).toMatch(/data-reminder-unavailable="true">WhatsApp is not set up on this server, so nothing can be sent from it\.</);
      expect(sheetOf(reminder())).not.toContain('data-reminder-unavailable');
    });

    it('in Hindi and Gujarati: the line, the waits and the sentences', () => {
      const on = reminder({ minutes: 15, reach: { on_shift: 20, reachable: 17, missing: ['gita'] }, last: { shift_start: ist('2026-12-18', '08:00'), sent: 17, failed: 3, error: null } });
      const hindi = sheetOf(on, hi);
      expect(hindi).toContain('data-sheet="पंच का रिमाइंडर"');
      expect(waits(hindi).map((w) => w[1])).toEqual(['बंद', '15 मिनट पहले', '20 मिनट पहले', '30 मिनट पहले']);
      expect(hindi).toContain('हर कारीगर को शिफ्ट शुरू होने से पहले उसकी अपनी भाषा में WhatsApp पर संदेश जाता है कि गेट पर पंच करना न भूलें।');
      expect(notes(hindi)[0]).toBe('शिफ्ट वाले 20 कारीगरों में से 17 के पास मोबाइल नंबर है। बाकी को तब तक कुछ नहीं जाएगा जब तक उनका नंबर न जोड़ा जाए।');
      expect(notes(hindi)[1]).toMatch(/की शिफ्ट के लिए: 17 भेजे गए, 3 नहीं गए।$/);
      const gujarati = sheetOf(reminder({ minutes: 30, reach: { on_shift: 2, reachable: 2, missing: [] } }), gu, 'gu');
      expect(waits(gujarati).map((w) => w[1])).toEqual(['બંધ', '15 મિનિટ પહેલાં', '20 મિનિટ પહેલાં', '30 મિનિટ પહેલાં']);
      expect(notes(gujarati)).toEqual(['2 કારીગરોને તે મળશે.']);
      const line = lineOf(withReminder(on, workers({ workers: [worker({ worker_id: 'gita', name: 'Gita', phone: null })] }), hi));
      expect(textOf(line?.[2] ?? '')).toBe('पंच का रिमाइंडर15 मिनट पहले');
      expect(withReminder(on, workers({ workers: [worker({ worker_id: 'gita', name: 'Gita', phone: null })] }), hi)).toContain('>मोबाइल नंबर नहीं है<');
    });

    it('a worker\'s mobile number is kept with their details: there to read and change in the same sheet', () => {
      const sheet = (w: TeamWorker, messages: Record<string, string> | null = null) =>
        render(<EditDetailsSheet worker={w} shifts={SHIFTS} profiles={[]} departments={[]} onClose={noop} />, () => {}, messages);
      const field = (html: string, label: string) => new RegExp(`<input[^>]*aria-label="${label}"[^>]*>`).exec(html)?.[0] ?? '';
      const has = field(sheet(worker({ phone: '+91 98765 43210' })), 'Mobile number');
      expect(has).toContain('type="tel"');
      expect(has).toContain('value="+91 98765 43210"');
      expect(field(sheet(worker({ phone: null })), 'Mobile number')).toContain('value=""');
      expect(field(sheet(worker({ phone: null }), hi), 'मोबाइल नंबर')).toContain('type="tel"');
    });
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
    expect(html).toContain(`aria-label="${hi['No finger registered']}"`);   // the struck fingerprint's words, for a screen reader
    expect(html).toContain(hi['Add a worker']);
    expect(html).toContain(`>${hi.All}</button>`);
    expect(html).toContain(`>${hi.Active}</button>`);
    expect(html).toContain(`aria-label="${hi['Finger registered']}"`);
  });
});

describe('the factory\'s operator, and the role asked when a worker is added', () => {
  const noop = () => {};
  const ravi = worker({ shift_id: 'A', role: 'Machine Operator', department: 'Cutting' });
  /** The two role choices: [which, its words, chosen]. */
  const roles = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-role-choice="([a-z]+)"[^>]*>([^<]*)<\/button>/g)].map((m) => [m[2], m[3], m[1] === 'true']);
  const fields = (role: 'employee' | 'operator', messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') => render(
    <AppRoleFields role={role} onRole={noop} login={{ email: '', password: '' }} onLogin={noop} />, () => {}, messages, locale,
  );

  it('adding a worker asks what they are in the app: a worker (chosen to start with) or the factory\'s operator', () => {
    const html = render(<AddWorkerSheet here={workers({ shifts: SHIFTS })} onClose={noop} />);
    expect(roles(html)).toEqual([['employee', 'Worker', true], ['operator', 'Factory operator', false]]);
    expect(html).toContain('data-app-role="employee"');
    expect(html).not.toContain('data-operator-login');   // a worker needs no sign-in to punch
    expect(textOf(html)).toContain('A worker punches at the terminal. They need no sign-in for that.');
  });

  it('each choice is big enough for a thumb', () => {
    expect([...fields('employee').matchAll(/data-role-choice="[a-z]+" class="([^"]*)"/g)].map((m) => m[1].includes('h-11'))).toEqual([true, true]);
  });

  it('the factory\'s operator: their sign-in is asked for (an email, a password shown as typed), and what an operator does is said', () => {
    const html = fields('operator');
    expect(roles(html).map((r) => [r[0], r[2]])).toEqual([['employee', false], ['operator', true]]);
    expect(html).toContain('data-operator-login');
    expect(html).toMatch(/<input[^>]*type="email"[^>]*>/);
    const password = /<input[^>]*autoComplete="new-password"[^>]*>|<input[^>]*autocomplete="new-password"[^>]*>/.exec(html)?.[0] ?? '';
    expect(password).toContain('type="text"');   // shown, so that the admin can hand it over
    expect(password).toContain('minLength="8"');
    expect(html).toMatch(/<button[^>]*>Generate<\/button>/);
    expect(textOf(html)).toContain('An operator runs the day&#x27;s work in the app: shifts, attendance, alerts. Only an admin adds or removes people.');
    expect(textOf(html)).toContain('They sign in with this email and password. Note them down now: the password is not shown again.');
    expect(textOf(html)).not.toContain('A worker punches at the terminal.');
  });

  it('a worker\'s sheet says when they are the factory\'s operator; an ordinary worker\'s says nothing of a role', () => {
    const sheetOf = (w: TeamWorker) => render(<ManageWorkerSheet worker={w} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />);
    const rows = (html: string) => [...html.slice(html.indexOf('data-details-block'), html.indexOf('>Fingers<')).matchAll(/<dt[^>]*>([^<]*)<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [m[1], textOf(m[2])]);
    expect(rows(sheetOf(worker({ ...ravi, login_role: 'operator' }))).at(-1)).toEqual(['Role', 'Factory operator']);
    expect(rows(sheetOf(worker({ ...ravi, login_role: 'employee' }))).map((r) => r[0])).toEqual(['Profile', 'Department', 'Shift']);
    expect(rows(sheetOf(ravi)).map((r) => r[0])).toEqual(['Profile', 'Department', 'Shift']);
  });

  it('marking a worker as left is the admin\'s alone: the operator\'s sheet has everything else, and no such button', () => {
    const admin = render(<ManageWorkerSheet worker={ravi} shifts={SHIFTS} canLeave simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />);
    const operator = render(<ManageWorkerSheet worker={ravi} shifts={SHIFTS} canLeave={false} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />);
    expect(admin).toMatch(/<button[^>]*>Mark as left<\/button>/);
    expect(operator).not.toContain('Mark as left');
    for (const html of [admin, operator]) {
      expect(html).toMatch(/<button[^>]*>Edit<\/button>/);
      expect(html).toMatch(/<button[^>]*>Register a finger<\/button>/);
      expect(html).toMatch(/<button[^>]*>Remove<\/button>/);
    }
  });

  it('in Hindi and Gujarati', () => {
    const hindi = fields('operator', hi);
    expect(roles(hindi).map((r) => r[1])).toEqual(['कारीगर', 'फैक्ट्री ऑपरेटर']);
    expect(textOf(hindi)).toContain('ऑपरेटर ऐप में रोज़ का काम चलाता है: शिफ्ट, हाज़िरी, अलर्ट। लोगों को सिर्फ़ एडमिन जोड़ या हटा सकता है।');
    expect(textOf(hindi)).toContain('वे इसी ईमेल और पासवर्ड से साइन इन करते हैं। इन्हें अभी लिख लें: पासवर्ड दोबारा नहीं दिखेगा।');
    expect(textOf(fields('employee', hi))).toContain('कारीगर टर्मिनल पर पंच करता है। इसके लिए उसे साइन-इन की ज़रूरत नहीं।');
    const gujarati = fields('operator', gu, 'gu');
    expect(roles(gujarati).map((r) => r[1])).toEqual(['કારીગર', 'ફેક્ટરી ઓપરેટર']);
    expect(textOf(gujarati)).toContain('ઓપરેટર એપમાં રોજનું કામ ચલાવે છે: શિફ્ટ, હાજરી, એલર્ટ. લોકોને ફક્ત એડમિન ઉમેરી કે દૂર કરી શકે છે.');
  });
});

describe('Leaves', () => {
  // Today is Friday 18 Dec 2026.
  const TODAY = '2026-12-18';
  const noop = () => {};
  const leave = (over: Partial<Leave>): Leave => ({
    leave_id: 1, everybody: false, worker_id: 'ravi', name: 'Ravi', employee_code: 'E-7', from_day: TODAY, to_day: TODAY, days: 1, note: null,
    state: 'now', made_by: 'meena', made_at: ist('2026-12-17', '10:00'), ...over,
  });
  const answer = (over: Partial<Leaves> = {}): Leaves => ({
    factory_id: F, today: TODAY, days: { from: '2026-11-17', to: '2027-12-19' },
    workers: [{ worker_id: 'ravi', name: 'Ravi', employee_code: 'E-7' }, { worker_id: 'sita', name: 'Sita', employee_code: null }],
    leaves: [
      leave({ leave_id: 1, from_day: '2026-12-01', to_day: '2026-12-02', days: 2, state: 'over' }),
      leave({ leave_id: 2, from_day: '2026-12-17', to_day: TODAY, days: 2, note: 'fever' }),
      leave({ leave_id: 3, worker_id: 'sita', name: 'Sita', employee_code: null, from_day: '2026-12-19', to_day: '2026-12-21', days: 3, state: 'coming', note: 'sister\'s wedding' }),
      leave({ leave_id: 4, everybody: true, worker_id: null, name: null, employee_code: null, from_day: '2026-12-25', to_day: '2026-12-25', state: 'coming', note: 'Christmas' }),
    ],
    ...over,
  });
  const screen = (data: Leaves | null = answer(), messages: Record<string, string> | null = null, locale?: 'en' | 'hi' | 'gu') =>
    render(<TeamLeaves />, (c) => { if (data) c.setQueryData(attendanceKeys.leaves(F), data); }, messages, locale ?? (messages ? 'hi' : 'en'));
  /** The leaves listed: [id, where it stands, whose, its days, why]. */
  const rows = (html: string) => [...html.matchAll(/<button type="button" data-leave="(\d+)" data-leave-state="([a-z]+)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => [
    Number(m[1]), m[2], textOf(/<p class="break-words font-medium[^"]*">([\s\S]*?)<\/p>/.exec(m[3])?.[1] ?? ''),
    textOf(/data-leave-days="true">([\s\S]*?)<\/p>/.exec(m[3])?.[1] ?? ''), /data-leave-note="true">([^<]*)</.exec(m[3])?.[1] ?? null,
  ]);

  it('first, who is away today; then those running and those to come, each with its date; those over are folded away', () => {
    const html = screen();
    expect(textOf(html)).toContain('1 worker is on leave today');
    expect(textOf(html)).toContain('Nobody on leave is sent a reminder, or listed as not come.');
    expect(rows(html)).toEqual([
      [2, 'now', 'RaviE-7', 'Thu, 17 Dec to Fri, 18 Dec · 2 days · last day', 'fever'],
      [3, 'coming', 'Sita', 'Sat, 19 Dec to Mon, 21 Dec · 3 days', 'sister&#x27;s wedding'],
      [4, 'coming', 'Everybody (holiday)', 'Fri, 25 Dec', 'Christmas'],
    ]);
    // the one that is over is counted on its line, and not listed until the line is tapped
    expect(html).toMatch(/data-leaves-over[\s\S]*Over, in the last month<span> · 1<\/span>/);
    expect(html).toMatch(/<button[^>]*aria-expanded="false"/);
  });

  it('an admin and an operator add a leave; our staff only read; each row is big enough for a thumb', () => {
    const admin = screen();
    expect(admin).toMatch(/<button[^>]*data-leave-add[^>]*>[\s\S]*?Add a leave<\/button>/);
    expect(asOperator(() => screen())).toContain('data-leave-add');
    const staff = asStaff(() => screen());
    expect(staff).not.toContain('data-leave-add');
    expect(rows(staff)).toHaveLength(3);
    expect([...admin.matchAll(/data-leave-state="[a-z]+" class="([^"]*)"/g)].every((m) => m[1].includes('min-h-14'))).toBe(true);
  });

  it('a worker with a sign-in is told the tab is not theirs, and nothing is asked of the server', () => {
    const html = asViewer(() => screen());
    expect(textOf(html)).toBe('Leaves are for admins and operatorsAsk an admin of your factory about your leave.');
    expect(html).not.toContain('data-leave=');
  });

  it('nobody away, nothing coming: said in words; a holiday today is the headline', () => {
    const none = screen(answer({ leaves: [] }));
    expect(textOf(none)).toContain('Nobody is on leave today');
    expect(textOf(none).startsWith('Nobody is on leave today')).toBe(true);   // a tick before it, not a nought in a circle
    expect(textOf(screen()).startsWith('1')).toBe(true);                      // one away: their number is the badge
    expect(textOf(none)).toContain('No leave is coming up.');
    expect(none).not.toContain('data-leaves-over');
    const holiday = screen(answer({ leaves: [leave({ everybody: true, worker_id: null, name: null, employee_code: null, note: 'Diwali' })] }));
    expect(textOf(holiday)).toContain('Holiday today: everybody is on leave');
    expect(rows(holiday)).toEqual([[1, 'now', 'Everybody (holiday)', 'Fri, 18 Dec', 'Diwali']]);
  });

  it('while it loads: the skeleton; when it cannot: that is said, with the way to try again', () => {
    expect(screen(null)).toContain('animate-pulse');
    const failedHtml = render(<TeamLeaves />, failed(attendanceKeys.leaves(F), new Error('network')));
    expect(textOf(failedHtml)).toContain('Could not load the leaves.');
  });

  it('a new leave: who (the workers by name, then everybody), today chosen, why if anybody wants to say; nothing to save until somebody is chosen', () => {
    const html = render(<AddLeaveSheet data={answer()} onClose={noop} />);
    expect(html).toContain('data-sheet="Add a leave"');
    // nobody is chosen to start with (a first line that cannot be picked says so), then the workers by name, then everybody
    expect(html).toMatch(/<option value="" disabled=""[^>]*>Choose a worker<\/option>/);
    expect(optionsOf(html, 'Who').map((o) => [o[0], o[1]])).toEqual([['ravi', 'Ravi (E-7)'], ['sita', 'Sita'], ['*', 'Everybody (holiday)']]);
    expect([...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-leave-pick="([a-z]+)"[^>]*>([^<]*)<\/button>/g)].map((m) => [m[2], m[3], m[1] === 'true']))
      .toEqual([['today', 'Today', true], ['tomorrow', 'Tomorrow', false], ['other', 'Other days', false]]);
    expect(html).not.toContain('type="date"');
    expect(html).toContain('data-leave-chosen="2026-12-18/2026-12-18"');
    expect(textOf(html)).toContain('Fri, 18 Dec');
    expect(html).toMatch(/<input[^>]*aria-label="Why \(optional\)"[^>]*maxLength="200"|<input[^>]*maxLength="200"[^>]*aria-label="Why \(optional\)"/);
    expect(textOf(html)).toContain('On these days they get no reminder to punch, and are not listed as not come.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Save<\/button>/);
    expect([...html.matchAll(/data-leave-pick="[a-z]+" class="([^"]*)"/g)].map((m) => m[1].includes('h-11'))).toEqual([true, true, true]);
  });

  it('one leave opened: its days, where it stands, why, who put it down; an admin or operator can take it back, our staff cannot', () => {
    const sita = answer().leaves[2];
    const html = render(<LeaveSheet leave={sita} today={TODAY} canWrite onClose={noop} />);
    expect(html).toContain('data-sheet="Leave of Sita"');
    expect([...html.matchAll(/<dt[^>]*>([^<]*)<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [m[1], textOf(m[2])])).toEqual([
      ['Days', 'Sat, 19 Dec to Mon, 21 Dec · 3 days'], ['Status', 'Coming'], ['Why', 'sister&#x27;s wedding'], ['Put down by', 'meena · 17 Dec'],
    ]);
    expect(html).toMatch(/<button[^>]*data-leave-back[^>]*>Take this leave back<\/button>/);
    expect(textOf(html)).toContain('Taken back, they are expected and reminded again on these days.');
    for (const made_by of ['owner@example.in', null]) expect(textOf(render(<LeaveSheet leave={{ ...sita, made_by }} today={TODAY} canWrite onClose={noop} />))).toContain('Put down byAdmin · 17 Dec');
    const read = render(<LeaveSheet leave={sita} today={TODAY} canWrite={false} onClose={noop} />);
    expect(read).not.toContain('data-leave-back');
    const over = render(<LeaveSheet leave={answer().leaves[0]} today={TODAY} canWrite onClose={noop} />);
    expect(textOf(over)).toContain('This leave is over. Taken back, it is no longer listed.');
    expect(render(<LeaveSheet leave={answer().leaves[3]} today={TODAY} canWrite onClose={noop} />)).toContain('data-sheet="Leave of Everybody (holiday)"');
  });

  it('Attendance says who is on leave today in one quiet line, which leads to Leaves for those who have the tab', () => {
    const page = (data: AttendanceToday) => render(<TeamToday />, (c) => c.setQueryData(attendanceKeys.today(F), data));
    const admin = page(today({ on_leave: 2 }));
    const line = /<a ([^>]*data-on-leave="2"[^>]*)>([\s\S]*?)<\/a>/.exec(admin);
    expect(line?.[1]).toContain('href="/attendance/leaves"');
    expect(textOf(line?.[2] ?? '')).toBe('2 workers are on leave today');
    expect(page(today({ on_leave: 1 }))).toContain('1 worker is on leave today');
    // nobody away, or a server that says nothing of leaves: no line
    expect(page(today({ on_leave: 0 }))).not.toContain('data-on-leave');
    expect(page(today())).not.toContain('data-on-leave');
    // a worker reads it, and is led nowhere
    const worker = asViewer(() => page(today({ on_leave: 2 })));
    expect(worker).toMatch(/<p [^>]*data-on-leave="2"[^>]*>2 workers are on leave today<\/p>/);
    expect(hrefs(worker)).not.toContain('/attendance/leaves');
  });

  it('in Hindi and Gujarati', () => {
    const hindi = screen(answer(), hi);
    expect(textOf(hindi)).toContain('आज 1 कारीगर छुट्टी पर है');
    expect(textOf(hindi)).toContain('छुट्टी जोड़ें');
    expect(rows(hindi).map((r) => r[2])).toEqual(['RaviE-7', 'Sita', 'सब लोग (छुट्टी का दिन)']);
    expect(rows(hindi)[1][3]).toBe('शनि, 19 दिस॰ से सोम, 21 दिस॰ · 3 दिन');
    const sheetHi = render(<AddLeaveSheet data={answer()} onClose={noop} />, () => {}, hi);
    expect(sheetHi).toContain('data-sheet="छुट्टी जोड़ें"');
    expect(sheetHi).toContain('>कारीगर चुनें</option>');
    expect(optionsOf(sheetHi, 'कौन').map((o) => o[1])).toEqual(['Ravi (E-7)', 'Sita', 'सब लोग (छुट्टी का दिन)']);
    const gujarati = screen(answer(), gu, 'gu');
    expect(textOf(gujarati)).toContain('આજે 1 કારીગર રજા પર છે');
    expect(textOf(gujarati)).toContain('રજા ઉમેરો');
    nav.pathname = '/attendance/leaves';
    expect(render(<TeamAppShell factoryId={F} base="/attendance"><p /></TeamAppShell>, () => {}, hi)).toContain('>छुट्टियाँ</span>');
    expect(render(<TeamAppShell factoryId={F} base="/attendance"><p /></TeamAppShell>, () => {}, gu, 'gu')).toContain('>રજાઓ</span>');
  });
});

describe('a worker\'s shift for one day', () => {
  // The server takes days from 17 Dec: today is Friday 18 Dec 2026.
  const RANGE = { from: '2026-12-17', to: '2027-02-16' };
  const noop = () => {};
  const ravi = worker({ shift_id: 'A', role: 'Machine Operator', department: 'Cutting' });
  const moved = worker({
    shift_id: 'A',
    shift_days: [
      { day: '2026-12-10', shift_id: 'B' },   // over: the server would not list it; it is not shown either way
      { day: '2026-12-18', shift_id: 'B' }, { day: '2026-12-19', shift_id: null }, { day: '2026-12-22', shift_id: 'A' },
    ],
  });
  const block = (w: TeamWorker, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') => render(
    <DayShiftBlock worker={w} shifts={SHIFTS} range={RANGE} onOpen={noop} />, () => {}, messages, locale,
  );
  const sheetOf = (w: TeamWorker, day: string | null, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') => render(
    <DayShiftSheet worker={w} shifts={SHIFTS} range={RANGE} day={day} onClose={noop} />, () => {}, messages, locale,
  );
  /** Each listed day: [day, its words, sun | moon | null, what is written for its shift]. */
  const dayRows = (html: string) => [...html.matchAll(/<button type="button" data-shift-day="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => {
    const parts = /^<span[^>]*>([\s\S]*?)<\/span>([\s\S]*)$/.exec(m[2]);
    return [m[1], textOf(parts?.[1] ?? ''), /data-shift-sign="([a-z]+)"/.exec(parts?.[2] ?? '')?.[1] ?? null, textOf(parts?.[2] ?? '')];
  });
  /** The three day choices: [which, its words, chosen]. */
  const picks = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" data-day-pick="([a-z]+)"[^>]*>([^<]*)<\/button>/g)]
    .map((m) => [m[2], m[3], m[1] === 'true']);
  /** The shift chosen in the sheet: its id ('' is "No shift"); null when none is. */
  const shiftChosen = (html: string) => /<button type="button" aria-pressed="true"(?: aria-label="[^"]*")? data-shift-choice="([^"]*)"/.exec(html)?.[1] ?? null;
  const saveOff = (html: string, words = 'Save') => new RegExp(`<button[^>]*disabled=""[^>]*>${words}</button>`).test(html);

  it('nothing set: one line says so, with the way to set a day', () => {
    const html = block(ravi);
    expect(textOf(html)).toBe('Shift for one dayChangeOn their usual shift every day.');
    expect(html).toMatch(/<button[^>]*data-day-shift-new[^>]*>Change<\/button>/);
    expect(dayRows(html)).toEqual([]);
  });

  it('each day with a shift of its own: the day in words, always with its date; a sun, a moon, or "No shift"; a day that is over is not listed', () => {
    expect(dayRows(block(moved))).toEqual([
      ['2026-12-18', 'Today · Fri, 18 Dec', 'moon', ''],
      ['2026-12-19', 'Tomorrow · Sat, 19 Dec', null, 'No shift'],
      ['2026-12-22', 'Tue, 22 Dec', 'sun', ''],
    ]);
    expect(textOf(block(moved))).not.toContain('On their usual shift every day.');
  });

  it('each listed day is big enough for a thumb, and opens to be changed or taken back', () => {
    const html = block(moved);
    expect([...html.matchAll(/data-shift-day="[^"]*" class="([^"]*)"/g)].every((m) => m[1].includes('min-h-11'))).toBe(true);
  });

  it('nothing at all where the server does not take a day\'s shift yet, or the factory has no shifts', () => {
    expect(render(<DayShiftBlock worker={moved} shifts={SHIFTS} range={undefined} onOpen={noop} />)).toBe('');
    expect(render(<DayShiftBlock worker={moved} shifts={[]} range={RANGE} onOpen={noop} />)).toBe('');
    expect(render(<DayShiftBlock worker={moved} shifts={undefined} range={RANGE} onOpen={noop} />)).toBe('');
  });

  it('in the admin\'s sheet of a worker it comes after their details and before their fingers', () => {
    const html = render(<ManageWorkerSheet worker={moved} shifts={SHIFTS} shiftDays={RANGE} simulated={false} onEdit={noop} onDayShift={noop} onRegister={noop} onClose={noop} />);
    const at = (mark: string) => html.indexOf(mark);
    expect(at('data-details-block')).toBeGreaterThan(-1);
    expect(at('data-day-shifts')).toBeGreaterThan(at('data-details-block'));
    expect(at('>Fingers<')).toBeGreaterThan(at('data-day-shifts'));
    expect(dayRows(html)).toHaveLength(3);
    // a sheet opened without the way to set a day (a screen from before this) has no such block
    expect(render(<ManageWorkerSheet worker={moved} shifts={SHIFTS} shiftDays={RANGE} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />)).not.toContain('data-day-shifts');
  });

  it('the sheet opens on today, on the shift they are on already: nothing to save yet, nothing to take back', () => {
    const html = sheetOf(ravi, null);
    expect(html).toContain('data-sheet="Shift of Ravi for one day"');
    expect(picks(html)).toEqual([['today', 'Today', true], ['tomorrow', 'Tomorrow', false], ['other', 'Another day', false]]);
    expect(html).not.toContain('type="date"');
    expect(html).toContain('data-day-chosen="2026-12-18"');
    expect(textOf(html)).toContain('Today · Fri, 18 Dec');
    expect(shiftChosen(html)).toBe('A');
    expect(saveOff(html)).toBe(true);
    expect(html).not.toContain('data-day-shift-back');
    expect(textOf(html)).toContain('For that day only. Their usual shift does not change.');
  });

  it('each choice is big enough for a thumb', () => {
    const html = sheetOf(ravi, null);
    expect([...html.matchAll(/data-day-pick="[a-z]+" class="([^"]*)"/g)].map((m) => m[1].includes('h-11'))).toEqual([true, true, true]);
  });

  it('opened on a day of its own: the calendar holds it between the days that can be set, its shift is chosen, and it can be put back', () => {
    const html = sheetOf(moved, '2026-12-22');
    expect(picks(html).map((p) => [p[0], p[2]])).toEqual([['today', false], ['tomorrow', false], ['other', true]]);
    expect(html).toMatch(/<input[^>]*type="date"[^>]*>/);
    const calendar = /<input[^>]*type="date"[^>]*>/.exec(html)?.[0] ?? '';
    expect(calendar).toContain('min="2026-12-17"');
    expect(calendar).toContain('max="2027-02-16"');
    expect(calendar).toContain('value="2026-12-22"');
    expect(textOf(html)).toContain('Tue, 22 Dec');
    expect(shiftChosen(html)).toBe('A');
    expect(saveOff(html)).toBe(true);   // it says that already
    expect(html).toMatch(/<button[^>]*data-day-shift-back[^>]*>Back to their usual shift<\/button>/);
  });

  it('today with a night shift of its own opens on the moon; a day put on no shift opens on "No shift"', () => {
    const tonight = sheetOf(moved, '2026-12-18');
    expect(picks(tonight).find((p) => p[2])?.[0]).toBe('today');
    expect(shiftChosen(tonight)).toBe('B');
    expect(tonight).toContain('data-day-shift-back');
    const off = sheetOf(moved, '2026-12-19');
    expect(picks(off).find((p) => p[2])?.[0]).toBe('tomorrow');
    expect(shiftChosen(off)).toBe('');
    expect(off).toContain('data-day-shift-back');
  });

  it('a day that cannot be set says which days can, and cannot be saved or taken back', () => {
    const html = sheetOf(moved, '2026-12-10');
    expect(html).toContain('data-day-chosen=""');
    expect(textOf(html)).toContain('Choose a day from 17 Dec to 16 Feb.');
    expect(saveOff(html)).toBe(true);
    expect(html).not.toContain('data-day-shift-back');
  });

  it('in Hindi and Gujarati: every word of it in the person\'s language, the date in theirs too', () => {
    const hindi = sheetOf(moved, '2026-12-19', hi);
    expect(hindi).toContain('data-sheet="Ravi की एक दिन की शिफ्ट"');
    expect(picks(hindi).map((p) => p[1])).toEqual(['आज', 'कल', 'कोई और दिन']);
    expect(textOf(hindi)).toContain('सिर्फ़ उसी दिन के लिए। रोज़ की शिफ्ट नहीं बदलती।');
    expect(hindi).toMatch(/<button[^>]*data-day-shift-back[^>]*>रोज़ की शिफ्ट पर वापस<\/button>/);
    expect(textOf(hindi)).toMatch(/कल · शनि, 19 दिस॰/);
    expect(textOf(block(ravi, hi))).toBe('एक दिन की शिफ्टबदलेंहर दिन अपनी रोज़ की शिफ्ट पर।');
    expect(textOf(sheetOf(moved, '2026-12-10', hi))).toContain('17 दिस॰ से 16 फ़र॰ के बीच का दिन चुनें।');

    const gujarati = sheetOf(moved, '2026-12-19', gu, 'gu');
    expect(gujarati).toContain('data-sheet="Ravi ની એક દિવસની શિફ્ટ"');
    expect(picks(gujarati).map((p) => p[1])).toEqual(['આજે', 'આવતીકાલે', 'બીજો કોઈ દિવસ']);
    expect(gujarati).toMatch(/<button[^>]*data-day-shift-back[^>]*>રોજની શિફ્ટ પર પાછા<\/button>/);
    expect(dayRows(block(moved, gu, 'gu')).map((r) => r[3])).toEqual(['', 'કોઈ શિફ્ટ નહીં', '']);
    expect(textOf(block(ravi, gu, 'gu'))).toBe('એક દિવસની શિફ્ટબદલોદરરોજ પોતાની રોજની શિફ્ટ પર.');
  });
});

describe('presence punches (the owner, 2026-12-24: "multiple punces within shifts to determine if employees are present")', () => {
  const DAY = '2026-12-18';
  const noop = () => {};
  const punch = (clock: string, state: PresencePunch['state'], at: string | null = null, over: Partial<PresencePunch> = {}): PresencePunch => ({
    due_at: ist(DAY, clock), state, at: at && ist(DAY, at), uncertain: false, ...over,
  });
  /** What a row's marks say: [made count, each missed mark, open]. */
  const marksOf = (html: string) => ({
    made: /data-presence-made="(\d+)"/.exec(html)?.[1] ?? null,
    missed: [...html.matchAll(/<span class="[^"]*" data-presence-missed="[^"]*" aria-label="([^"]*)">/g)].map((m) => m[1]),
    open: /data-presence-open="[^"]*"[^>]*>([^<]*)</.exec(html)?.[1] ?? null,
  });

  describe('on a row', () => {
    it('a tick with how many were made, a cross with the time of each one missed, "Punch due" while one is open', () => {
      const html = render(<PresenceMarks checks={[punch('10:00', 'made', '10:04'), punch('12:00', 'missed'), punch('14:00', 'made', '14:02'), punch('16:00', 'open')]} day={DAY} />);
      expect(marksOf(html)).toEqual({ made: '2', missed: ['Not present at 12:00 pm'], open: 'Punch due' });
      expect(textOf(html)).toBe('212:00 pmPunch due');
      expect(html).toContain('aria-label="Present 2 times"');
      expect(html).toMatch(/data-presence-missed="[^"]*"[^>]*>[\s\S]*?12:00 pm/);
    });

    it('a missed one is red; one made is green; one that is open is amber', () => {
      const html = render(<PresenceMarks checks={[punch('10:00', 'made', '10:04'), punch('12:00', 'missed'), punch('14:00', 'open')]} day={DAY} />);
      expect(html).toMatch(/class="[^"]*text-emerald-700[^"]*" data-presence-made/);
      expect(html).toMatch(/class="[^"]*text-red-700[^"]*" data-presence-missed/);
      expect(html).toMatch(/class="[^"]*text-amber-800[^"]*" data-presence-open/);
    });

    it('one made late or missed: what they cost in all, once, in amber (the owner, 2026-12-28: "penalty of duration after 4pm")', () => {
      const checks = [punch('12:00', 'missed', null, { penalty_min: 240 }), punch('16:00', 'made', '16:40', { late: true, penalty_min: 40 })];
      const html = render(<PresenceMarks checks={checks} day={DAY} penalty={280} />);
      expect(textOf(html)).toBe('112:00 pm4 h 40 m penalty');                     // made late is made: the tick counts it
      expect(html).toMatch(/class="[^"]*text-amber-800[^"]*" data-penalty="280"/);
      for (const none of [0, undefined]) expect(render(<PresenceMarks checks={checks} day={DAY} penalty={none} />)).not.toContain('data-penalty');
      expect(textOf(render(<PresenceMarks checks={checks} day={DAY} penalty={40} />, () => {}, hi))).toMatch(/40 \S+ पेनल्टी$/);
      expect(textOf(render(<PresenceMarks checks={checks} day={DAY} penalty={40} />, () => {}, gu, 'gu'))).toMatch(/40 \S+ પેનલ્ટી$/);
    });

    it('many missed are counted, not listed: a row stays one line on a phone', () => {
      const html = render(<PresenceMarks checks={[punch('09:00', 'missed'), punch('10:00', 'missed'), punch('11:00', 'missed'), punch('12:00', 'made', '12:01')]} day={DAY} />);
      expect(marksOf(html)).toEqual({ made: '1', missed: ['Not present 3 times'], open: null });
      expect(textOf(html)).toBe('13');
      const two = render(<PresenceMarks checks={[punch('09:00', 'missed'), punch('10:00', 'missed')]} day={DAY} />);
      expect(marksOf(two)).toEqual({ made: null, missed: ['Not present at 09:00 am', 'Not present at 10:00 am'], open: null });
      expect(render(<PresenceMarks checks={[punch('09:00', 'made', '09:01')]} day={DAY} />)).toContain('aria-label="Present 1 time"');
    });

    it('one due on another day than the row\'s (a night shift after midnight) carries its date', () => {
      const html = render(<PresenceMarks checks={[{ due_at: ist('2026-12-19', '02:00'), state: 'missed', at: null, uncertain: false }]} day={DAY} />);
      expect(marksOf(html).missed).toEqual(['Not present at 19 Dec, 02:00 am']);
    });

    it('nothing where there is nothing to say: none asked yet, a factory with none, a server from before them', () => {
      expect(render(<PresenceMarks checks={[]} day={DAY} />)).toBe('');
      expect(render(<PresenceMarks checks={undefined} day={DAY} />)).toBe('');
      // a factory with no presence punches: what coming late cost is said all the same (2026-12-31)
      expect(textOf(render(<PresenceMarks checks={undefined} day={DAY} penalty={43} />))).toBe('43 m penalty');
      expect(render(<PresenceMarks checks={undefined} day={DAY} penalty={0} />)).toBe('');
    });

    it('in Hindi and Gujarati', () => {
      const list = [punch('10:00', 'made', '10:04'), punch('12:00', 'missed'), punch('14:00', 'open')];
      const inHindi = render(<PresenceMarks checks={list} day={DAY} />, () => {}, hi);
      expect(inHindi).toContain('aria-label="1 बार हाज़िर"');
      expect(inHindi).toMatch(/aria-label="[^"]* पर हाज़िर नहीं"/);
      expect(inHindi).toContain('पंच करना है');
      const inGujarati = render(<PresenceMarks checks={list} day={DAY} />, () => {}, gu, 'gu');
      expect(inGujarati).toContain('aria-label="1 વાર હાજર"');
      expect(inGujarati).toContain('પંચ કરવાનો છે');
    });
  });

  describe('on Attendance, a worker\'s days and a day\'s sheet', () => {
    it('a worker\'s row of today carries theirs; a row without any carries nothing, and the hours beside are as they were', () => {
      const withChecks = today({
        checks: { minutes: 15, live: true },
        workers: [
          row({ checks: [punch('10:00', 'made', '10:04'), punch('12:00', 'missed'), punch('14:00', 'missed')] }),
          row({ worker_id: 'sita', name: 'Sita', status: 'left', in_at: ist(DAY, '09:05'), out_at: ist(DAY, '13:00'), minutes: 235, checks: [] }),
        ],
        counts: { total: 2, in: 1, left: 1, not_come: 0, exit_missing: 0 },
      });
      const draw = (data: AttendanceToday, status: TodayStatus) => render(<TodayWorkers today={data} base="/attendance" picked={status} onPick={noop} filter={NO_FILTER} onFilter={noop} />);
      const inRow = draw(withChecks, 'in');
      expect(marksOf(inRow)).toEqual({ made: '1', missed: ['Not present at 12:00 pm', 'Not present at 02:00 pm'], open: null });
      expect(inRow).not.toContain('data-penalty');                              // a server from before penalties
      const costly = { ...withChecks, workers: withChecks.workers.map((w, i) => ({ ...w, penalty_min: i === 0 ? 180 : 0 })) };
      expect(textOf(draw(costly, 'in'))).toContain('02:00 pm3 h penalty');
      expect(draw(costly, 'left')).not.toContain('data-penalty');
      const leftRow = draw(withChecks, 'left');
      expect(leftRow).not.toContain('data-presence');
      expect(textOf(leftRow)).toContain('3 h 55 m');
      // the factory has none: the same rows, with no mark at all
      const without = today({ workers: withChecks.workers.map(({ checks: _c, ...w }) => w), counts: withChecks.counts });
      expect(draw(without, 'in')).not.toContain('data-presence');
    });

    it('a day of the worker\'s month carries its own', () => {
      nav.search = '';
      const data: WorkerDays = { ...month(), checks: { minutes: 15, live: true } };
      data.days = data.days.map((d, i) => (i === 0 ? { ...d, checks: [{ due_at: ist(d.day, '14:00'), state: 'missed', at: null, uncertain: false }] } : d));
      const html = render(<WorkerMonth workerId="ravi" />, (c) => c.setQueryData(attendanceKeys.workerDays(F, 'ravi', MONTH), data));
      expect(marksOf(html)).toEqual({ made: null, missed: ['Not present at 02:00 pm'], open: null });
      expect(html.match(/data-presence="true"/g)).toHaveLength(1);              // the other days have none
      expect(render(<WorkerMonth workerId="ravi" />, (c) => c.setQueryData(attendanceKeys.workerDays(F, 'ravi', MONTH), month()))).not.toContain('data-presence');
    });

    it('a day\'s sheet lists each: when it was due and what became of it; hours are said not to change', () => {
      const list = [punch('10:00', 'made', '10:04'), punch('12:00', 'missed'), punch('14:00', 'made', '14:02', { uncertain: true }), punch('16:00', 'open')];
      const html = render(<PresenceList checks={list} day={DAY} minutes={15} />);
      const rows = [...html.matchAll(/<li class="[^"]*" data-presence-row="([a-z]+)">([\s\S]*?)<\/li>/g)].map((m) => [m[1], textOf(m[2])]);
      expect(rows).toEqual([
        ['made', '10:00 amPresent at 10:04 am'],
        ['missed', '12:00 pmNot present'],
        ['made', '02:00 pmPresent at 02:02 pmTime not certain'],
        ['open', '04:00 pmPunch due until 04:15 pm'],
      ]);
      expect(textOf(html)).toContain('Presence punches');
      expect(textOf(html)).toContain('Shown only: a presence punch that was missed does not change the hours.');
      // the factory has none any more: what was made is still listed, and one open has no "until"
      expect(textOf(render(<PresenceList checks={[punch('16:00', 'open')]} day={DAY} />))).toContain('04:00 pmPunch due');
      expect(render(<PresenceList checks={[]} day={DAY} minutes={15} />)).toBe('');
      expect(render(<PresenceList checks={undefined} day={DAY} />)).toBe('');
    });

    it('a day\'s sheet says what each one made late or missed cost, and an admin can say they were present all the same', () => {
      const list = [
        punch('08:00', 'made', '08:04'), punch('12:00', 'missed', null, { penalty_min: 170, penalty_to: ist(DAY, '14:50') }),
        punch('16:00', 'made', '16:40', { late: true, penalty_min: 40, penalty_to: ist(DAY, '16:40') }),
        punch('19:00', 'missed', null, { penalty_min: 25, penalty_to: ist(DAY, '19:25'), running: true }),
      ];
      const rowsOf_ = (html: string) => [...html.matchAll(/<li class="[^"]*" data-presence-row="([a-z]+)">([\s\S]*?)<\/li>/g)].map((m) => textOf(m[2]));
      const reader = render(<PresenceList checks={list} day={DAY} minutes={15} />);
      expect(rowsOf_(reader)).toEqual([
        '08:00 amPresent at 08:04 am', '12:00 pmNot present2 h 50 m penalty', '04:00 pmPresent at 04:40 pm40 m penalty', '07:00 pmNot present25 m penalty so far',
      ]);
      expect(textOf(reader)).toContain('A penalty runs from when the punch was due until the worker touches the terminal again. It is only shown: the hours do not change.');
      expect(textOf(reader)).not.toContain('Shown only:');
      expect(reader).not.toContain('<button');                                  // somebody who only reads
      const admin = render(<PresenceList checks={list} day={DAY} minutes={15} onDecide={noop} />);
      expect([...admin.matchAll(/data-was-present="([^"]+)"/g)].map((m) => m[1])).toEqual(['12:00', '16:00', '19:00'].map((c) => ist(DAY, c)));   // not where there is no penalty
      const hindi = textOf(render(<PresenceList checks={list} day={DAY} minutes={15} />, () => {}, hi));
      expect(hindi).toContain('अब तक');
      expect(hindi).toContain('घंटे नहीं बदलते');
    });

    it('missed at the gate, then said present by an admin (To fix): present, marked "By hand"', () => {
      const html = render(<PresenceList checks={[punch('12:00', 'made', null, { by_hand: true }), punch('14:00', 'missed', null, { reviewed: true })]} day={DAY} minutes={15} />);
      const rows = [...html.matchAll(/<li class="[^"]*" data-presence-row="([a-z]+)">([\s\S]*?)<\/li>/g)].map((m) => [m[1], textOf(m[2])]);
      expect(rows).toEqual([['made', '12:00 pmPresent at 12:00 pmBy hand'], ['missed', '02:00 pmNot present']]);
      expect(html.match(/data-by-hand="true"/g)).toHaveLength(1);
    });

    it('a penalty somebody took away is said: how late it was, who did, and it can be put back (the owner, 2026-12-31: "no penalty even after i punched at 11:43?")', () => {
      const removed = (minutes: number, by: string | null) => ({ removed: { minutes, by, at: ist(DAY, '23:59') } });
      const list = [
        punch('11:00', 'made', '11:43', removed(43, null)),                                  // made late, by an admin who signs in with an email
        punch('14:00', 'made', null, { by_hand: true, ...removed(180, 'Vikram Singh') }),    // missed at the gate
        punch('16:00', 'made', '16:02'), punch('17:00', 'made', null, { by_hand: true, ...removed(0, null) }),
      ];
      const rows = (html: string) => [...html.matchAll(/<li class="[^"]*" data-presence-row="([a-z]+)">([\s\S]*?)<\/li>/g)].map((m) => textOf(m[2]));
      const reader = render(<PresenceList checks={list} day={DAY} minutes={15} />);
      expect(rows(reader)).toEqual([
        '11:00 amPresent at 11:43 am43 m late, penalty removed by Admin', '02:00 pmPresent at 02:00 pmBy hand3 h penalty removed by Vikram Singh',
        '04:00 pmPresent at 04:02 pm', '05:00 pmPresent at 05:00 pmBy hand',                 // it had cost nothing: nothing to say, nothing to put back
      ]);
      expect(reader).not.toContain('<button');
      const admin = render(<PresenceList checks={list} day={DAY} minutes={15} onDecide={noop} />);
      expect([...admin.matchAll(/data-put-back="([^"]+)">([^<]*)</g)].map((m) => [m[1], m[2]])).toEqual(['11:00', '14:00'].map((c) => [ist(DAY, c), 'Put the penalty back']));
      expect(admin).not.toContain('data-was-present');
      for (const [messages, locale] of [[hi, 'hi'], [gu, 'gu']] as const) {
        const text = textOf(render(<PresenceList checks={list} day={DAY} minutes={15} onDecide={noop} />, () => {}, messages, locale));
        expect(text).toContain(messages['Put the penalty back']);
        expect(text).toContain(messages.Admin);
        expect(text).not.toMatch(/penalty|Admin/i);
      }
    });

    it('the sheet in Hindi', () => {
      const html = render(<PresenceList checks={[punch('12:00', 'missed'), punch('14:00', 'made', '14:02')]} day={DAY} minutes={15} />, () => {}, hi);
      expect(textOf(html)).toContain('हाज़िरी के पंच');
      expect(textOf(html)).toContain('हाज़िर नहीं');
      expect(textOf(html)).toMatch(/पर हाज़िर/);
    });
  });

  describe('how many presence punches a shift a worker is asked for', () => {
    const LABEL = 'Presence punches in a shift';
    const field = (w: TeamWorker, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') => render(<PunchAlertField worker={w} />, () => {}, messages, locale);
    const lower = (html: string) => textOf(html).toLowerCase();

    it('once, twice, thrice, up to 8 times (the owner, 2026-12-29), and everybody starts on once', () => {
      const html = field(worker({ shift_id: 'A', check_choices: TWELVE }));
      expect(optionsOf(html, LABEL)).toEqual([
        ['1', 'Once', true], ['2', 'Twice', false], ['3', 'Thrice', false], ['4', '4 times', false],
        ['5', '5 times', false], ['6', '6 times', false], ['7', '7 times', false], ['8', '8 times', false],
      ]);
      expect(textOf(html)).toContain('Presence punches in a shift');
      expect(textOf(html)).toContain('One they miss or make late has a penalty, shown beside their hours; the hours do not change.');
      expect(textOf(html)).not.toMatch(/Every \d hour/);
    });

    it('with the times worked out for their own shift: once after 6 hours of twelve, twice every 4', () => {
      expect(lower(field(worker({ check_times: 1, check_choices: TWELVE })))).toContain('at 02:00 pm');
      const twice = field(worker({ check_times: 2, check_choices: TWELVE }));
      expect(chosenOf(twice, LABEL)).toBe('Twice');
      expect(lower(twice)).toContain('at 12:00 pm, 04:00 pm');
      expect(twice).not.toContain('data-punch-waiting');
      // the same choice in a shift of eight hours: other times
      const eight = { times: [{ times: 1, at: ['13:00'], ready: true }, { times: 2, at: ['11:40', '14:20'], ready: true }], now: { times: 2, at: ['11:40', '14:20'] } };
      expect(lower(field(worker({ check_times: 2, check_choices: eight })))).toContain('at 11:40 am, 02:20 pm');
    });

    it('one the terminal cannot ask yet: kept, with what it asks until it is updated', () => {
      const html = field(worker({ check_times: 5, check_choices: OLDER }));
      expect(chosenOf(html, LABEL)).toBe('5 times');
      expect(lower(html)).toContain('at 10:00 am, 12:00 pm, 02:00 pm, 04:00 pm, 06:00 pm');
      expect(lower(html)).toContain('this starts once the terminal is updated to 2.11.5. until then: thrice, at 11:00 am, 02:00 pm, 05:00 pm.');
      const none = field(worker({ check_times: 1, check_choices: { times: [{ times: 1, at: ['11:30'], ready: false }], now: { times: 0, at: [] } } }));
      expect(textOf(none)).toContain('This starts once the terminal is updated to 2.11.5. Until then none is asked.');
      const noShift = field(worker({ check_times: 2, check_choices: { times: [{ times: 1, at: [], ready: true }, { times: 2, at: [], ready: false }], now: { times: 1, at: [] } } }));
      expect(textOf(noShift)).toContain('Until then: Once.');
    });

    it('a worker on no shift: the times follow the one they come in on', () => {
      const html = field(worker({ check_times: 2, check_choices: { times: [{ times: 1, at: [], ready: true }, { times: 2, at: [], ready: true }], now: { times: 2, at: [] } } }));
      expect(textOf(html)).toContain('The times follow the shift they come in on.');
    });

    it('a shift with no room for one is said in words; a server from before the counts shows nothing', () => {
      const html = field(worker({ check_choices: { times: [], now: { times: 0, at: [] } } }));
      expect(html).toContain('data-punch-alert="none"');
      expect(html).not.toContain('<select');
      expect(textOf(html)).toContain('This shift is too short for a presence punch.');
      expect(field(worker({ check_choices: {} }))).not.toContain('data-punch-alert');
      expect(field(worker({}))).not.toContain('data-punch-alert');
    });

    it('in Hindi and Gujarati', () => {
      const w = worker({ check_times: 5, check_choices: OLDER });
      const inHindi = field(w, hi);
      expect(optionsOf(inHindi, 'एक शिफ्ट में हाज़िरी के पंच').map((o) => o[1])).toEqual(['एक बार', 'दो बार', 'तीन बार', '4 बार', '5 बार', '6 बार', '7 बार', '8 बार']);
      expect(textOf(inHindi)).toContain('यह टर्मिनल के 2.11.5 पर अपडेट होने के बाद शुरू होगा। तब तक: तीन बार,');
      const inGujarati = field(w, gu, 'gu');
      expect(optionsOf(inGujarati, 'એક શિફ્ટમાં હાજરીના પંચ').map((o) => o[1])).toEqual(['એક વાર', 'બે વાર', 'ત્રણ વાર', '4 વાર', '5 વાર', '6 વાર', '7 વાર', '8 વાર']);
      expect(textOf(inGujarati)).toContain('ત્યાં સુધી: ત્રણ વાર,');
    });

    it('is in a worker\'s sheet where the factory has presence punches: for its admin and for its operator', () => {
      const w = worker({ shift_id: 'A', check_times: 3, check_choices: TWELVE });
      const sheetOf = (presence: boolean, who: TeamWorker = w) => render(
        <ManageWorkerSheet worker={who} shifts={SHIFTS} presence={presence} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />,
      );
      expect(chosenOf(sheetOf(true), LABEL)).toBe('Thrice');
      expect(chosenOf(asOperator(() => sheetOf(true)), LABEL)).toBe('Thrice');
      // a factory with none: nothing to set, so nothing is asked
      expect(sheetOf(false)).not.toContain('data-punch-alert');
      expect(render(<ManageWorkerSheet worker={w} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />)).not.toContain('data-punch-alert');
      // somebody who left is asked for none
      expect(sheetOf(true, worker({ status: 'left', left_at: ist('2026-12-10', '10:00'), check_choices: TWELVE }))).not.toContain('data-punch-alert');
    });

    it('the Workers page hands the sheet whether the factory has them', () => {
      // the list itself does not change with them: a worker's row says nothing of their hours
      const list = (data: AttendanceWorkers) => render(<TeamWorkers />, (c) => c.setQueryData(attendanceKeys.workers(F), data));
      const on = list(workers({ checks: { minutes: 15, live: true } }));
      const off = list(workers());
      expect(textOf(on)).toBe(textOf(off));
    });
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

  it('each day says how late its first entry was (the owner, 2026-12-25: "here also i want how much late i was")', () => {
    const data = month();
    data.days = data.days.map((d, i) => ({ ...d, late_min: i === 0 ? 117 : null }));
    const html = screen(data);
    const rows = [...html.matchAll(/<button[^>]*data-day="([^"]+)">([\s\S]*?)<\/button>/g)].map((m) => [m[1], /data-late="(\d+)"/.exec(m[2])?.[1] ?? null]);
    expect(rows.find(([day]) => day === data.days[0].day)).toEqual([data.days[0].day, '117']);
    expect(rows.filter(([, late]) => late !== null)).toHaveLength(1);          // on time: nothing said
    expect(textOf(html)).toContain('1 h 57 m late');
    expect(screen()).not.toContain('data-late');                               // a server from before it: nothing drawn
  });

  it('under the name: their shift (its sun or moon, not its name), profile and department, those they have', () => {
    const line = (html: string) => {
      const found = /<p class="[^"]*" data-details="true">([\s\S]*?)<\/p>/.exec(html)?.[1];
      return found === undefined ? null : [/data-shift-sign="([a-z]+)"/.exec(found)?.[1] ?? null, textOf(found)];
    };
    const withDetails = { ...month(), shifts: SHIFTS, worker: { ...month().worker, role: 'Machine Operator', department: 'Cutting', shift_id: 'B', shift_name: 'Night Shift' } };
    expect(line(screen(withDetails))).toEqual(['moon', 'Machine Operator · Cutting']);
    expect(textOf(screen(withDetails))).not.toContain('Night Shift');
    const some = { ...month(), shifts: SHIFTS, worker: { ...month().worker, role: 'Accountant', department: null, shift_id: null, shift_name: null } };
    expect(line(screen(some))).toEqual([null, 'Accountant']);
    expect(screen()).not.toContain('data-details');   // a server that does not send them: nothing is drawn
  });

  it('the totals: days present, hours, and the days that are not whole (left out of the hours)', () => {
    const html = screen();
    expect(html).toMatch(/Days present<\/p><p[^>]*>2<\/p>/);
    expect(html).toMatch(/Hours<\/p><p[^>]*>9 h 5 m<\/p>/);
    expect(html).toMatch(/Days not complete<\/p><p[^>]*>1<\/p>/);
    expect(html).toContain('Left out of the hours');
  });

  it('the penalty of presence punches stands beside the hours, which it does not change (the owner, 2026-12-28)', () => {
    const data = month();
    data.days = data.days.map((d, i) => ({
      ...d, penalty_min: i === 0 ? 170 : 0, checks: i === 0 ? [{ due_at: ist(d.day, '14:00'), state: 'missed' as const, at: null, uncertain: false, penalty_min: 170 }] : [],
    }));
    data.totals = { ...data.totals, penalty_min: 170 };
    const html = screen(data);
    expect(html).toMatch(/Penalty<\/p><p[^>]*>2 h 50 m<\/p>/);
    expect(html).toContain('Not taken from the hours');
    expect(html).toMatch(/Hours<\/p><p[^>]*>9 h 5 m<\/p>/);                      // as without any
    const rows = [...html.matchAll(/<button[^>]*data-day="([^"]+)">([\s\S]*?)<\/button>/g)].map((m) => [m[1], /data-penalty="(\d+)"/.exec(m[2])?.[1] ?? null]);
    expect(Object.fromEntries(rows)).toEqual({ [`${MONTH}-02`]: '170', [`${MONTH}-03`]: null });
    // nobody late, or a factory with no presence punches: no such figure
    for (const penalty_min of [0, undefined]) expect(screen({ ...month(), totals: { ...month().totals, penalty_min } })).not.toContain('Penalty');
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

describe('a worker\'s own page: the Manage tab (the owner, 2026-12-24: "i want manage tab in worker profile itself, as easy as possible")', () => {
  const list = (over: Partial<AttendanceWorkers> = {}) => workers({
    shifts: SHIFTS, shift_days: { from: '2026-12-17', to: '2027-02-16' }, checks: { minutes: 15, live: true },
    workers: [worker({ shift_id: 'A', check_times: 2, check_choices: TWELVE }), worker({ worker_id: 'sita', name: 'Sita', place: 1 })],
    ...over,
  });
  const page = (search = '', seedList: AttendanceWorkers | null = list(), messages: Record<string, string> | null = null) => {
    nav.search = search;
    try {
      return render(<WorkerMonth workerId="ravi" />, (c) => {
        c.setQueryData(attendanceKeys.workerDays(F, 'ravi', MONTH), month());
        if (seedList) c.setQueryData(attendanceKeys.workers(F), seedList);
      }, messages);
    } finally {
      nav.search = '';
    }
  };
  const tabs = (html: string) => [...html.matchAll(/<button type="button" role="tab" aria-selected="(true|false)" data-worker-tab="([a-z]+)"[^>]*>([^<]*)<\/button>/g)].map((m) => [m[2], m[3], m[1] === 'true']);

  it('two tabs under the name, Attendance first: the month is shown as before', () => {
    const html = page();
    expect(tabs(html)).toEqual([['attendance', 'Attendance', true], ['manage', 'Manage', false]]);
    expect(html).toContain('This month');
    expect(html).not.toContain('data-manage-panel');
  });

  it('Manage: the worker\'s details, a day\'s shift, their presence punches and their fingers, in place on the page (no sheet)', () => {
    const html = page('tab=manage');
    expect(tabs(html)).toEqual([['attendance', 'Attendance', false], ['manage', 'Manage', true]]);
    expect(html).toContain('data-manage-panel="ravi"');
    expect(html).not.toContain('This month');                                // the month is the other tab
    expect(html).not.toMatch(/<div data-sheet="Ravi"/);                      // drawn in place, not in a sheet
    expect(html).toContain('data-details-block');
    expect(html).toContain('data-punch-alert');
    expect(chosenOf(html, 'Presence punches in a shift')).toBe('Twice');
    expect(textOf(html)).toContain('Register a finger');
    expect(textOf(html)).toContain('Mark as left');
    // the order on the page: details, then the presence punches, then the fingers
    const at = (s: string) => html.indexOf(s);
    expect(at('data-details-block')).toBeLessThan(at('data-punch-alert'));
    expect(at('data-punch-alert')).toBeLessThan(at('Finger 1'));
  });

  it('the factory\'s operator manages too, but does not mark anybody as left', () => {
    const html = asOperator(() => page('tab=manage'));
    expect(html).toContain('data-manage-panel="ravi"');
    expect(html).toContain('data-punch-alert');
    expect(textOf(html)).not.toContain('Mark as left');
  });

  it('where presence punches cannot be used (switched off, or the terminal needs an update), there is none to set', () => {
    expect(page('tab=manage', list({ checks: null }))).not.toContain('data-punch-alert');
  });

  it('a worker or our read-only staff see no tabs, only the month', () => {
    for (const html of [asViewer(() => page('tab=manage')), asStaff(() => page('tab=manage'))]) {
      expect(tabs(html)).toEqual([]);
      expect(html).toContain('This month');
      expect(html).not.toContain('data-manage-panel');
    }
  });

  it('while the list is on its way: its skeleton; a worker who is not on it: said', () => {
    expect(page('tab=manage', null)).not.toContain('data-manage-panel');
    expect(textOf(page('tab=manage', list({ workers: [worker({ worker_id: 'sita', name: 'Sita' })] })))).toContain('This worker is not on the list.');
  });

  it('in Hindi', () => {
    const html = page('tab=manage', list(), hi);
    expect(tabs(html).map((x) => x[1])).toEqual(['हाज़िरी', 'प्रबंधन']);
    expect(html).toContain('एक शिफ्ट में हाज़िरी के पंच');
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

  describe('the box says what the day has, and changes it rather than adding a second (the owner, 2026-12-31: "in add box i should see current entry time")', () => {
    const DAY = '2026-12-16';
    const one = (dir: 'in' | 'out', clock: string, day = DAY, over: Partial<PunchEvent> = {}): PunchEvent => ({
      at: ist(day, clock), dir, by_hand: false, changed: false, uncertain: false, punch_id: Number(clock.replace(':', '')), correction_id: null, reason: null, by: null, ...over,
    });
    const stayOf = (entry: PunchEvent | null, exit: PunchEvent | null, state?: Stay['state']): Stay => ({
      state: state ?? (entry ? (exit ? 'complete' : 'exit_missing') : 'entry_missing'), day: DAY, minutes: null, in: entry, out: exit,
    });
    const known = (...stays: Stay[]): Seed => (c) => c.setQueryData(attendanceKeys.workerDays(F, 'ravi', '2026-12'), { ...month(), month: '2026-12', days: [{ ...month().days[0], day: DAY, stays }] });
    const box = (seed: Seed, props: { dir?: 'in' | 'out'; stay?: Stay } = {}, messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') =>
      render(<AddEntrySheet worker={{ worker_id: 'ravi', name: 'Ravi' }} day={DAY} onClose={() => {}} {...props} />, seed, messages, locale);
    const options = (html: string) => [...html.matchAll(/<option value="([^"]*)"( selected="")?>([^<]*)<\/option>/g)].map((m) => `${m[2] ? '* ' : ''}${m[3]}`);
    const lines = (html: string) => [...html.matchAll(/data-on-record="([a-z_]+)">([^<]*)</g)].map((m) => [m[1], m[2]]);
    const clock = (html: string) => /<input[^>]*type="time"[^>]*value="([^"]*)"/.exec(html)?.[1];
    const submit = (html: string) => /<button[^>]* bg-primary [^>]*>([^<]*)<\/button>/.exec(html)?.[1];   // not the marked one of Entry | Exit (bg-primary/5)

    it('"Add the exit": the entry\'s time is there to see, and an exit is what will be added', () => {
      const his = stayOf(one('in', '09:57'), null);
      const html = box(known(his), { dir: 'out', stay: his });
      expect(html).toContain('On record, 16 Dec');
      expect(lines(html)).toEqual([['exit_missing', 'In at 09:57 am, no exit']]);
      expect(options(html)).toEqual([]);          // nothing to change: no list
      expect(clock(html)).toBe('');
      expect(submit(html)).toBe('Add exit');
    });

    it('"Entry" there: the entry it has is what will be changed, its time in the box; one more only if picked', () => {
      const his = stayOf(one('in', '09:57'), null);
      const html = box(known(his), { dir: 'in', stay: his });
      expect(options(html)).toEqual(['* Change the entry at 09:57 am', 'Add one more entry']);
      expect(clock(html)).toBe('09:57');
      expect(submit(html)).toBe('Change entry');
      expect(html).toContain('Set the new time to save.');
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Change entry<\/button>/);
      expect(html).toContain('aria-label="Change it, or add one more"');
    });

    it('an exit the same way; two on the day: it asks which', () => {
      const [morning, noon] = [stayOf(one('in', '09:00'), one('out', '13:00')), stayOf(one('in', '14:00'), one('out', '18:00'))];
      expect(options(box(known(morning), { dir: 'out' }))).toEqual(['* Change the exit at 01:00 pm', 'Add one more exit']);
      const html = box(known(morning, noon), { dir: 'out' });
      expect(options(html)).toEqual(['* Choose…', 'Change the exit at 01:00 pm', 'Change the exit at 06:00 pm', 'Add one more exit']);
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add exit<\/button>/);
    });

    it('what a day can have on record: whole stays, one still inside, an exit with no entry, nothing yet; another day\'s time with its date', () => {
      const html = box(known(stayOf(null, one('out', '06:00')), stayOf(one('in', '09:00'), one('out', '13:00')), stayOf(one('in', '20:00'), null, 'open')));
      expect(lines(html)).toEqual([['entry_missing', 'Out at 06:00 am, no entry'], ['complete', '09:00 am to 01:00 pm'], ['open', 'In since 08:00 pm']]);
      expect(box((c) => c.setQueryData(attendanceKeys.workerDays(F, 'ravi', '2026-12'), { ...month(), month: '2026-12', days: [] }))).toContain('No entry or exit on this day yet.');
      const night = stayOf(one('in', '20:00'), one('out', '08:02', '2026-12-17'));
      expect(lines(box(known(night)))).toEqual([['complete', '08:00 pm to 17 Dec, 08:02 am']]);
    });

    it('not known yet, or it could not be read: it says so, and nothing can be saved', () => {
      const loading = box(() => {}, { dir: 'in' });
      expect(loading).toContain('data-record="loading"');
      expect(loading).toContain('Loading…');
      expect(loading).toMatch(/<button[^>]*disabled=""[^>]*>Add entry<\/button>/);
      const off = box(failed(attendanceKeys.workerDays(F, 'ravi', '2026-12'), new ApiError('Bad gateway', 502)), { dir: 'in' });
      expect(off).toContain('data-record="failed"');
      expect(off).toContain('Could not load this worker&#x27;s attendance.');
      expect(off).toMatch(/>Try again<\/button>/);
      // with no worker named there is nobody to look up yet
      expect(render(<AddEntrySheet day={DAY} onClose={() => {}} />, (c) => c.setQueryData(attendanceKeys.workers(F), workers()))).not.toContain('data-record');
    });

    it('in Hindi and Gujarati', () => {
      const his = stayOf(one('in', '09:57'), null);
      const hindi = box(known(his), { dir: 'in', stay: his }, hi);
      expect(options(hindi)).toEqual([`* ${hi['Change the entry at {time}'].replace('{time}', '09:57 am')}`, hi['Add one more entry']]);
      expect([submit(hindi), hindi.includes(hi['Set the new time to save.'])]).toEqual([hi['Change entry'], true]);
      const gujarati = box(known(his), { dir: 'in', stay: his }, gu, 'gu');
      expect(options(gujarati)).toEqual([`* ${gu['Change the entry at {time}'].replace('{time}', '09:57 AM')}`, gu['Add one more entry']]);
      expect(submit(gujarati)).toBe(gu['Change entry']);
    });

    it('"Change the time" of one entry or exit: it alone, with its day and time to start from', () => {
      const sheet = (event: PunchEvent) => render(<ChangeTimeSheet worker={{ worker_id: 'ravi', name: 'Ravi' }} event={event} onClose={() => {}} />);
      const html = sheet(one('in', '09:57'));
      expect(html).toContain('data-sheet="Change the time: Ravi"');
      expect(html).toContain('Entry now: 16 Dec, 09:57 am');
      expect(html).toMatch(/<input[^>]*type="date"[^>]*value="2026-12-16"/);
      expect([clock(html), submit(html)]).toEqual(['09:57', 'Change entry']);
      expect(html).toContain('Set the new time to save.');
      expect(html).not.toContain('role="radio"');
      const night = sheet(one('out', '08:02', '2026-12-17'));
      expect(night).toContain('Exit now: 17 Dec, 08:02 am');
      expect(night).toMatch(/<input[^>]*type="date"[^>]*value="2026-12-17"/);
      expect(submit(night)).toBe('Change exit');
    });

    describe('a day opened', () => {
      const changed = one('in', '08:00', DAY, { by_hand: true, punch_id: null, correction_id: 7, reason: 'came at eight', by: 'meena', was: ist(DAY, '09:57') });
      const sheet = (day: Partial<DayRow>, canWrite = true, messages: Record<string, string> | null = null) => render(
        <DaySheet
          day={{ ...month().days[0], day: DAY, checks: [], stays: [stayOf(changed, one('out', '18:00'))], ...day }} name="Ravi" canWrite={canWrite}
          onAdd={() => {}} onChange={() => {}} onTurn={() => {}} onCancel={() => {}} onDecide={() => {}} onClose={() => {}}
        />, () => {}, messages);

      it('one that was changed says what it was, who changed it and why', () => {
        const text = textOf(sheet({}));
        expect(text).toContain('Changed by hand, was 09:57 am');
        expect(text).toContain('meena: came at eight');
        expect(textOf(sheet({}, true, hi))).toContain(hi['Changed by hand, was {time}'].replace('{time}', '09:57 am'));
        expect(text.match(/From the terminal/g)).toHaveLength(1);   // the exit, as it was punched
      });

      it('nobody\'s email address is shown (the owner, 2026-12-31: "why my email is being shown?"): an admin, or the name the server knows', () => {
        const by = (name: string | null) => textOf(sheet({ stays: [stayOf(one('in', '08:00', DAY, { by_hand: true, punch_id: null, correction_id: 7, reason: 'forgot', by: name }), null)] }));
        expect(by('owner@example.in')).toContain('Admin: forgot');
        expect(by('owner@example.in')).not.toContain('@');
        expect(by(null)).toContain('Admin: forgot');
        expect(by('Vikram Singh')).toContain('Vikram Singh: forgot');
      });

      it('the time of each entry and exit can be changed there, by those who can change things', () => {
        expect(sheet({}).match(/>Change the time<\/button>/g)).toHaveLength(2);
        expect(sheet({}, false)).not.toContain('Change the time');
      });

      it('the penalty says what it is made of when they came late', () => {
        const missed = (clockOf: string): PresencePunch => ({ due_at: ist(DAY, clockOf), state: 'missed', at: null, uncertain: false, penalty_min: 180 });
        const parts = (html: string) => [...html.matchAll(/data-penalty-part="(\d+)"><span>([^<]*)<\/span><span[^>]*>([^<]*)</g)].map((m) => [m[2], m[3]]);
        const both = sheet({ late_min: 117, penalty_min: 477, checks: [missed('11:00'), missed('14:00')] });
        expect(textOf(both)).toContain('Penalty on this day7 h 57 m');
        expect(parts(both)).toEqual([['Came late', '1 h 57 m'], ['Presence punches', '6 h']]);
        expect(parts(sheet({ late_min: 43, penalty_min: 43 }))).toEqual([['Came late', '43 m']]);
        expect(parts(sheet({ late_min: null, penalty_min: 180, checks: [missed('11:00')] }))).toEqual([]);   // the total says it
        expect(sheet({ late_min: null, penalty_min: 0 })).not.toContain('Penalty on this day');
      });
    });

    it('a change that should not count: the time before it counts again, and it says so', () => {
      const words = (event: PunchEvent) => textOf(render(<CancelSheet event={event} name="Ravi" onClose={() => {}} />)).replaceAll('&#x27;', "'");
      expect(words(one('in', '08:00', DAY, { by_hand: true, punch_id: null, correction_id: 7, was: ist(DAY, '09:57') })))
        .toContain("Ravi's change to 16 Dec, 08:00 am will no longer count: the time before it counts again.");
      expect(words(one('in', '08:00', DAY, { by_hand: true, punch_id: null, correction_id: 7 }))).toContain("Ravi's entry by hand at 16 Dec, 08:00 am will no longer count.");
      expect(words(one('in', '09:57'))).toContain('It is kept as the terminal recorded it.');
    });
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

  it('since when, in the person\'s language', () => {
    const since = formatFullDate(dayKeyToDate(fix().from_day), 'hi');
    expect(since).not.toBe(formatFullDate(dayKeyToDate(fix().from_day)));
    expect(screen(fix(), hi)).toContain(since);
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

  it('presence punches the terminal recorded as missed (the owner, 2026-12-25: "in this include presence-punch also"): whose, the day, the time; Was present or Not present', () => {
    const checks = [
      { worker_id: 'ashu', name: 'Ashutosh', employee_code: 'E12', role: 'operator', day: '2026-12-25', due_at: ist('2026-12-25', '11:00') },
      { worker_id: 'ashu', name: 'Ashutosh', employee_code: 'E12', role: 'operator', day: '2026-12-24', due_at: ist('2026-12-25', '02:00') },
    ];
    const html = screen(fix({ checks_missed: checks, total: 6 }));
    expect(html).toContain('6 things to fix');
    expect(html).toMatch(/Presence punches missed<span[^>]*> · 2<\/span>/);
    const lines = [...html.matchAll(/data-check-missed="([^"]+)">([\s\S]*?)<\/div><\/div>/g)].map((m) => [m[1], textOf(m[2])]);
    expect(lines).toEqual([
      [ist('2026-12-25', '11:00'), 'AshutoshFri, 25 DecNot present at 25 Dec, 11:00 amWas presentNot present'],
      [ist('2026-12-25', '02:00'), 'AshutoshThu, 24 DecNot present at 25 Dec, 02:00 amWas presentNot present'],   // the night's: the day its stay began
    ]);
    // after the missing exits and entries, before the punches nobody owned
    expect(html.indexOf('Missing exits and entries')).toBeLessThan(html.indexOf('Presence punches missed'));
    expect(html.indexOf('Presence punches missed')).toBeLessThan(html.indexOf('Punches from unknown fingers'));
    // anyone else reads it without the buttons; a server from before them has no such list
    const viewer = asViewer(() => screen(fix({ checks_missed: checks, total: 6 })));
    expect(viewer).toContain('Not present at 25 Dec, 11:00 am');
    expect(viewer).not.toContain('<button');
    expect(screen(fix())).not.toContain('Presence punches missed');
    // only presence punches to fix: not "Nothing to fix"
    const only = screen(fix({ exits_missing: [], entries_missing: [], unknown_punches: [], fingers_lost: [], checks_missed: checks.slice(0, 1), total: 1 }));
    expect(only).toContain('1 thing to fix');
    expect(only).not.toContain('Nothing to fix');
  });

  it('each missed one says what it costs so far (the owner, 2026-12-28); the admin\'s word says what becomes of that', () => {
    const missed = { worker_id: 'ashu', name: 'Ashutosh', employee_code: 'E12', role: 'operator', day: '2026-12-25' };
    const html = screen(fix({
      checks_missed: [
        { ...missed, due_at: ist('2026-12-25', '14:00'), penalty_min: 65, running: true },
        { ...missed, due_at: ist('2026-12-25', '11:00'), penalty_min: 180, running: false },
        { ...missed, due_at: ist('2026-12-25', '08:00'), penalty_min: null, running: false },
      ],
      total: 7,
    }));
    const lines = [...html.matchAll(/data-check-missed="([^"]+)">([\s\S]*?)<\/div><\/div>/g)].map((m) => textOf(m[2]));
    expect(lines).toEqual([
      'AshutoshFri, 25 DecNot present at 25 Dec, 02:00 pm1 h 5 m penalty so farWas presentNot present',
      'AshutoshFri, 25 DecNot present at 25 Dec, 11:00 am3 h penaltyWas presentNot present',
      'AshutoshFri, 25 DecNot present at 25 Dec, 08:00 amWas presentNot present',
    ]);
    const item = { ...missed, due_at: ist('2026-12-25', '11:00'), penalty_min: 180 };
    const words = (present: boolean, over = {}, listed = true) => textOf(render(<CheckReviewSheet item={{ ...item, ...over }} present={present} listed={listed} onClose={() => {}} />));
    expect(words(true)).toContain('will show as made, by hand. Its penalty is removed. It leaves this list. Hours do not change.');
    expect(words(false)).toContain('stays missed. Its penalty stays. It leaves this list. Hours do not change.');
    // from a worker's day, one made late: it is made already, only its penalty goes
    expect(words(true, { late: true, penalty_min: 40 }, false)).toContain('The presence punch at 25 Dec, 11:00 am was made late. Its penalty is removed. Hours do not change.');
    expect(words(true, { late: true, penalty_min: 40 }, false)).not.toContain('It leaves this list');
    // ...and put back there: one made late, and one missed at the gate
    expect(words(false, { late: true, penalty_min: 43 }, false)).toContain('The presence punch at 25 Dec, 11:00 am was made late. Its penalty of 43 m counts again. Hours do not change.');
    expect(words(false, { penalty_min: 180 }, false)).toContain('The presence punch at 25 Dec, 11:00 am will show as not present. Its penalty of 3 h counts again. Hours do not change.');
    const back = render(<CheckReviewSheet item={{ ...item, penalty_min: 43, late: true }} present={false} listed={false} onClose={() => {}} />);
    expect(back).toContain('data-sheet="Put the penalty back"');
    expect(back).toMatch(/<button[^>]*>Put the penalty back<\/button>/);
  });

  it('the admin\'s word, in a sheet: what becomes of it, and that the hours do not change', () => {
    const item = { worker_id: 'ashu', name: 'Ashutosh', employee_code: 'E12', role: 'operator', day: '2026-12-25', due_at: ist('2026-12-25', '11:00') };
    const present = render(<CheckReviewSheet item={item} present onClose={() => {}} />);
    expect(present).toContain('data-sheet="Was present"');
    expect(present).toContain('data-check-review="present"');
    expect(textOf(present)).toContain('AshutoshThe presence punch at 25 Dec, 11:00 am will show as made, by hand. It leaves this list. Hours do not change.');
    expect(present).toMatch(/<button[^>]*>Was present<\/button>/);
    expect(present).not.toMatch(/<button[^>]*disabled=""[^>]*>Was present<\/button>/);   // nothing to fill in
    const absent = render(<CheckReviewSheet item={item} present={false} onClose={() => {}} />);
    expect(absent).toContain('data-sheet="Not present"');
    expect(textOf(absent)).toContain('The presence punch at 25 Dec, 11:00 am stays missed. It leaves this list. Hours do not change.');
    const hindi = render(<CheckReviewSheet item={item} present onClose={() => {}} />, () => {}, hi);
    expect(textOf(hindi)).toContain('हाथ से हुआ दिखेगा');
    expect(textOf(hindi)).toContain(hi['Was present']);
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

  it('where the factory has presence punches: their penalty beside the hours, for each worker and in all', () => {
    const data = sheet();
    data.rows = data.rows.map((r) => ({ ...r, penalty_min: r.worker_id === 'ravi' ? 170 : 0 }));
    data.totals = { ...data.totals, penalty_min: 170 };
    const html = screen(data);
    expect(html).not.toContain('>Penalty</p>');                        // said in the rows and their total: no tile of its own besides
    const rows = [...html.matchAll(/<a [^>]*data-worker="([a-z]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], textOf(m[2])]);
    expect(rows.find(([id]) => id === 'ravi')?.[1]).toBe('RaviE-73 days present · 1 day not complete2 h 50 m penalty17 h 30 m');
    expect(html).toMatch(/<\/p><p class="text-sm font-medium text-amber-800" data-penalty="170">/);   // its own line: a long line before it is cut short on a phone
    expect(rows.filter(([, words]) => words.includes('penalty'))).toHaveLength(1);
    expect(textOf(/data-total="true"[\s\S]*/.exec(html)?.[0] ?? '')).toContain('4 days present2 h 50 m penalty23 h 30 m');
    expect(screen()).not.toContain('enalty');                          // a factory with none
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

describe('on a computer (the owner, 2026-12-24: "for laptop/desktop, make better ui similar to dashboard, i see mobile size pages in desktop too")', () => {
  const noop = () => {};
  const onComputer = (draw: () => string) => {
    display.computer = true;
    try {
      return draw();
    } finally {
      display.computer = false;
    }
  };
  /** A table's column heads, as written (a head only a screen reader reads is in brackets). */
  const headsOf = (html: string) => [...(/<thead[^>]*>([\s\S]*?)<\/thead>/.exec(html)?.[1] ?? '').matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)]
    .map((m) => (m[1].includes('sr-only') ? `[${textOf(m[1])}]` : textOf(m[1])));
  /** A table's lines: each cell's words. */
  const linesOf = (html: string, mark: string) => [...html.matchAll(new RegExp(`<tr [^>]*${mark}[^>]*>([\\s\\S]*?)</tr>`, 'g'))]
    .map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => textOf(c[1])));
  /** The Workers table's arrows: what each opens, where, and what it is called. */
  const arrowsOf = (html: string) => [...html.matchAll(/<a [^>]*data-worker-open="([a-z]+)"[^>]*>/g)]
    .map((m) => ({ open: m[1], href: /href="([^"]*)"/.exec(m[0])?.[1], label: /aria-label="([^"]*)"/.exec(m[0])?.[1] }));
  const classOf = (html: string, attribute: string) => new RegExp(`<[a-z]+ (?:[a-z-]+="[^"]*" )*class="([^"]*)"[^>]*${attribute}`).exec(html)?.[1] ?? null;

  it('the Team app takes the computer\'s width: its pages are no longer a phone\'s column', () => {
    nav.pathname = '/attendance';
    const html = render(<TeamAppShell factoryId={F} base="/attendance"><p>page</p></TeamAppShell>);
    expect(html).toMatch(/<main class="[^"]*lg:max-w-6xl[^"]*" data-frame-main="wide">/);
    expect(html).not.toContain('lg:max-w-3xl');
  });

  describe('Workers', () => {
    const data = () => workers({
      shifts: SHIFTS,
      workers: [
        worker({ worker_id: 'gita', name: 'Gita', employee_code: null, consent: null, place: null, fingers: [], shift_id: 'A', department: 'Cutting', phone: '+91 98765 43210' }),
        worker({ worker_id: 'ravi', name: 'Ravi', shift_id: 'B', role: 'Machine Operator', department: null, phone: null }),
        worker({ worker_id: 'omar', name: 'Omar', status: 'left', left_at: ist('2026-12-10', '10:00'), place: null, fingers: [] }),
      ],
    });
    const table = (filter: WorkerFilter = NO_FILTER, canManage = true, noPhone?: ReadonlySet<string>) =>
      onComputer(() => render(<WorkerLists data={data()} base="/attendance" filter={filter} onFilter={noop} noPhone={noPhone} onAdd={noop} canManage={canManage} />));

    it('a table across the page: fingerprint and name, shift, role, department, phone, and an arrow to Manage; each worker once', () => {
      const html = table();
      expect(headsOf(html)).toEqual(['Worker', 'Shift', 'Role', 'Department', 'Phone', '[Manage]']);
      expect(linesOf(html, 'data-worker-table-row')).toEqual([
        ['Gita', '', 'operator', 'Cutting', '+91 98765 43210', ''],
        ['RaviE-7', '', 'Machine Operator', '—', '—', ''],
      ]);
      // the owner, 2026-12-25: "manage button is not needed, just provide any arrow instead, so it consumes less space"
      expect(html).not.toContain('>Manage</button>');
      expect(arrowsOf(html)).toEqual([
        { open: 'manage', href: '/attendance/workers/gita?tab=manage', label: 'Manage' },
        { open: 'manage', href: '/attendance/workers/ravi?tab=manage', label: 'Manage' },
      ]);
      expect(html.match(/data-worker="/g)).toHaveLength(2);               // no phone rows besides
      expect(html).toMatch(/data-worker="gita"[\s\S]*?data-finger-mark="none"/);
      expect(html).toMatch(/data-worker="ravi"[\s\S]*?data-finger-mark="registered"/);
      expect(html).toMatch(/data-worker="gita"[\s\S]*?data-shift-sign="sun"[\s\S]*?data-worker="ravi"[\s\S]*?data-shift-sign="moon"/);
      expect(html).toContain('href="/attendance/workers/gita"');          // the name opens their month
      expect(html).toContain('href="tel:+919876543210"');
    });

    it('"All": those who left are greyed, with their grey dot and no Manage; somebody who only reads has no Manage at all', () => {
      const html = table({ ...NO_FILTER, everyone: true });
      const omar = /<tr class="([^"]*)" data-worker="omar"[^>]*>([\s\S]*?)<\/tr>/.exec(html);
      expect(omar?.[1]).toContain('opacity-60');
      expect(omar?.[2]).toContain('data-left-dot');
      expect(textOf(omar?.[2] ?? '')).toContain('Left the factory');
      expect(omar?.[2]).not.toContain('>Manage</button>');
      expect(arrowsOf(omar?.[2] ?? '')).toEqual([{ open: 'page', href: '/attendance/workers/omar', label: 'Omar' }]);   // his page, no Manage
      const reader = table(NO_FILTER, false);
      expect(headsOf(reader)).toEqual(['Worker', 'Shift', 'Role', 'Department', 'Phone', '']);
      expect(reader).not.toContain('>Manage</button>');
      expect(arrowsOf(reader)).toEqual([   // the arrow opens their page
        { open: 'page', href: '/attendance/workers/gita', label: 'Gita' },
        { open: 'page', href: '/attendance/workers/ravi', label: 'Ravi' },
      ]);
    });

    it('while the reminder is on, a worker it would miss says so under their number', () => {
      const html = table(NO_FILTER, true, new Set(['ravi']));
      expect(html).toMatch(/data-worker="ravi"[\s\S]*?data-phone-note="none">No mobile number</);
    });

    it('the terminal and the reminder side by side on top, the workers across the page below; a phone keeps its order', () => {
      const html = onComputer(() => render(<TeamWorkers />, (c) => c.setQueryData(attendanceKeys.workers(F), data())));
      expect(classOf(html, 'data-workers-layout')).toContain('lg:grid-cols-2');
      expect(html).toMatch(/<div class="order-1 [^"]*"><section>[\s\S]*?Terminal/);
      expect(html).toMatch(/<div class="order-2 min-w-0 lg:order-3 lg:col-span-2"><section class="space-y-3" data-worker-list/);
    });
  });

  describe('Attendance', () => {
    const data = () => today({
      shifts: [dayShift(), nightShift()],
      workers: [
        row({ shift_id: 'A', department: 'Cutting', phone: '+91 98765 43210' }),
        row({ worker_id: 'nina', name: 'Nina', employee_code: null, status: 'exit_missing', in_at: ist('2026-12-18', '00:10'), marks: ['exit_missing', 'time_uncertain'], shift_id: 'B' }),
        row({ worker_id: 'sita', name: 'Sita', employee_code: null, status: 'left', in_at: ist('2026-12-18', '09:05'), out_at: ist('2026-12-18', '13:00'), minutes: 235, marks: ['by_hand'] }),
        row({ worker_id: 'amit', name: 'Amit', employee_code: null, status: 'not_come', in_at: null, fingers: 1, shift_id: 'A' }),
      ],
    });
    const table = (status: TodayStatus, messages: Record<string, string> | null = null) =>
      onComputer(() => render(<TodayWorkers today={data()} picked={status} onPick={noop} filter={NO_FILTER} onFilter={noop} base="/attendance" />, () => {}, messages));

    it('the workers of the count picked are a table: name, shift, department, entry, exit, hours, what the day is marked with, a call', () => {
      const html = table('in');
      expect(headsOf(html)).toEqual(['Worker', 'Shift', 'Department', 'Entry', 'Exit', 'Hours', 'Notes', '[Call]']);
      expect(linesOf(html, 'data-today-table-row')).toEqual([['RaviE-7', '', 'Cutting', '09:00 am', '—', '—', '—', '']]);
      expect(html).toContain('aria-label="Call Ravi"');
      expect(html).toContain('href="/attendance/workers/ravi"');
      expect(html).not.toMatch(/<a [^>]*data-status=/);                    // no phone rows besides
    });

    it('an exit that is missing says so in red; a day done has its hours and its marks', () => {
      const missing = table('exit_missing');
      expect(linesOf(missing, 'data-today-table-row')).toEqual([['Nina', '', '—', '12:10 am', 'Exit missing', '—', 'Time not certain', '']]);
      expect(missing).toContain('<span class="font-medium text-red-600">Exit missing</span>');
      expect(linesOf(table('left'), 'data-today-table-row')).toEqual([['Sita', '—', '—', '09:05 am', '01:00 pm', '3 h 55 m', 'By hand', '']]);   // on no shift: a dash
    });

    it('Notes say how late each came for their shift (the owner, 2026-12-25: "tell how much time person was delayed for their entry punch")', () => {
      const late = (over: Partial<TodayRow>) => onComputer(() => render(
        <TodayWorkers today={today({ shifts: [dayShift(), nightShift()], workers: [row({ shift_id: 'B', department: 'Cutting', in_at: ist('2026-12-18', '09:57'), ...over })] })} picked="in" onPick={noop} filter={NO_FILTER} onFilter={noop} base="/attendance" />,
      ));
      const html = late({ late_min: 117, checks: [{ due_at: ist('2026-12-18', '11:00'), state: 'missed', at: null, uncertain: false }] });
      expect(linesOf(html, 'data-today-table-row')).toEqual([['RaviE-7', '', 'Cutting', '09:57 am', '—', '—', '1 h 57 m late11:00 am', '']]);
      expect(html).toMatch(/<span class="[^"]*bg-amber-50[^"]*" data-late="117">/);
      expect(linesOf(late({ late_min: 20 }), 'data-today-table-row')[0][6]).toBe('20 m late');
      // on time, early, or a server from before it: nothing said
      for (const over of [{ late_min: null }, { late_min: 0 }, {}]) expect(linesOf(late(over), 'data-today-table-row')[0][6]).toBe('—');
      // in Hindi
      const hindi = onComputer(() => render(
        <TodayWorkers today={today({ workers: [row({ late_min: 117 })] })} picked="in" onPick={noop} filter={NO_FILTER} onFilter={noop} base="/attendance" />, () => {}, hi,
      ));
      expect(hindi).toMatch(/data-late="117">[\s\S]*?देर से<\/span>/);
    });

    it('who has not come has no entry, exit or hours: those columns are left out', () => {
      const html = table('not_come');
      expect(headsOf(html)).toEqual(['Worker', 'Shift', 'Department', 'Notes', '[Call]']);
      expect(linesOf(html, 'data-today-table-row')).toEqual([['Amit', '', '—', '—', '']]);
    });

    it('the sentence and the shifts side by side on top, the workers across the page; a phone keeps its order', () => {
      const html = onComputer(() => render(<TeamToday />, (c) => c.setQueryData(attendanceKeys.today(F), { ...data(), on_leave: 1, no_shift: 1 })));
      expect(classOf(html, 'data-today-layout')).toContain('lg:grid-cols-2');
      expect(classOf(html, 'data-today-main')).toBe('order-3 min-w-0 lg:col-span-2');
      expect(classOf(html, 'data-today-top')).toBe('contents lg:flex lg:flex-col lg:gap-5');
      // on a phone: the sentence, the shifts, the workers, who is on leave, what is to set up
      const order = ['<div class="order-1"', '<div class="order-2 min-w-0"', 'data-today-main', '<div class="order-4 empty:hidden"', '<div class="order-5 '].map((mark) => html.indexOf(mark));
      expect(order.every((at) => at >= 0)).toBe(true);
      // with no shifts the sentence takes the whole top
      const alone = onComputer(() => render(<TeamToday />, (c) => c.setQueryData(attendanceKeys.today(F), today())));
      expect(classOf(alone, 'data-today-top')).toContain('lg:col-span-2');
    });

    it('in Hindi', () => {
      const html = table('in', hi);
      expect(headsOf(html)).toEqual([hi.Worker, hi.Shift, hi.Department, hi.Entry, hi.Exit, hi.Hours, hi.Notes, `[${hi.Call}]`]);
      expect(hi.Call).toBe('कॉल');
    });
  });

  describe('a worker\'s own page', () => {
    const page = (search = '') => {
      nav.search = search;
      try {
        return onComputer(() => render(<WorkerMonth workerId="ravi" />, (c) => {
          c.setQueryData(attendanceKeys.workerDays(F, 'ravi', MONTH), month());
          c.setQueryData(attendanceKeys.workers(F), workers({ shifts: SHIFTS }));
        }));
      } finally {
        nav.search = '';
      }
    };

    it('the days are a table, newest first: entry, exit, hours, marks; each line opens its day', () => {
      const html = page();
      expect(headsOf(html)).toEqual(['Day', 'Entry', 'Exit', 'Hours', 'Notes', '']);
      const lines = linesOf(html, 'data-day');
      expect(lines.map((l) => l.slice(1))).toEqual([
        ['09:00 am', '—', '—', 'Exit missing', ''],
        ['09:00 am', '06:05 pm', '9 h 5 m', 'By hand', ''],
      ]);
      expect(html).toMatch(new RegExp(`<tr class="[^"]*cursor-pointer[^"]*" data-day="${MONTH}-03">`));
      expect(html).toMatch(new RegExp(`data-day="${MONTH}-03"><td[^>]*><button type="button" class="whitespace-nowrap font-medium text-foreground[^"]*">`));   // the date: a button, for keyboards, on one line
      expect(classOf(html, 'data-worker-tabs')).toContain('lg:max-w-sm');
    });

    it('where the factory has presence punches the penalty is a column of its own, not said again in the notes', () => {
      nav.search = '';
      const data = month();
      data.days = data.days.map((d) => (d.day === `${MONTH}-02`
        ? { ...d, penalty_min: 40, checks: [{ due_at: ist(d.day, '14:00'), state: 'made' as const, at: ist(d.day, '14:40'), uncertain: false, late: true, penalty_min: 40 }] }
        : { ...d, penalty_min: 0, checks: [] }));
      data.totals = { ...data.totals, penalty_min: 40 };
      const html = onComputer(() => render(<WorkerMonth workerId="ravi" />, (c) => c.setQueryData(attendanceKeys.workerDays(F, 'ravi', MONTH), data)));
      expect(headsOf(html)).toEqual(['Day', 'Entry', 'Exit', 'Hours', 'Penalty', 'Notes', '']);
      expect(linesOf(html, 'data-day').map((l) => l.slice(1))).toEqual([
        ['09:00 am', '—', '—', '—', 'Exit missing', ''],
        ['09:00 am', '06:05 pm', '9 h 5 m', '40 m', 'By hand1', ''],
      ]);
      expect(html).toMatch(/<span class="font-medium text-amber-800" data-penalty-cell="40">40 m<\/span>/);
      expect(html).toMatch(/<span class="text-muted" data-penalty-cell="0">—<\/span>/);
    });

    it('Notes say how late each day\'s first entry was', () => {
      nav.search = '';
      const data = month();
      data.days = data.days.map((d) => (d.day === `${MONTH}-02` ? { ...d, late_min: 20 } : d));
      const html = onComputer(() => render(<WorkerMonth workerId="ravi" />, (c) => {
        c.setQueryData(attendanceKeys.workerDays(F, 'ravi', MONTH), data);
        c.setQueryData(attendanceKeys.workers(F), workers({ shifts: SHIFTS }));
      }));
      expect(linesOf(html, 'data-day').map((l) => l.slice(1))).toEqual([
        ['09:00 am', '—', '—', 'Exit missing', ''],
        ['09:00 am', '06:05 pm', '9 h 5 m', '20 m lateBy hand', ''],
      ]);
    });

    it('Manage is in two columns: who they are on the left, their fingers on the right (in a sheet, one)', () => {
      const html = page('tab=manage');
      expect(html).toContain('data-manage-columns="two"');
      expect(classOf(html, 'data-manage-columns')).toContain('lg:grid-cols-2');
      const left = html.indexOf('data-details-block');
      const fingers = html.indexOf('>Fingers</p>');
      expect(left).toBeGreaterThan(0);
      expect(fingers).toBeGreaterThan(left);
      const sheet = onComputer(() => render(<ManageWorkerSheet worker={worker({})} shifts={SHIFTS} simulated={false} onEdit={noop} onRegister={noop} onClose={noop} />));
      expect(sheet).toContain('data-manage-columns="one"');
      expect(classOf(sheet, 'data-manage-columns')).toBe('space-y-5');
    });
  });

  it('the month\'s sheet is a table: days present, days not whole, hours; the total last', () => {
    const html = onComputer(() => render(<TeamMonth />, (c) => c.setQueryData(attendanceKeys.month(F, MONTH), sheet())));
    expect(headsOf(html)).toEqual(['Worker', 'Days present', 'Days not complete', 'Hours']);
    expect(linesOf(html, 'data-worker')).toEqual([
      ['Gita', '0', '—', '—'],
      ['RaviE-7', '3', '1', '17 h 30 m'],
      ['OmarLeft the factory', '1', '—', '6 h'],
    ]);
    expect(linesOf(html, 'data-total')).toEqual([['Total', '4', '1', '23 h 30 m']]);
    expect(html).toMatch(/<tr class="[^"]*opacity-60[^"]*" data-worker="omar">/);
    expect(html).not.toContain('>Total</p>');                         // the phone's total line is not there besides
  });

  it('the month\'s sheet where the factory has presence punches: the penalty is the last column, a dash for none', () => {
    const data = sheet();
    data.rows = data.rows.map((r) => ({ ...r, penalty_min: r.worker_id === 'ravi' ? 170 : 0 }));
    data.totals = { ...data.totals, penalty_min: 170 };
    const html = onComputer(() => render(<TeamMonth />, (c) => c.setQueryData(attendanceKeys.month(F, MONTH), data)));
    expect(headsOf(html)).toEqual(['Worker', 'Days present', 'Days not complete', 'Hours', 'Penalty']);
    expect(linesOf(html, 'data-worker')).toEqual([
      ['Gita', '0', '—', '—', '—'],
      ['RaviE-7', '3', '1', '17 h 30 m', '2 h 50 m'],
      ['OmarLeft the factory', '1', '—', '6 h', '—'],
    ]);
    expect(linesOf(html, 'data-total')).toEqual([['Total', '4', '1', '23 h 30 m', '2 h 50 m']]);
    // presence punches and nobody late: the column stays, all dashes, so a month looks like the one before it
    const none = { ...sheet(), totals: { ...sheet().totals, penalty_min: 0 } };
    const quiet = onComputer(() => render(<TeamMonth />, (c) => c.setQueryData(attendanceKeys.month(F, MONTH), none)));
    expect(headsOf(quiet)).toHaveLength(5);
    expect(linesOf(quiet, 'data-total')[0].at(-1)).toBe('—');
  });

  it('To fix: its lists side by side, each line\'s button at its right; one list alone keeps the width', () => {
    const html = onComputer(() => render(<TeamToFix />, (c) => c.setQueryData(attendanceKeys.toFix(F), fix())));
    expect(html).toContain('data-fix-lists="3"');
    expect(classOf(html, 'data-fix-lists')).toContain('lg:grid-cols-2');
    expect(html).toMatch(/<div class="px-4 py-3.5 lg:flex lg:items-center lg:gap-4" data-missing="exit">/);
    const one = onComputer(() => render(<TeamToFix />, (c) => c.setQueryData(attendanceKeys.toFix(F), fix({ unknown_punches: [], fingers_lost: [], total: 2 }))));
    expect(one).toContain('data-fix-lists="1"');
    expect(classOf(one, 'data-fix-lists')).toBe('space-y-5');
    const four = onComputer(() => render(<TeamToFix />, (c) => c.setQueryData(attendanceKeys.toFix(F), fix({
      checks_missed: [{ worker_id: 'ashu', name: 'Ashutosh', employee_code: 'E12', role: 'operator', day: '2026-12-25', due_at: ist('2026-12-25', '11:00') }], total: 5,
    }))));
    expect(four).toContain('data-fix-lists="4"');
    expect(four).toMatch(/<div class="px-4 py-3.5 lg:flex lg:items-center lg:gap-4" data-check-missed="[^"]+">/);
  });

  it('Leaves: who is away now and who is to be, side by side', () => {
    const html = onComputer(() => render(<TeamLeaves />, (c) => c.setQueryData(attendanceKeys.leaves(F), {
      factory_id: F, today: '2026-12-18', days: { from: '2026-11-17', to: '2027-12-19' }, workers: [], leaves: [],
    } satisfies Leaves)));
    expect(classOf(html, 'data-leave-lists')).toContain('lg:grid-cols-2');
    expect(html.indexOf('On leave now')).toBeLessThan(html.indexOf('Coming'));
  });

  it('a phone keeps its rows: no table anywhere', () => {
    const phoneHtml = [
      render(<WorkerLists data={workers()} base="/attendance" filter={NO_FILTER} onFilter={noop} onAdd={noop} canManage />),
      render(<TodayWorkers today={today()} picked="in" onPick={noop} filter={NO_FILTER} onFilter={noop} base="/attendance" />),
      render(<TeamMonth />, (c) => c.setQueryData(attendanceKeys.month(F, MONTH), sheet())),
    ].join('');
    expect(phoneHtml).not.toContain('<table');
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
