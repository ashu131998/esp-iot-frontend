/**
 * The Team app: attendance from the fingerprint terminal at the factory's gate, and the factory's workers
 * (the owner, 2026-12-18: "one more app for attendance and team management"). What the API gives
 * (query-api attendance.js has the rules: the terminal decides entry or exit, a stay is an entry and its exit,
 * a day is the date of the entry, hours are whole minutes, unknown is never zero) and the screens' own small
 * rules: the sentence to read first, how hours are written, which month is chosen, what a registration is doing
 * right now, and the month's file.
 *
 * Pure: tested in lib/__tests__/attendance.test.ts. Words are returned as codes and written out by the screens,
 * so every one has its Hindi and Gujarati.
 */
import type { Tone } from '@/components/ui/simple';
import type { CsvCell } from '@/lib/export-csv';
import type { Locale } from '@/lib/i18n/locale';
import { localeTag } from '@/lib/i18n/locale';
import { englishTranslator, type Translate } from '@/lib/i18n/translate';
import { humanMinutes } from '@/lib/plain-words';
import { APP_TZ } from '@/lib/shifts';

// ── what the API gives ──

export type TodayStatus = 'in' | 'left' | 'not_come' | 'exit_missing';
/** What a day (or a row of today) is marked with. `in`: still inside (a day of the month view only). */
export type DayMark = 'in' | 'exit_missing' | 'entry_missing' | 'by_hand' | 'time_uncertain';

export interface Terminal {
  board_id: string;
  online: boolean;
  last_seen_at: string | null;
  /** Its fingerprint sensor answers. */
  sensor_ok: boolean;
  fingers: number | null;
  cap: number;
  /** Bytes of records it still holds to send; null when it does not say. */
  waiting_bytes: number | null;
  clock: 'ok' | 'estimated' | 'none';
  last_punch_at: string | null;
  fw: string | null;
  /** Stage's simulated terminal: a touch can be made from the app. */
  simulated: boolean;
}

export interface TodayCounts { total: number; in: number; left: number; not_come: number; exit_missing: number }

export interface TodayRow {
  worker_id: string;
  name: string;
  employee_code: string | null;
  role: string | null;
  /** For the Call button (2026-12-20); null: no number. */
  phone?: string | null;
  status: TodayStatus;
  in_at: string | null;
  out_at: string | null;
  /** Today's whole stays in minutes; null when none is whole yet (a dash, never zero). */
  minutes: number | null;
  marks: DayMark[];
  fingers: number;
}

export interface AttendanceToday {
  factory_id: string;
  day: string;
  as_of: string;
  counts: TodayCounts;
  /** Workers with no finger registered and nothing today: they cannot punch, so they are not "not come". */
  unregistered: number;
  workers: TodayRow[];
  max_h: number;
  terminals: Terminal[];
}

export interface WorkerFinger {
  finger: number;
  device_id: string;
  /** registered, or removing (asked off the terminal, not confirmed yet). */
  state: string;
  registered_from: string;
}

export interface TeamWorker {
  worker_id: string;
  name: string;
  employee_code: string | null;
  role: string | null;
  phone: string | null;
  status: string;
  left_at: string | null;
  consent: { at: string; by: string | null } | null;
  place: number | null;
  fingers: WorkerFinger[];
}

export interface AttendanceWorkers {
  factory_id: string;
  workers: TeamWorker[];
  terminals: Terminal[];
}

export interface PunchEvent {
  at: string;
  dir: 'in' | 'out';
  /** Added by hand (a correction), not by the terminal. */
  by_hand: boolean;
  /** A terminal punch whose direction or owner an admin changed. */
  changed: boolean;
  /** Stamped while the terminal's clock was not confirmed. */
  uncertain: boolean;
  punch_id: number | null;
  correction_id: number | null;
  reason: string | null;
  by: string | null;
}

export type StayState = 'complete' | 'open' | 'exit_missing' | 'entry_missing';

