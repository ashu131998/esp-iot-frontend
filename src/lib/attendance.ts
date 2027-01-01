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
import { formatTime } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locale';
import { localeTag } from '@/lib/i18n/locale';
import { englishTranslator, type Translate, type TranslatePlural } from '@/lib/i18n/translate';
import type { MachineKind } from '@/lib/machine-kinds';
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

/**
 * One of the factory's shifts on Today, with how many of its workers were expected and how many signed in (the
 * owner's client, 2026-12-23). It is the shift's day people sign in for now: the one running, the next one from
 * an hour before it starts, else the last one that ran (query-api attendance.js shiftSummary).
 */
export interface ShiftToday {
  shift_id: string;
  name: string;
  /** Worked by day (drawn with a sun) or by night (a moon): by its hours, the server's rule (worker-details.js shiftByDay). */
  by_day?: boolean;
  start_at: string;
  end_at: string;
  /** now: it is running · starting: it starts within the hour, its early workers are counted · ended: the last one that ran. */
  state: 'now' | 'starting' | 'ended';
  /** Its workers who can punch (still working here, a finger registered), and any of its workers who did sign in. */
  expected: number;
  /** Those of them with an entry in it. */
  signed_in: number;
  /**
   * Who else came for this shift, though planned on another or on none (the owner, 2026-12-24: workers change
   * shifts). Apart from `signed_in`, so "7 expected, 5 signed in" still says two are missing. A server from before
   * this leaves it out.
   */
  extra?: number;
}

/** One of the factory's shifts, to put a worker on. `label`: its hours, "08:00 – 20:00". */
export interface TeamShift {
  shift_id: string;
  name: string;
  start_hour?: number;
  end_hour?: number;
  duration_hours?: number;
  label: string | null;
  /** Worked by day (a sun) or by night (a moon). A server from before this does not say. */
  by_day?: boolean;
}

/** What the factory keeps of a worker besides their name: their profile is `role`. A server that does not know them yet leaves them out. */
export interface WorkerDetails {
  role: string | null;
  department?: string | null;
  /** The shift they are on: one of the factory's own; null for none. */
  shift_id?: string | null;
}

export interface TodayRow extends WorkerDetails {
  worker_id: string;
  name: string;
  employee_code: string | null;
  /** For the Call button (2026-12-20); null: no number. */
  phone?: string | null;
  status: TodayStatus;
  in_at: string | null;
  out_at: string | null;
  /** Today's whole stays in minutes; null when none is whole yet (a dash, never zero). */
  minutes: number | null;
  marks: DayMark[];
  fingers: number;
  /** Their presence punches today, oldest first; left out where the factory has none (a server from before them too). */
  checks?: PresencePunch[];
  /**
   * How late they came for their shift, in whole minutes, by their first entry for it (the owner, 2026-12-25: "tell
   * how much time person was delayed for their entry punch"). null or left out: on time, early, not come, not known.
   */
  late_min?: number | null;
  /**
   * What today cost them, in minutes: coming late, and presence punches made late or missed. Beside the hours, never in
   * them. Left out where the factory has neither shifts nor presence punches.
   */
  penalty_min?: number;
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
  /** Each of the factory's shifts, in its own order. */
  shifts?: ShiftToday[];
  /** Workers who can punch and are on no shift: they are expected nowhere. */
  no_shift?: number;
  /**
   * Workers on leave today with nothing today: not listed, and not "not come" (the owner, 2026-12-24: on a day of
   * leave nobody is to be disturbed). A server from before leaves leaves it out.
   */
  on_leave?: number;
  /** The factory's presence punches; null (or left out) where it has none. */
  checks?: PresenceSetting | null;
}

export interface WorkerFinger {
  finger: number;
  device_id: string;
  /** registered, or removing (asked off the terminal, not confirmed yet). */
  state: string;
  registered_from: string;
}

/**
 * A day on which a worker has a shift of their own, whatever their usual shift is (the owner, 2026-12-24: "operator
 * will change the shift of a day anytime they want"; query-api shift-plan.js). `shift_id` null: on no shift that day.
 */
export interface ShiftDay {
  day: string;
  shift_id: string | null;
}

/** The first and last day whose shift can be set now ("YYYY-MM-DD"): from yesterday, whose night shift may still be running. */
export interface ShiftDayRange {
  from: string;
  to: string;
}

/** What comes back when a day's shift is set or taken back: the worker's usual shift and the days that are their own. */
export interface WorkerShiftDays {
  worker_id: string;
  shift_id: string | null;
  shift_days: ShiftDay[];
}

export interface TeamWorker extends WorkerDetails {
  worker_id: string;
  name: string;
  employee_code: string | null;
  phone: string | null;
  status: string;
  left_at: string | null;
  consent: { at: string; by: string | null } | null;
  place: number | null;
  fingers: WorkerFinger[];
  /** The days they have a shift of their own, oldest first: those that can still be changed. A server from before this leaves it out. */
  shift_days?: ShiftDay[];
  /**
   * What they are in the app, for those with a sign-in: 'operator' (the factory's operator: the owner, 2026-12-24)
   * or 'employee' (a worker); null for no sign-in. A server from before this leaves it out.
   */
  login_role?: string | null;
  /** How many presence punches a shift they are asked for, 1 to 8. A server from before the counts leaves it out. */
  check_times?: number;
  /** What can be picked for the shift they are on, and what is asked of them now. */
  check_choices?: CheckChoices;
  /**
   * The machine they work on (the owner, 2026-12-28: "add machine also while onboarding or manange the worker"), by its
   * id on the list every client has; null for none. A server from before this leaves it out.
   */
  machine_kind?: string | null;
  /**
   * From when until when they work, "09:00-17:00" (the owner, 2026-12-29: "shift belongs to factory, work hour belong to
   * worker", "along with that from and to also"): their presence punches are spread over those, and they are late from
   * their start. null: the whole shift. A server from before this leaves it out.
   */
  work_times?: string | null;
  /** Whether WhatsApp can dial their number: without one nothing reaches them. A server from before this leaves it out. */
  number_ok?: boolean;
  /**
   * The language their WhatsApp messages come in (the owner, 2027-01-01: "can we have language selection at worker level?",
   * "default hindi"); of one who was never asked, the factory's. A server from before this leaves it out.
   */
  language?: MessageLanguage;
}

/** The languages a worker's WhatsApp messages can come in (query-api languages.js). */
export type MessageLanguage = 'hi' | 'gu' | 'en';

export interface AttendanceWorkers {
  factory_id: string;
  workers: TeamWorker[];
  terminals: Terminal[];
  /** What a worker can be given: one of the factory's shifts, and a profile or a department its workers have already (or a new one, typed). */
  shifts?: TeamShift[];
  profiles?: string[];
  departments?: string[];
  /**
   * The machines a worker can be put on: one constant list, the same for every client (the owner, 2026-12-28: "machine
   * list is constant", "global list for all the clients"), kept by the server alone (query-api machine-kinds.js). A
   * server from before this leaves it out: no machine is asked about then.
   */
  machine_kinds?: MachineKind[];
  /**
   * Whether workers can be told on WhatsApp when a machine stops and when it runs again: those ticked on the machine's own
   * page (lib/whatsapp-alerts.ts). Not where WhatsApp is not set up, nor at a demo plant.
   */
  machine_messages?: boolean;
  /**
   * The working hours the factory defined (the owner, 2026-12-29: "one place on admin dasbhoad in teams app where i can
   * define working hours", "from and to also"), "09:00-17:00", in the order of the day: a worker is given one of them. A
   * server from before this leaves it out: none are asked about then.
   */
  work_times_choices?: string[];
  /**
   * The languages a worker's WhatsApp messages can come in, the one a new worker starts with first (Hindi: the owner's
   * default). A server from before this leaves it out: no language is asked about then.
   */
  languages?: MessageLanguage[];
  /** The days whose shift can be set now. A server from before this leaves it out: no day's shift can be set there. */
  shift_days?: ShiftDayRange;
  /** The factory's presence punches; null (or left out) where it has none: nobody's "punch alert" is asked about then. */
  checks?: PresenceSetting | null;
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
  /** Of one changed by hand (2026-12-31): when it was before, as first recorded. Left out where nothing was changed. */
  was?: string;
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
  /** The day's presence punches, oldest first; left out where the factory has none. */
  checks?: PresencePunch[];
  /** How late the day's first entry was for its shift, in whole minutes (2026-12-25); null or left out: on time, early, not known. */
  late_min?: number | null;
  /** What the day cost, in minutes: presence punches made late or missed (2026-12-28) and coming late (2026-12-31). Left out as Totals' is. */
  penalty_min?: number;
}

export interface Totals {
  days_present: number;
  minutes: number;
  incomplete_days: number;
  /**
   * The penalty, in minutes, in a column of its own and never taken from `minutes`: presence punches made late or missed
   * (the owner, 2026-12-28) and coming late (2026-12-31: "include late arrival time also in penalty"). Left out where the
   * factory has neither presence punches nor shifts to be late for.
   */
  penalty_min?: number;
}

export interface WorkerDays {
  factory_id: string;
  month: string;
  worker: {
    worker_id: string; name: string; employee_code: string | null; status: string; phone?: string | null;
    role?: string | null; department?: string | null; shift_id?: string | null; shift_name?: string | null;
  };
  days: DayRow[];
  totals: Totals;
  /** The factory's shifts: the worker's is shown by its sun or moon. */
  shifts?: TeamShift[];
  /** The factory's presence punches; null (or left out) where it has none. */
  checks?: PresenceSetting | null;
}

// ── presence punches ──

/**
 * A presence punch (the owner, 2026-12-24: "owner wants multiple punces within shifts to determine if employees are
 * present"): a worker who is in is asked every few hours of their shift to touch the terminal, and stays in.
 *   made    they touched while it was open (`at`: when), or after it closed: then it is `late` (firmware 2.11.2)
 *   missed  it closed with no touch: they were not present at that time. Shown, never counted: hours do not change.
 *   open    it is open now
 * One made late or missed has a penalty (the owner, 2026-12-28: "duration after 4pm"): the minutes from when it was
 * due until the worker touched the terminal again.
 */
export type PresenceState = 'made' | 'missed' | 'open';

export interface PresencePunch {
  /** The moment it was due. */
  due_at: string;
  state: PresenceState;
  at: string | null;
  /** Made while the terminal's clock was not confirmed. */
  uncertain: boolean;
  /** Missed at the gate, and an admin said they were present all the same (To fix): made, with no time of its own. */
  by_hand?: boolean;
  /** Missed, and an admin said they were not present: it stays missed, and To fix no longer lists it. */
  reviewed?: boolean;
  /** Made after it had closed. */
  late?: boolean;
  /** What one made late or missed costs, in whole minutes; left out for any other, and by a server from before. */
  penalty_min?: number;
  /** When that ends: their next touch, the next presence punch, or the end of the shift. */
  penalty_to?: string;
  /** It still counts: they are in and have not touched since. */
  running?: boolean;
  /**
   * An admin said they were present, so it costs nothing (2026-12-31, of one made at 11:43 for 11: "no penalty even after
   * i punched at 11:43?"): what it had cost, in minutes, who took that away and when.
   */
  removed?: { minutes: number; by: string | null; at: string | null };
}

/** How late one made late was made, in whole minutes: also when its penalty was taken away. null for any other. */
export function madeLateBy(one: Pick<PresencePunch, 'due_at' | 'at' | 'late' | 'removed'>): number | null {
  if (one.at === null || !(one.late || one.removed)) return null;
  return Math.max(0, Math.floor((Date.parse(one.at) - Date.parse(one.due_at)) / 60_000));
}

/**
 * A factory's presence punches as the lists carry them: the minutes a worker gets for one, whether the terminals have
 * taken them, and whether every terminal can ask any number of them (`counts`: firmware 2.11.3).
 */
export interface PresenceSetting { minutes: number; live: boolean; counts?: boolean }

/** So many presence punches a shift, and when: 'HH:MM' in the factory's day, [] for a worker on no shift. */
export interface CheckCount { times: number; at: string[] }

/**
 * How many presence punches a shift a worker can be given (the owner, 2026-12-29: "once", "twice", "thrice", etc "till
 * 8", "time of it should be calculated by us"): each count their shift has room for, with its times. `ready` false: the
 * terminals ask for it once they are updated. `now`: what they ask of the worker until then. A server from before the
 * counts leaves both out.
 */
export interface CheckChoices {
  times?: (CheckCount & { ready: boolean })[];
  now?: CheckCount;
}

/** The factory's presence punches as our staff console reads and sets them. */
export interface PresenceChecks {
  factory_id: string;
  /** The minutes a worker gets for one; 0: the factory has none. */
  minutes: number;
  /**
   * The WhatsApp reminder's minutes ahead of each (0: none; the owner, 2026-12-24: "mention before 15/20/30 min in the
   * whatsapp message"): the presence punch opens when it goes. Left out by a server from before (then `alert`).
   */
  remind_min?: number;
  /** 0 and the reminder's choices. */
  remind_choices?: number[];
  /** Every terminal opens a presence punch as early as its reminder (firmware 2.11.1): a reminder chosen goes. */
  remind_ready?: boolean;
  /** Every terminal still takes a touch after one has closed, late (firmware 2.11.2); on an older one it is an exit. */
  late_ready?: boolean;
  /** Every terminal asks for any number of them in a shift (firmware 2.11.3); a server from before the counts leaves it out. */
  counts_ready?: boolean;
  /** Every terminal goes by a worker's own working hours (firmware 2.11.4), an older one by the whole shift; a server from before those leaves it out. */
  hours_ready?: boolean;
  /** How long before it is due a presence punch opens at the terminals, in seconds. */
  early_s?: number;
  /** Whether a WhatsApp message asks for each (what a server said before the reminder had minutes). */
  alert: boolean;
  minutes_choices: number[];
  /** The minutes a factory has where our super admin set none. */
  default_minutes: number;
  /** On, the factory has a terminal, and every terminal knows them: they can be used. */
  available: boolean;
  /** Switched on, and every terminal of the factory has taken them as they stand. */
  live: boolean;
  /** `opens_early`: its firmware opens a presence punch when the reminder goes (2.11.1). */
  terminals: { board_id: string; fw: string | null; knows: boolean; opens_early?: boolean; in_step: boolean }[];
  whatsapp: { available: boolean; template: string };
  /** Why they cannot be switched on now; null: they can. */
  refusal: string | null;
  last: { due_at: string; sent: number; failed: number; error: string | null } | null;
}