export interface Stay {
  state: StayState;
  day: string;
  minutes: number | null;
  in: PunchEvent | null;
  out: PunchEvent | null;
}

export interface DayRow {
  day: string;
  in_at: string | null;
  out_at: string | null;
  minutes: number | null;
  marks: DayMark[];
  stays: Stay[];
}

export interface Totals { days_present: number; minutes: number; incomplete_days: number }

export interface WorkerDays {
  factory_id: string;
  month: string;
  worker: { worker_id: string; name: string; employee_code: string | null; status: string; phone?: string | null };
  days: DayRow[];
  totals: Totals;
}

export interface MonthRow extends Totals {
  worker_id: string;
  name: string;
  employee_code: string | null;
  role: string | null;
  status: string;
}

export interface MonthSheet {
  factory_id: string;
  as_of: string;
  month: string;
  rows: MonthRow[];
  totals: Totals & { workers: number };
}

interface WorkerRef { worker_id: string; name: string; employee_code: string | null; role: string | null }

export interface ExitMissing extends WorkerRef { day: string; in: PunchEvent }
export interface EntryMissing extends WorkerRef { day: string; out: PunchEvent }
export interface UnknownPunch { punch_id: number; at: string; dir: 'in' | 'out'; device_id: string; finger: number; uncertain: boolean }
export interface LostFinger extends WorkerRef { device_id: string; finger: number; lost_at: string | null }

export interface ToFix {
  factory_id: string;
  from_day: string;
  exits_missing: ExitMissing[];
  entries_missing: EntryMissing[];
  unknown_punches: UnknownPunch[];
  fingers_lost: LostFinger[];
  total: number;
}

/** A request to the terminal as the app polls it (a registration, a removal). */
export interface TerminalRequest {
  request_id: string;
  op: string;
  worker_id: string | null;
  finger: number | null;
  state: string;
  step: number | null;
  of: number | null;
  reason: string | null;
  match: number | null;
  match_worker: { worker_id: string; name: string } | null;
  ended: boolean;
  until: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** A correction as it is sent (each needs its reason). */
export type CorrectionBody =
  | { kind: 'add'; worker_id: string; dir: 'in' | 'out'; at: string; reason: string }
  | { kind: 'direction'; punch_id: number; dir: 'in' | 'out'; reason: string }
  | { kind: 'cancel'; punch_id: number; reason: string }
  | { kind: 'cancel'; ref_id: number; reason: string }
  | { kind: 'assign'; punch_id: number; worker_id: string; reason: string };

// ── asking again ──

/** Today is asked for again every half minute while it is on screen; a registration every 2 seconds. */
export const TODAY_REFRESH_MS = 30_000;
export const TO_FIX_REFRESH_MS = 60_000;
export const REQUEST_POLL_MS = 2_000;
/** No "put the finger on the sensor" from the terminal this long after the command: it did not answer. */
export const NO_ANSWER_MS = 10_000;
export const REASON_MAX = 200;

export const attendanceKeys = {
  all: (factoryId: string) => ['attendance', factoryId] as const,
  today: (factoryId: string) => ['attendance', factoryId, 'today'] as const,
  workers: (factoryId: string) => ['attendance', factoryId, 'workers'] as const,
  toFix: (factoryId: string) => ['attendance', factoryId, 'to-fix'] as const,
  month: (factoryId: string, month: string) => ['attendance', factoryId, 'month', month] as const,
  workerDays: (factoryId: string, workerId: string, month: string) => ['attendance', factoryId, 'worker', workerId, month] as const,
  request: (factoryId: string, requestId: string) => ['attendance-request', factoryId, requestId] as const,
};

/**
 * Whether a failed call is worth asking again: a refusal (4xx: the app switched off for the factory, a subscription
 * that ended, no access) gives the same answer every time, so it is shown at once; a network or server fault is
 * asked again, once.
 */
export function retryAttendance(failures: number, error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) return false;
  return failures < 1;
}