/** The reminder's minutes as a server says them: a server from before the reminder had minutes said only on (15) or off. */
export function remindMinutes(checks: Pick<PresenceChecks, 'remind_min' | 'alert'>): number {
  return checks.remind_min ?? (checks.alert ? 15 : 0);
}

/** A minute of the day as people say it: 830 → "1:50 pm". */
function clockOf(minuteOfDay: number): string {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  const hour = Math.floor(m / 60);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(m % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

/**
 * The console's example of one presence punch with these settings, due at 2:00 pm: when its reminder goes (and it
 * opens), and until when a touch counts (`minutes` after it is due). With no reminder it opens two minutes early.
 */
export function presenceWindow(remindMin: number, minutes: number): { due: string; opens: string; closes: string } {
  const due = 14 * 60;
  return { due: clockOf(due), opens: clockOf(due - (remindMin > 0 ? remindMin : 2)), closes: clockOf(due + minutes) };
}

/** The count a worker is on, as far as their shift has room for it; null where there is nothing to pick (no room, or a server from before the counts). */
export function checkTimesValue(worker: Pick<TeamWorker, 'check_times' | 'check_choices'>): number | null {
  const most = worker.check_choices?.times?.length ?? 0;
  return most === 0 ? null : Math.min(Math.max(worker.check_times ?? 1, 1), most);
}

/** "Once", "Twice", "Thrice", then "4 times" (the owner's own words, 2026-12-29). */
export function timesWord(times: number, t: Translate, tn: TranslatePlural): string {
  if (times === 1) return t('Once');
  if (times === 2) return t('Twice');
  if (times === 3) return t('Thrice');
  return tn(times, '{count} time', '{count} times');
}

/** Times of the factory's day as people read them: ['12:00', '16:00'] → "12:00 pm, 04:00 pm". */
export function clockList(at: readonly string[], locale: Locale): string {
  return at.map((clock) => formatTime(`2026-01-01T${clock}:00+05:30`, locale)).join(', ');
}

/**
 * A list's presence punches in short, for a row: how many were made, the missed ones (oldest first) and the one
 * open now. null when there is nothing to say (none asked yet, or the factory has none).
 */
export function presenceSummary(checks: readonly PresencePunch[] | undefined): { made: number; missed: PresencePunch[]; open: PresencePunch | null } | null {
  if (!checks || checks.length === 0) return null;
  return {
    made: checks.filter((c) => c.state === 'made').length,
    missed: checks.filter((c) => c.state === 'missed'),
    open: checks.find((c) => c.state === 'open') ?? null,
  };
}

/** When a presence punch that is open now closes: `minutes` after it was due. */
export function presenceCloses(check: Pick<PresencePunch, 'due_at'>, minutes: number): string {
  return new Date(new Date(check.due_at).getTime() + minutes * 60_000).toISOString();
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
/**
 * A presence punch the terminal recorded as missed that nobody has decided on (`day`: the day its stay began), with
 * its penalty so far (left out by a server from before 2026-12-28).
 */
export interface CheckMissed extends WorkerRef { day: string; due_at: string; penalty_min?: number | null; running?: boolean }

export interface ToFix {
  factory_id: string;
  from_day: string;
  exits_missing: ExitMissing[];
  entries_missing: EntryMissing[];
  unknown_punches: UnknownPunch[];
  fingers_lost: LostFinger[];
  /** Presence punches missed that nobody has decided on (2026-12-25); left out by a server from before them. */
  checks_missed?: CheckMissed[];
  total: number;
}

/** An admin's word on a presence punch missed (To fix): present all the same, or not. */
export interface CheckReviewBody { worker_id: string; due_at: string; present: boolean }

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
  // with punch_id or ref_id: in the place of that punch, or of that entry by hand, which then no longer counts
  | { kind: 'add'; worker_id: string; dir: 'in' | 'out'; at: string; reason: string; punch_id?: number; ref_id?: number }
  | { kind: 'direction'; punch_id: number; dir: 'in' | 'out'; reason: string }
  | { kind: 'cancel'; punch_id: number; reason: string }
  | { kind: 'cancel'; ref_id: number; reason: string }
  | { kind: 'assign'; punch_id: number; worker_id: string; reason: string };

/**
 * The reminder to punch (the owner, 2026-12-24: "send remider to each worker 15/20 or maybe 30 min before to
 * punch"): a WhatsApp message to each worker of a shift a little before it starts, in the worker's own language
 * (query-api attendance-reminder.js). Off until an admin switches it on.
 */
export interface PunchReminder {
  factory_id: string;
  /** How long before each shift, in minutes; 0: it is off. */
  minutes: number;
  choices: { minutes: number[] };
  /** WhatsApp is set up on the server: without it nothing can be sent, whatever is switched on. */
  available: boolean;
  /**
   * Workers who can punch and are on a shift, those of them with a mobile number that can be dialled (only they
   * get it), and who the others are (`missing`: their worker ids).
   */
  reach: { on_shift: number; reachable: number; missing: string[] };
  /** The last shift it went out for; null: never yet. */
  last: { shift_start: string; sent: number; failed: number; error: string | null } | null;
}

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
  reminder: (factoryId: string) => ['attendance', factoryId, 'reminder'] as const,
  leaves: (factoryId: string) => ['attendance', factoryId, 'leaves'] as const,
  checks: (factoryId: string) => ['attendance', factoryId, 'checks'] as const,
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

/** A penalty as a column writes it: "2 h 50 m"; a dash for none. */
export function penaltyText(minutes: number | null | undefined, t: Translate = englishTranslator.t): string {
  return minutes && minutes > 0 ? humanMinutes(minutes, t) : '—';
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

const clockFormat = new Intl.DateTimeFormat('en-GB', { timeZone: APP_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** A moment as its date and its time of day in factory time, as date and time fields take them: factoryMoment the other way round. */
export function dayAndClock(iso: string): { day: string; clock: string } {
  return { day: dayKeyAt(iso), clock: clockFormat.format(new Date(iso)) };
}

// ── an entry or exit by hand: a new one, or in the place of one that is there ──
// The owner, 2026-12-31: "i added entry from add an exit, two entry are created for the same day, no, the previous one
// should be edited, also in add box i should see current entry time".

/** A stay an entry or exit is added to or changed in: its day, and what it has. */
export type StayRef = Pick<Stay, 'day' | 'in' | 'out'>;

/** Tells one entry or exit from every other: the terminal's punch, or the record by hand. */
export function eventKey(event: Pick<PunchEvent, 'punch_id' | 'correction_id'>): string {
  return event.punch_id !== null ? `punch-${event.punch_id}` : `hand-${event.correction_id}`;
}

/** What a correction names it by. */
export function eventRef(event: Pick<PunchEvent, 'punch_id' | 'correction_id'>): { punch_id: number } | { ref_id: number } {
  return event.punch_id !== null ? { punch_id: event.punch_id } : { ref_id: event.correction_id as number };
}

/**
 * The months whose days hold what is on record on `day`: its own, and that of the day before (on the first of a month a
 * night shift's exit is in the month its entry was); with that of the stay the box was opened for. [] while the day is
 * not a whole date yet.
 */
export function monthsToAsk(day: string, stay: StayRef | null = null): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return [];
  const before = new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);
  return [...new Set([day, before, ...(stay ? [stay.day] : [])].map((d) => d.slice(0, 7)))];
}

const sameEvent = (a: PunchEvent | null, b: PunchEvent | null) => a !== null && b !== null && eventKey(a) === eventKey(b);

/**
 * What a worker has on record on `day`, stay by stay, oldest first: every stay begun on it or with an entry or exit of
 * that date, and the one the box was opened for whatever its date.
 */
export function staysOn(days: readonly Pick<DayRow, 'stays'>[], day: string, stay: StayRef | null = null): Stay[] {
  const at = (s: Stay) => Date.parse((s.in ?? s.out)?.at ?? '');
  return days.flatMap((d) => d.stays)
    .filter((s) => s.day === day || [s.in, s.out].some((e) => e && dayKeyAt(e.at) === day)
      || (stay !== null && (sameEvent(s.in, stay.in) || sameEvent(s.out, stay.out))))
    .sort((a, b) => at(a) - at(b));
}

/**
 * The entries (or exits) that can be changed instead of adding one: those dated `day`, and the own one of the stay the
 * box was opened for. `start`: the one it changes when nobody has picked any. The stay's own; else the day's only one.
 * null: a new one, where that stay has none, or one of that kind is what the day is missing. undefined: the day has
 * several, so whoever fills in the box says which.
 */
export function changeable(days: readonly Pick<DayRow, 'stays'>[], day: string, dir: 'in' | 'out', stay: StayRef | null = null): {
  events: PunchEvent[];
  start: PunchEvent | null | undefined;
} {
  const stays = staysOn(days, day, stay);
  const own = stays.map((s) => s[dir]).find((e) => sameEvent(e, stay?.[dir] ?? null)) ?? null;
  const events = stays.map((s) => s[dir]).filter((e): e is PunchEvent => e !== null && (dayKeyAt(e.at) === day || e === own));
  if (own) return { events, start: own };
  const missing = stays.some((s) => s[dir] === null);
  if (missing || events.length === 0) return { events, start: null };
  return { events, start: events.length === 1 ? events[0] : undefined };
}

/** Whether `at` is another minute than the one an entry or exit has now. */
export function movesIt(event: Pick<PunchEvent, 'at'>, at: string | null): boolean {
  const now = dayAndClock(event.at);
  return at !== null && at !== factoryMoment(now.day, now.clock);
}

/** In the box's list of what can be changed: a new one instead. */
export const ONE_MORE = 'new';

/** What somebody has done in the box so far; what they have not touched is null, and is as the one to change has it. */
export interface EntryBox {
  dir: 'in' | 'out';
  /** The date and the time of day typed. */
  date: string | null;
  clock: string | null;
  /** Which one to change (eventKey), or ONE_MORE. */
  picked: string | null;
  reason: string;
}

/** The date the box is on: the one typed; else that of the stay's own entry or exit, where that is what it changes; else the day it was opened on. */
export function boxDate(box: EntryBox, day: string, stay: StayRef | null = null): string {
  const own = stay?.[box.dir];
  return box.date ?? (own && box.picked !== ONE_MORE ? dayKeyAt(own.at) : day);
}

/**
 * The box that adds an entry or exit by hand, or changes one: what it shows and what it would send. `days`: the worker's
 * days of monthsToAsk, null until they are known: nothing is saved before that, or two for one day could be made again.
 *   events    what can be changed instead of adding one (changeable)
 *   changes   the one that will be; null: a new one; undefined: not known yet, or the day has several and none is picked
 *   unmoved   the time is still the one it has now: there is nothing to save yet
 *   body      what is sent; null while something is missing
 */
export function entryBox({ workerId, day, stay = null, days, box }: {
  workerId: string;
  day: string;
  stay?: StayRef | null;
  days: readonly Pick<DayRow, 'stays'>[] | null;
  box: EntryBox;
}): { date: string; clock: string; events: PunchEvent[]; changes: PunchEvent | null | undefined; unmoved: boolean; body: CorrectionBody | null } {
  const { dir } = box;
  const date = boxDate(box, day, stay);
  const { events, start } = days ? changeable(days, date, dir, stay) : { events: [], start: undefined };
  const changes = !days ? undefined : box.picked === ONE_MORE ? null : events.find((e) => eventKey(e) === box.picked) ?? start;
  const clock = box.clock ?? (changes ? dayAndClock(changes.at).clock : '');
  const at = factoryMoment(date, clock);
  const unmoved = Boolean(changes && at !== null && !movesIt(changes, at));
  const reason = box.reason.trim();
  const whole = workerId !== '' && at !== null && reason !== '' && changes !== undefined && !unmoved;
  return {
    date, clock, events, changes, unmoved,
    body: whole ? { kind: 'add', worker_id: workerId, dir, at, reason, ...(changes ? eventRef(changes) : null) } : null,
  };
}

/**
 * What a day's penalty is made of: coming late, and presence punches. null where it is not both apart (no penalty, nobody
 * late, or a server that counts coming late in no penalty): the total then says all there is.
 */
export function penaltyParts(day: Pick<DayRow, 'penalty_min' | 'late_min' | 'checks'>): { late: number; presence: number } | null {
  const late = day.late_min ?? 0;
  const presence = (day.checks ?? []).reduce((sum, one) => sum + (one.penalty_min ?? 0), 0);
  return late > 0 && late + presence === day.penalty_min ? { late, presence } : null;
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

/** Each status's colour. Not come is red (the owner, 2026-12-24: "not come red"; it was amber). */
export const STATUS_TONE: Record<TodayStatus, Tone> = { in: 'good', left: 'idle', not_come: 'bad', exit_missing: 'bad' };

/** The colour of a "Not come" count: red as soon as anybody has not come, grey when everybody has. */
export function notComeTone(notCome: number): Tone {
  return notCome > 0 ? STATUS_TONE.not_come : 'idle';
}

/**
 * The statuses in the order Today offers them: who has not come first (the ones to ring), then who is in, who
 * has left, and whose exit is missing (those are under To fix too).
 */
export const STATUS_ORDER: readonly TodayStatus[] = ['not_come', 'in', 'left', 'exit_missing'];

/** How many of a list of today's rows have each status: the counts of what a filter keeps. */
export function countStatuses(rows: ReadonlyArray<Pick<TodayRow, 'status'>>): TodayCounts {
  const counts: TodayCounts = { total: rows.length, in: 0, left: 0, not_come: 0, exit_missing: 0 };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

/**
 * Whose rows Today lists before the person picks: not everybody at once (the owner, 2026-12-24: "dont show all
 * data at once", "only show important data first"). Who has not come; when everybody has, whose exit is missing;
 * else who is in; else who has left.
 */
export function firstStatus(counts: TodayCounts): TodayStatus {
  if (counts.not_come > 0) return 'not_come';
  if (counts.exit_missing > 0) return 'exit_missing';
  if (counts.in > 0) return 'in';
  return counts.left > 0 ? 'left' : 'not_come';
}

/** A status's colour as a count: red and green only while there is somebody to be red or green about. */
export function statusCountTone(status: TodayStatus, count: number): Tone {
  return count > 0 ? STATUS_TONE[status] : 'idle';
}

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

// ── each shift of today ──

export type ShiftsToday =
  /** Nothing to show: the server sent no shifts, or nobody can punch yet (the page says that already). */
  | { kind: 'none' }
  /** Workers can punch and none of them is on a shift: said once, with the way to Workers. */
  | { kind: 'nobody_on_a_shift'; noShift: number }
  | { kind: 'shifts'; shifts: ShiftToday[]; noShift: number };

/**
 * What Today shows of the shifts: one row each once any worker is on a shift, with how many are on none; before
 * that, one line that says where shifts are given. Nothing where nobody can punch.
 */
export function shiftsToday(today: Pick<AttendanceToday, 'shifts' | 'no_shift'>): ShiftsToday {
  const shifts = today.shifts ?? [];
  const noShift = Math.max(0, today.no_shift ?? 0);
  if (shifts.length === 0) return { kind: 'none' };
  if (shifts.some((s) => s.expected > 0)) return { kind: 'shifts', shifts, noShift };
  return noShift > 0 ? { kind: 'nobody_on_a_shift', noShift } : { kind: 'none' };
}

/**
 * Whether a shift of the Shifts list is drawn with a sun (a day shift) or a moon (a night shift): the owner,
 * 2026-12-24, "day shift sun, night shift moon". The server says which, by the shift's hours (not its name: a
 * factory names its shifts as it likes); one that does not say is a day shift.
 */
export function shiftBySun(shift: Pick<ShiftToday, 'by_day'>): boolean {
  return shift.by_day !== false;
}

/**
 * How a worker's shift is shown everywhere but in the Shifts list: by its sun or moon alone, without its name
 * (the owner, 2026-12-24: "except in the shifts above dont use the words Day shift, Night shift, only tell sun
 * moon").
 */
export interface ShiftMark {
  name: string;
  /** A day shift (a sun) or a night shift (a moon); null when the server did not say (one from before this). */
  byDay: boolean | null;
  /**
   * The name has to be written too: the sun or moon alone would not say which shift it is. That is a factory with
   * two shifts by day (or two by night: of three shifts of eight hours, the morning and the afternoon both have a
   * sun), and a server that did not say which it is.
   */
  named: boolean;
}

/** The mark of one of the factory's shifts; null for no shift, or for one the factory does not have. */
export function shiftMark(
  shifts: ReadonlyArray<Pick<TeamShift, 'shift_id' | 'name' | 'by_day'>> | undefined,
  shiftId: string | null | undefined,
): ShiftMark | null {
  if (!shiftId) return null;
  const list = shifts ?? [];
  const shift = list.find((s) => s.shift_id === shiftId);
  if (!shift) return null;
  const byDay = typeof shift.by_day === 'boolean' ? shift.by_day : null;
  const shared = list.some((other) => other.shift_id !== shiftId && other.by_day === byDay);
  return { name: shift.name, byDay, named: byDay === null || shared };
}

// ── what the factory keeps of a worker: profile, department, shift ──

/** The profiles offered before a factory has words of its own: the usual ones of a factory's floor and office. */
export const PROFILE_OPTIONS: readonly string[] = [
  'Machine Operator', 'Helper', 'Shift Supervisor', 'Manager', 'Accountant', 'Maintenance Technician', 'Electrician', 'Quality Inspector',
  'Material Handler',
];
/** The longest profile or department (query-api worker-details.js LABEL_MAX). */
export const LABEL_MAX = 40;

const sameWord = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The words to choose from, each once: `first` (the usual profiles), then the factory's own that are not among
 * them, then `current` (what the worker has now) if it is none of those, so a form always shows what is saved.
 */
export function wordChoices(first: readonly string[], inUse: readonly string[] | undefined, current?: string | null): string[] {
  const out: string[] = [];
  for (const word of [...first, ...(inUse ?? []), current ?? '']) {
    const tidy = word.trim();
    if (tidy && !out.some((have) => sameWord(have, tidy))) out.push(tidy);
  }
  return out;
}

/**
 * What a form holds of a worker's details: '' is "none" (of `work_times`: the whole shift). `machine_kind`, `work_times` and
 * `language` are there only where they can be chosen.
 */
export interface DetailsForm { role: string; department: string; shift_id: string; machine_kind?: string; work_times?: string; language?: MessageLanguage }

/** The details as the API takes them. */
export interface DetailsBody {
  role: string; department: string | null; shift_id: string | null; machine_kind?: string | null; work_times?: string | null; language?: MessageLanguage;
}

/**
 * A worker's details as a form starts with them; a new worker starts with the first of the usual profiles. A shift
 * that is not among `shifts` (the factory's, when they are known) is no shift, and a machine that is not on the list
 * (`kinds`) is no machine: neither could be saved again. Without the list no machine is asked about, without `times`
 * (AttendanceWorkers.work_times_choices) no working hours, and without `languages` no language; a new worker's is the first.
 */
export function detailsFormOf(
  worker?: (WorkerDetails & Pick<TeamWorker, 'machine_kind' | 'work_times' | 'language'>) | null,
  shifts?: ReadonlyArray<Pick<TeamShift, 'shift_id'>>,
  kinds?: readonly MachineKind[],
  times?: readonly string[],
  languages?: readonly MessageLanguage[],
): DetailsForm {
  const shift = worker?.shift_id ?? '';
  return {
    role: worker?.role?.trim() || PROFILE_OPTIONS[0],
    department: worker?.department?.trim() ?? '',
    shift_id: shifts && !shifts.some((s) => s.shift_id === shift) ? '' : shift,
    ...(kinds && kinds.length > 0 ? { machine_kind: kinds.find((k) => k.id === worker?.machine_kind)?.id ?? '' } : {}),
    ...(times ? { work_times: worker?.work_times ?? '' } : {}),
    ...(languages && languages.length > 0 ? { language: languages.find((one) => one === worker?.language) ?? languages[0] } : {}),
  };
}

/** The details as they are sent: no department, shift or machine is null (it is taken away), and so are working hours that are the whole shift; the profile is always there. */
export function detailsBody(form: DetailsForm): DetailsBody {
  return {
    role: form.role.trim(), department: form.department.trim() || null, shift_id: form.shift_id || null,
    ...(form.machine_kind === undefined ? {} : { machine_kind: form.machine_kind || null }),
    ...(form.work_times === undefined ? {} : { work_times: form.work_times || null }),
    ...(form.language === undefined ? {} : { language: form.language }),
  };
}

/** Working hours, "09:00-17:00", taken apart: from, to, and how many hours that is (8.5 with a half; over midnight too). */
export function splitTimes(times: string): { from: string; to: string; hours: number } {
  const [from, to] = times.split('-');
  const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
  return { from, to, hours: ((minutes(to) - minutes(from) + 1440) % 1440) / 60 };
}

/** ...and as people read them: "09:00 am – 05:00 pm (8 hours)". */
export function timesText(times: string, t: Translate, locale: Locale): string {
  const { from, to, hours } = splitTimes(times);
  return `${clockList([from], locale)} – ${clockList([to], locale)} (${t('{n} hours', { n: String(Math.round(hours * 100) / 100) })})`;
}

/** A shift as working hours, "08:00-20:00"; null when it is none of the factory's, or its times are not known. */
export function shiftTimes(shifts: ReadonlyArray<Pick<TeamShift, 'shift_id' | 'start_hour' | 'duration_hours'>> | undefined, shiftId: string | null | undefined): string | null {
  const shift = shifts?.find((s) => s.shift_id === shiftId);
  if (shift?.start_hour === undefined || !shift.duration_hours) return null;
  const clock = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`;
  return `${clock(shift.start_hour)}-${clock(shift.start_hour + shift.duration_hours)}`;
}

/** The working hours a factory defined, each with how many who work here are on them (those in use stay); null from a server from before them. */
export function definedTimesList(data: Pick<AttendanceWorkers, 'workers' | 'work_times_choices'>): { times: string; workers: number }[] | null {
  return data.work_times_choices?.map((times) => ({ times, workers: data.workers.filter((w) => isActive(w) && w.work_times === times).length })) ?? null;
}

/** The half hours of a day, to pick a time from. */
export const HALF_HOURS: readonly string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

/** Why these times cannot be defined: 'length' (under an hour or over sixteen: the server's rule), 'there' (defined already); null: they can. */
export function timesProblem(times: string, defined: readonly string[]): 'length' | 'there' | null {
  const { hours } = splitTimes(times);
  if (hours < 1 || hours > 16) return 'length';
  return defined.includes(times) ? 'there' : null;
}

/** The name of a worker's machine on the list; null for none (or one that is not on it). */
export function machineName(worker: Pick<TeamWorker, 'machine_kind'>, kinds: readonly MachineKind[] | undefined): string | null {
  return kinds?.find((k) => k.id === worker.machine_kind)?.name ?? null;
}

/**
 * Whether the form says, under the machine chosen, where its WhatsApp alerts are given out: on the machine's own page
 * (the owner, 2026-12-30: not every worker is to have them). Not where none go out from, nor with no machine chosen.
 */
export function machineMessageNote(form: DetailsForm, messages: boolean | undefined): boolean {
  return Boolean(messages && form.machine_kind);
}

/**
 * Whether the form says that the worker is told on WhatsApp that they were added (the owner, 2027-01-01: "as soon as i add worker
 * in teams app, i need to send them welcome whatsapp message"): where messages go out from, of somebody new, or of one who has
 * had no mobile number (query-api notify/welcome-messages.js: once on each number, while they are new).
 */
export function welcomeNote(here: Pick<AttendanceWorkers, 'languages' | 'machine_messages'>, worker?: Pick<TeamWorker, 'number_ok'> | null): boolean {
  return Boolean(here.languages && here.machine_messages && !worker?.number_ok);
}

/** The last line of a list of words: a new one is typed. (No word is this: a word is saved without the space around it.) */
export const NEW_WORD = ' new ';

/** What picking a line of a list of words means: a new word is being typed (none yet), or that word is the one. */
export function wordPicked(picked: string): { typing: boolean; value: string } {
  return picked === NEW_WORD ? { typing: true, value: '' } : { typing: false, value: picked };
}

/**
 * A new worker as they are sent: their name and profile always; their code, phone, machine and language when given; their
 * department, shift and working hours only when they are added at the plant the form is open in (`elsewhere` false). A
 * department and a shift are a plant's own (and working hours are of a shift), so a worker added at another plant is given
 * them there; the list of machines is every plant's.
 */
export function newWorkerBody(
  form: { name: string; employee_code: string; phone: string },
  details: DetailsForm,
  elsewhere: boolean,
  operator: OperatorLogin | null = null,
): {
  name: string; role: string; employee_code?: string; phone?: string; department?: string; shift_id?: string; machine_kind?: string; work_times?: string;
  language?: MessageLanguage; login_role?: 'operator'; email?: string; password?: string;
} {
  const sent = detailsBody(details);
  const code = form.employee_code.trim();
  const phone = form.phone.trim();
  return {
    name: form.name.trim(),
    ...(code ? { employee_code: code } : {}),
    role: sent.role,
    ...(!elsewhere && sent.department ? { department: sent.department } : {}),
    ...(!elsewhere && sent.shift_id ? { shift_id: sent.shift_id } : {}),
    ...(!elsewhere && sent.work_times ? { work_times: sent.work_times } : {}),
    ...(sent.machine_kind ? { machine_kind: sent.machine_kind } : {}),
    ...(sent.language ? { language: sent.language } : {}),
    ...(phone ? { phone } : {}),
    // the factory's operator: their sign-in is made with them (a worker is sent with none of this)
    ...(operator ? { login_role: 'operator' as const, email: operator.email.trim().toLowerCase(), password: operator.password } : {}),
  };
}

/**
 * What a new person is in the app (the owner, 2026-12-24: "while adding worker: he can be operator too: ask for
 * roll"): a worker, or the factory's operator, who runs its day's work and so needs a sign-in.
 */
export type AppRole = 'employee' | 'operator';

/** The sign-in an operator is added with. */
export interface OperatorLogin { email: string; password: string }

/** The shortest password a sign-in takes (the server's rule). */
export const PASSWORD_MIN = 8;

/** Whether an operator's sign-in can be sent: something that reads as an email, and a password long enough. */
export function operatorLoginValid(login: OperatorLogin): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login.email.trim()) && login.password.length >= PASSWORD_MIN;
}

/** Whether a form's details can be saved: a profile is there, and no word is too long. */
export function detailsValid(form: DetailsForm): boolean {
  const role = form.role.trim();
  return role.length > 0 && role.length <= LABEL_MAX && form.department.trim().length <= LABEL_MAX;
}

// ── the shift of a day ──

/** Which day the sheet is on: today, tomorrow, or one picked from the calendar. */
export type DayPick = 'today' | 'tomorrow' | 'other';

/** A day moved by whole days: "2026-12-31" and 1 is "2027-01-01". A day is a date, so nothing of clocks comes into it. */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** Which of the three choices a day is, seen from `today`. */
export function dayPickOf(day: string, today: string): DayPick {
  if (day === today) return 'today';
  return day === addDays(today, 1) ? 'tomorrow' : 'other';
}

/** Whether `day` is a date whose shift can be set: written as one, a date that exists, and within `range`. */
export function shiftDayAllowed(day: string, range: ShiftDayRange | undefined): boolean {
  if (!range || !/^\d{4}-\d{2}-\d{2}$/.test(day) || addDays(day, 0) !== day) return false;
  return day >= range.from && day <= range.to;
}

/** The day's own shift of a worker; undefined when that day has none of its own (they are on their usual shift). */
export function ownShiftOn(worker: Pick<TeamWorker, 'shift_days'>, day: string): ShiftDay | undefined {
  return (worker.shift_days ?? []).find((one) => one.day === day);
}

/** The shift a worker is on that day, as a form holds it: the day's own, else their usual one; '' is no shift. */
export function shiftOfDay(worker: Pick<TeamWorker, 'shift_id' | 'shift_days'>, day: string): string {
  const own = ownShiftOn(worker, day);
  return (own ? own.shift_id : worker.shift_id) ?? '';
}

/**
 * Whether saving would change anything: the shift chosen for the day is not the one the worker is on that day
 * already. Choosing their usual shift for a day that has none of its own changes nothing.
 */
export function dayShiftChanges(worker: Pick<TeamWorker, 'shift_id' | 'shift_days'>, day: string, shiftId: string): boolean {
  return shiftOfDay(worker, day) !== shiftId;
}

// ── leaves ──

/**
 * A leave (the owner, 2026-12-24: "add one more tab: Leaves ... it helps in applying leaves, on that day no need to
 * disturb any worker by sending whatsapp alerts"; query-api leaves.js): a worker's, or everybody's (a holiday),
 * from one day to another, both included.
 */
export interface Leave {
  leave_id: number;
  /** A holiday: nobody is named. */
  everybody: boolean;
  worker_id: string | null;
  name: string | null;
  employee_code: string | null;
  from_day: string;
  to_day: string;
  /** How many days, its first and its last both counted. */
  days: number;
  note: string | null;
  /** Running today, still to come, or over. */
  state: 'now' | 'coming' | 'over';
  made_by: string | null;
  made_at: string | null;
}

/** The Leaves tab's answer: the leaves that stand from a month back on, who can be given one, and for which days. */
export interface Leaves {
  factory_id: string;
  today: string;
  leaves: Leave[];
  workers: Array<{ worker_id: string; name: string; employee_code: string | null }>;
  days: { from: string; to: string };
}

/** In the form's "Who" list: everybody (a holiday). No worker's id is this. */
export const EVERYBODY = '*';
export const LEAVE_NOTE_MAX = 200;
/** The longest one leave (the server's rule). */
export const LEAVE_MAX_DAYS = 92;

/** What the form for a new leave holds: who ('' none chosen yet, EVERYBODY, or a worker's id), the days, why. */
export interface LeaveForm { who: string; from: string; to: string; note: string }

/** A new leave's form as it opens: nobody chosen, today alone. */
export function leaveFormOf(today: string): LeaveForm {
  return { who: '', from: today, to: today, note: '' };
}

/** How many days from `from` to `to`, both counted; 0 when either is not a date or they are the wrong way round. */
export function leaveDayCount(from: string, to: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || addDays(from, 0) !== from || addDays(to, 0) !== to || to < from) return 0;
  const utc = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  return Math.round((utc(to) - utc(from)) / 86_400_000) + 1;
}

/**
 * What still stops a new leave from being saved, the first of: nobody chosen (`who`), days that are no dates or the
 * wrong way round (`days`), days outside those the server takes (`range`), too many days (`long`); null: it can go.
 */
export function leaveFormProblem(form: LeaveForm, days: { from: string; to: string } | undefined): 'who' | 'days' | 'range' | 'long' | null {
  if (!form.who) return 'who';
  const count = leaveDayCount(form.from, form.to);
  if (count === 0) return 'days';
  if (days && (form.from < days.from || form.to > days.to)) return 'range';
  if (count > LEAVE_MAX_DAYS) return 'long';
  return null;
}

/** A new leave as it is sent: everybody, or the worker; the days; why, only when something was written. */
export function leaveBody(form: LeaveForm): { everybody?: true; worker_id?: string; from: string; to: string; note?: string } {
  const note = form.note.trim();
  return {
    ...(form.who === EVERYBODY ? { everybody: true as const } : { worker_id: form.who }),
    from: form.from,
    to: form.to,
    ...(note ? { note } : {}),
  };
}

/** The leaves as the tab lists them: those running today, those to come (soonest first), those over (latest first). */
export function leaveGroups(leaves: readonly Leave[]): { now: Leave[]; coming: Leave[]; over: Leave[] } {
  return {
    now: leaves.filter((l) => l.state === 'now'),
    coming: leaves.filter((l) => l.state === 'coming'),
    over: leaves.filter((l) => l.state === 'over').reverse(),
  };
}

/** Whether a holiday (everybody on leave) runs today. */
export function holidayToday(leaves: readonly Leave[]): boolean {
  return leaves.some((l) => l.state === 'now' && l.everybody);
}

// ── which workers a list shows: by shift, by department ──

/** Which workers a list shows (the owner, 2026-12-24: "add filters to filter workers based on department/shift"): '' is everybody. */
/**
 * Which workers a list shows: a shift, a department, a role (their profile: the owner, 2026-12-24, "along with
 * department, show role filter"). `everyone`: the Workers list's "All" (with those who left the factory) instead of
 * its "Active", which it opens on ("show filter, next to "All", "Active", active should be default open").
 */
export interface WorkerFilter { shift: string; department: string; role: string; everyone?: boolean }
export const NO_FILTER: WorkerFilter = { shift: '', department: '', role: '' };

/** Whether a filter leaves anybody out (of those it chooses between: "All" and "Active" are the list's own). */
export function filterOn(filter: WorkerFilter): boolean {
  return Boolean(filter.shift || filter.department || filter.role);
}

/** The departments of a list of workers, each once, in the order of the alphabet: what the department filter offers. */
export function departmentsOf(workers: ReadonlyArray<Pick<WorkerDetails, 'department'>>): string[] {
  const out: string[] = [];
  for (const w of workers) {
    const department = w.department?.trim();
    if (department && !out.some((have) => sameWord(have, department))) out.push(department);
  }
  return out.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

/** The roles (profiles) of a list of workers, each once, in the order of the alphabet: what the role filter offers. */
export function rolesOf(workers: ReadonlyArray<Pick<WorkerDetails, 'role'>>): string[] {
  const out: string[] = [];
  for (const w of workers) {
    const role = w.role?.trim();
    if (role && !out.some((have) => sameWord(have, role))) out.push(role);
  }
  return out.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

/** The factory's shifts that somebody of a list is on: what the shift filter offers (a shift nobody is on would show nobody). */
export function shiftsInUse<S extends Pick<TeamShift, 'shift_id'>>(shifts: readonly S[] | undefined, workers: ReadonlyArray<Pick<WorkerDetails, 'shift_id'>>): S[] {
  return (shifts ?? []).filter((s) => workers.some((w) => w.shift_id === s.shift_id));
}

/**
 * A filter as it applies to a list now: a shift nobody of the list is on any more, or a department nobody has any
 * more (the list was read again, a worker was moved), is dropped, so a list never stays empty with no way back.
 */
export function validFilter(
  filter: WorkerFilter, shifts: ReadonlyArray<Pick<TeamShift, 'shift_id'>>, departments: readonly string[], roles: readonly string[] = [],
): WorkerFilter {
  const out: WorkerFilter = {
    shift: shifts.some((s) => s.shift_id === filter.shift) ? filter.shift : '',
    department: departments.find((d) => sameWord(d, filter.department)) ?? '',
    role: roles.find((r) => sameWord(r, filter.role ?? '')) ?? '',
  };
  if (filter.everyone && !out.shift) out.everyone = true;   // a shift is somebody's who works here: "Active" with it
  return out;
}

/** The workers a filter keeps (its shift, department and role; who works here is the list's to choose: `everyone`). */
export function filterWorkers<W extends Pick<WorkerDetails, 'department' | 'shift_id' | 'role'>>(workers: readonly W[], filter: WorkerFilter): W[] {
  if (!filterOn(filter)) return [...workers];
  return workers.filter((w) => (!filter.shift || w.shift_id === filter.shift)
    && (!filter.department || sameWord(w.department ?? '', filter.department))
    && (!filter.role || sameWord(w.role ?? '', filter.role)));
}

// ── the reminder to punch ──

/** The waits an admin chooses between, "off" first: [0, 15, 20, 30]. */
export function reminderWaits(reminder: Pick<PunchReminder, 'choices'>): number[] {
  return [0, ...reminder.choices.minutes.filter((m) => m > 0)];
}

/** Whether the reminder goes out at all. */
export function reminderOn(reminder: Pick<PunchReminder, 'minutes'> | null | undefined): boolean {
  return (reminder?.minutes ?? 0) > 0;
}

/**
 * Whom the reminder reaches, for the sentence under its setting: nobody is on a shift yet; every worker on a
 * shift has a mobile number; or only some have, and the rest get nothing.
 */
export type ReminderReach =
  | { kind: 'nobody' }
  | { kind: 'all'; count: number }
  | { kind: 'some'; reachable: number; count: number };

export function reminderReach(reach: Pick<PunchReminder['reach'], 'on_shift' | 'reachable'>): ReminderReach {
  if (reach.on_shift <= 0) return { kind: 'nobody' };
  if (reach.reachable >= reach.on_shift) return { kind: 'all', count: reach.on_shift };
  return { kind: 'some', reachable: Math.max(0, reach.reachable), count: reach.on_shift };
}

/**
 * The workers whose rows say something of their mobile number: while the reminder is on, those who would get it
 * but for the number. Who they are is the server's to say (reach.missing: the rule that sends is the rule that
 * lists them); nobody while it is off, or before it is known.
 */
export function phoneNotes(reminder: Pick<PunchReminder, 'minutes' | 'reach'> | null | undefined): ReadonlySet<string> {
  return new Set(reminder && reminderOn(reminder) ? reminder.reach.missing ?? [] : []);
}

/** What such a row says: they have no number ('none'), or the one they have cannot be dialled ('check'). Null: nothing. */
export function phoneNote(worker: Pick<TeamWorker, 'worker_id' | 'phone'>, missing: ReadonlySet<string>): 'none' | 'check' | null {
  if (!missing.has(worker.worker_id)) return null;
  return worker.phone?.trim() ? 'check' : 'none';
}

/** A worker's details and mobile number as the edit sheet sends them: no number is null (it is taken away). */
export function workerEditBody(form: DetailsForm, phone: string): DetailsBody & { phone: string | null } {
  return { ...detailsBody(form), phone: phone.trim() || null };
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

/**
 * What a worker's row says of their fingers in words: how many are on their way off the terminal (0: nothing). That
 * none is registered is the row's struck fingerprint alone (the owner, 2026-12-24: "no more need to show no finger
 * registered?"), and all being well says nothing (the owner: "only show important data first").
 */
export function fingersBeingRemoved(worker: Pick<TeamWorker, 'fingers'>): number {
  return fingerCounts(worker).removing;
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

/** Whether the server would not change an entry because somebody else did first (409): what is on record is read again. */
export function entryChanged(error: unknown): boolean {
  return (error as { body?: { code?: unknown } | null } | null)?.body?.code === 'entry_changed';
}

// ── the month's file ──

/**
 * The month's sheet as the rows of its file: one per worker, as the screen lists them, then the totals. Hours are
 * written twice: as hours and minutes ("9:05") and as minutes, for adding up in a spreadsheet. Built from the
 * answer of the download call alone, so the file is the screen, figure for figure. Where the factory has penalties
 * (hasPenalties) they follow, written twice as well, in columns of their own at the end: the hours are as they were,
 * and the columns before them stay where a factory's own spreadsheet looks for them.
 */
export function monthCsvRows(sheet: Pick<MonthSheet, 'rows' | 'totals'>, totalLabel = 'Total'): CsvCell[][] {
  const penalty = (one: Totals): CsvCell[] => (hasPenalties(sheet) ? [clockHours(one.penalty_min ?? 0), one.penalty_min ?? 0] : []);
  const rows: CsvCell[][] = sheet.rows.map((r) => [
    r.employee_code ?? '', r.name, r.days_present, clockHours(r.minutes), r.minutes, r.incomplete_days, ...penalty(r),
  ]);
  const { totals } = sheet;
  rows.push(['', totalLabel, totals.days_present, clockHours(totals.minutes), totals.minutes, totals.incomplete_days, ...penalty(totals)]);
  return rows;
}

/** The headings over monthCsvRows. */
export function monthCsvHeaders(sheet: Pick<MonthSheet, 'totals'>, t: Translate = englishTranslator.t): string[] {
  return [
    t('Employee code'), t('Name'), t('Days present'), t('Hours'), t('Minutes'), t('Days not complete'),
    ...(hasPenalties(sheet) ? [t('Penalty'), t('Penalty (minutes)')] : []),
  ];
}

/** Whether a sheet has the column of penalties: the factory has presence punches, or shifts to be late for, whether or not anybody has one. */
export function hasPenalties(sheet: { totals: Totals }): boolean {
  return sheet.totals.penalty_min !== undefined;
}

/** The file's name: attendance-<factory>-<month>.csv. */
export function monthCsvName(factoryId: string, month: string): string {
  return `attendance-${factoryId}-${month}.csv`;
}