// ── hours ──

/** A day's or a stay's hours: "8 h 5 m"; a dash when they are not known (never zero). */
export function hoursText(minutes: number | null | undefined, t: Translate = englishTranslator.t): string {
  return minutes === null || minutes === undefined ? '—' : humanMinutes(minutes, t);
}

/**
 * A total's hours: the sum of the whole stays. With nothing whole to add up it is a dash, not "0 m": a month of
 * days that are all missing their exit has unknown hours, not none.
 */
export function totalHoursText(totals: Pick<Totals, 'minutes'>, t: Translate = englishTranslator.t): string {
  return totals.minutes > 0 ? humanMinutes(totals.minutes, t) : '—';
}

/** Minutes as hours and minutes for a sheet's cell: 545 → "9:05". */
export function clockHours(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// ── days and times, in factory time ──

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TZ });

/** The calendar day of a moment in factory time, "YYYY-MM-DD". */
export function dayKeyAt(when: Date | string | number): string {
  return dayFormat.format(when instanceof Date ? when : new Date(when));
}

/** Whether a moment falls on another day than `day` (a night shift's exit): its date is then written with its time. */
export function onAnotherDay(iso: string | null | undefined, day: string): boolean {
  return Boolean(iso) && dayKeyAt(iso as string) !== day;
}

/** A date and a time of day typed in factory time, as the moment they mean; null when they are not one. */
export function factoryMoment(day: string, clock: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const at = new Date(`${day}T${clock}:00+05:30`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

// ── months ──

/** The month of a moment in factory time, "YYYY-MM". */
export function monthKeyAt(when: Date | string | number = new Date()): string {
  return dayKeyAt(when).slice(0, 7);
}

export function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0, 4)) >= 2000;
}

/** A month moved by `delta` months: ("2026-12", 1) → "2027-01". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** What the month filter holds: this month and last month follow the calendar; a picked month stays as picked. */
export type MonthChoice = { kind: 'this' } | { kind: 'last' } | { kind: 'month'; month: string };

export function monthOfChoice(choice: MonthChoice, now: Date = new Date()): string {
  const current = monthKeyAt(now);
  if (choice.kind === 'this') return current;
  if (choice.kind === 'last') return shiftMonth(current, -1);
  return choice.month;
}

/** The choice for a month picked from the calendar: this month and last month become their own buttons; a month after this one, or none, changes nothing (null). */
export function choiceForMonth(value: unknown, now: Date = new Date()): MonthChoice | null {
  if (!isMonthKey(value)) return null;
  const current = monthKeyAt(now);
  if (value > current) return null;
  if (value === current) return { kind: 'this' };
  if (value === shiftMonth(current, -1)) return { kind: 'last' };
  return { kind: 'month', month: value };
}

/** "December 2026" / "दिसंबर 2026" for a month key. */
export function monthName(month: string, locale: Locale = 'en'): string {
  if (!isMonthKey(month)) return month;
  return new Intl.DateTimeFormat(localeTag(locale), { timeZone: APP_TZ, month: 'long', year: 'numeric' })
    .format(new Date(`${month}-15T12:00:00+05:30`));
}

/** The day a hand entry is first offered for in a month: today in this month, else the month's first day. */
export function defaultDayIn(month: string, now: Date = new Date()): string {
  const today = dayKeyAt(now);
  return today.startsWith(month) ? today : `${month}-01`;
}

// ── today ──

export const STATUS_TONE: Record<TodayStatus, Tone> = { in: 'good', left: 'idle', not_come: 'warn', exit_missing: 'bad' };

/** Today's counts of several plants added up. */
export function sumTodayCounts(all: ReadonlyArray<Pick<AttendanceToday, 'counts' | 'unregistered'>>): { counts: TodayCounts; unregistered: number } {
  const counts: TodayCounts = { total: 0, in: 0, left: 0, not_come: 0, exit_missing: 0 };
  let unregistered = 0;
  for (const one of all) {
    counts.total += one.counts.total;
    counts.in += one.counts.in;
    counts.left += one.counts.left;
    counts.not_come += one.counts.not_come;
    counts.exit_missing += one.counts.exit_missing;
    unregistered += one.unregistered;
  }
  return { counts, unregistered };
}

/** The one sentence to read first on Today. */
export type TodayHeadline =
  | { kind: 'no_terminal'; tone: Tone }
  | { kind: 'nobody_registered'; tone: Tone }
  | { kind: 'in'; tone: Tone; in: number; total: number };

/**
 * "42 of 50 workers are in". A factory with nobody to count says why: it has no terminal yet, or no worker has
 * a finger registered. Amber when an exit is missing today (someone has to put it right).
 */
export function todayHeadline(today: Pick<AttendanceToday, 'counts' | 'terminals'>): TodayHeadline {
  const { counts } = today;
  if (counts.total <= 0) return today.terminals.length === 0 ? { kind: 'no_terminal', tone: 'idle' } : { kind: 'nobody_registered', tone: 'idle' };
  return { kind: 'in', tone: counts.exit_missing > 0 ? 'warn' : counts.in > 0 ? 'good' : 'idle', in: counts.in, total: counts.total };
}

// ── workers and their fingers ──

/** Whether a worker still works here. */
export function isActive(worker: Pick<TeamWorker, 'status'>): boolean {
  return (worker.status ?? 'active') === 'active';
}

/** How many of a worker's fingers the terminal holds for good, and how many are on their way off it. */
export function fingerCounts(worker: Pick<TeamWorker, 'fingers'>): { registered: number; removing: number } {
  let registered = 0;
  let removing = 0;
  for (const f of worker.fingers) {
    if (f.state === 'registered') registered += 1;
    else removing += 1;
  }
  return { registered, removing };
}

/** A worker gets two fingers: one more can be registered while they work here and have fewer than two on the terminal. */
export function canRegisterFinger(worker: Pick<TeamWorker, 'status' | 'fingers'>): boolean {
  return isActive(worker) && worker.fingers.length < 2;
}

/** Which of a worker's two fingers a sensor slot is: 1 (the first, an even slot) or 2. */
export function fingerNumber(finger: number): 1 | 2 {
  return finger % 2 === 0 ? 1 : 2;
}

/** Whether any of the factory's terminals is the simulated one (stage): a touch can then be made from the app. */
export function hasSimulatedTerminal(terminals: readonly Terminal[] | undefined): boolean {
  return (terminals ?? []).some((t) => t.simulated);
}

// ── a registration, step by step ──

export type RegistrationFailure = 'no_finger' | 'unclear' | 'exists' | 'busy' | 'no_answer' | 'clock' | 'sensor' | 'other';

/** What a registration is doing right now, for the words on the sheet. */
export type RegistrationPhase =
  | { kind: 'sending' }
  /** The command went and the terminal has said nothing for NO_ANSWER_MS. */
  | { kind: 'silent' }
  | { kind: 'touch'; of: number | null }
  | { kind: 'reading'; step: number; of: number | null }
  | { kind: 'saved' }
  | { kind: 'cancelled' }
  | { kind: 'failed'; why: RegistrationFailure; owner: string | null };

const FAILURES: Record<string, RegistrationFailure> = {
  timeout: 'no_finger',
  unclear: 'unclear',
  exists: 'exists',
  busy: 'busy',
  expired: 'no_answer',
  not_sent: 'no_answer',
  clock: 'clock',
  range: 'sensor',
  sensor: 'sensor',
};

/**
 * Where a registration stands, from the request as last polled and how long ago it was started:
 *   sent      "Sending to the terminal"; after NO_ANSWER_MS with nothing from it, "The terminal did not answer"
 *   waiting   "Put the finger on the sensor"
 *   step      "Reading 2 of 6 taken"
 *   saved / cancelled
 *   failed    why, in a word the sheet writes out; "exists" names the worker who owns that finger
 *   no_answer the server gave up waiting: the terminal did not answer
 */
export function registrationPhase(request: Pick<TerminalRequest, 'state' | 'step' | 'of' | 'reason' | 'match_worker'>, sinceMs: number): RegistrationPhase {
  switch (request.state) {
    case 'sent':
      return sinceMs >= NO_ANSWER_MS ? { kind: 'silent' } : { kind: 'sending' };
    case 'waiting':
      return { kind: 'touch', of: request.of ?? null };
    case 'step':
      return { kind: 'reading', step: request.step ?? 0, of: request.of ?? null };
    case 'saved':
      return { kind: 'saved' };
    case 'cancelled':
      return { kind: 'cancelled' };
    case 'no_answer':
      return { kind: 'failed', why: 'no_answer', owner: null };
    case 'failed': {
      const why = FAILURES[request.reason ?? ''] ?? 'other';
      return { kind: 'failed', why, owner: why === 'exists' ? (request.match_worker?.name ?? null) : null };
    }
    default:
      return { kind: 'failed', why: 'other', owner: null };
  }
}

/** Whether the terminal can still be told to stop: the registration is on its way or under way. */
export function canCancel(phase: RegistrationPhase): boolean {
  return phase.kind === 'sending' || phase.kind === 'silent' || phase.kind === 'touch' || phase.kind === 'reading';
}

/** The refusals the server says in plain words when a registration cannot start (its `code`). */
export type RegistrationRefusal =
  | 'terminal_offline' | 'terminal_busy' | 'no_free_place' | 'consent_missing' | 'no_terminal' | 'worker_left' | 'both_fingers'
  | 'subscription_ended';

const REFUSALS: readonly RegistrationRefusal[] = [
  'terminal_offline', 'terminal_busy', 'no_free_place', 'consent_missing', 'no_terminal', 'worker_left', 'both_fingers', 'subscription_ended',
];

/** The refusal an error carries: its code when it is one the app has words for, 'other' for any other failure, null for none. */
export function refusalOf(error: unknown): RegistrationRefusal | 'other' | null {
  if (!error) return null;
  const code = (error as { body?: { code?: unknown } | null } | null)?.body?.code;
  return typeof code === 'string' && (REFUSALS as readonly string[]).includes(code) ? (code as RegistrationRefusal) : 'other';
}

/** Whether an error is "your subscription has ended" (HTTP 403 with that code): its own message is shown. */
export function subscriptionEnded(error: unknown): boolean {
  const e = error as { status?: unknown; body?: { code?: unknown } | null } | null;
  return e?.status === 403 && e?.body?.code === 'subscription_ended';
}

// ── the month's file ──

/**
 * The month's sheet as the rows of its file: one per worker, as the screen lists them, then the totals. Hours are
 * written twice: as hours and minutes ("9:05") and as minutes, for adding up in a spreadsheet. Built from the
 * answer of the download call alone, so the file is the screen, figure for figure.
 */
export function monthCsvRows(sheet: Pick<MonthSheet, 'rows' | 'totals'>, totalLabel = 'Total'): CsvCell[][] {
  const rows: CsvCell[][] = sheet.rows.map((r) => [
    r.employee_code ?? '', r.name, r.days_present, clockHours(r.minutes), r.minutes, r.incomplete_days,
  ]);
  rows.push(['', totalLabel, sheet.totals.days_present, clockHours(sheet.totals.minutes), sheet.totals.minutes, sheet.totals.incomplete_days]);
  return rows;
}

/** The file's name: attendance-<factory>-<month>.csv. */
export function monthCsvName(factoryId: string, month: string): string {
  return `attendance-${factoryId}-${month}.csv`;
}
