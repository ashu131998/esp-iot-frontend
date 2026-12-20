/**
 * The Alerts app's Stop summary (the owner, 2026-12-18: "create new tab, Stop summary, showing the stops, also give
 * filter for day"): what the API gives for a day (query-api stop-summary.js has the rules: a stop belongs to the
 * day it began on, with its whole length; every total is the sum of the stops' own whole minutes), and the page's
 * own small rules: which day is chosen, the one sentence to read first, shares of the stopped time.
 * Pure: tested in lib/__tests__/stop-summary.test.ts.
 */
import type { Tone } from '@/components/ui/simple';
import { APP_TZ } from '@/lib/shifts';
import type { DowntimeReport } from '@/lib/types';

/** A stop with its length in whole minutes (until the machine ran again, or so far), as the server counted it. */
export interface StopRow extends DowntimeReport {
  minutes: number;
}

export interface StopSummary {
  factory_id: string;
  /** The day shown, "YYYY-MM-DD" in factory time, and its bounds. */
  day: string;
  from: string;
  to: string;
  today: boolean;
  as_of: string;
  /** Whether the factory's alerts are on now; null when that could not be told. */
  alerts_on: boolean | null;
  /**
   * Whether this day's stops were recorded: every day since stops are recorded with alerts on or off (2026-12-21);
   * before that, only while alerts were on (as far as can be told). Absent from an older server: `alerts_on` says.
   */
  recorded?: boolean | null;
  stops: number;
  stopped_minutes: number;
  still_stopped: number;
  without_reason: number;
  longest: { report_id: string; machine_id: string | null; machine_name: string | null; minutes: number } | null;
  /** By reason, most stopped time first; `code` null: no reason given. */
  reasons: Array<{ code: string | null; label: string | null; stops: number; minutes: number }>;
  machines: Array<{ machine_id: string; machine_name: string; stops: number; minutes: number }>;
  /** Today only: stops that began on an earlier day and are still going (never in today's figures). */
  carried_over: StopRow[];
  carried_over_total: number;
  /** The day's stops, newest first: the first `limit` of `total`. */
  reports: StopRow[];
  total: number;
  limit: number;
  offset: number;
}

/** How many of the day's stops are listed at first, how many more each "Show more" adds, and the most ever. */
export const STOPS_STEP = 50;
export const STOPS_MAX = 500;
/** How many machines "By machine" lists before "Show all" (a shed of 20 looms would push the stops off the screen). */
export const MACHINES_FIRST = 5;
/** Today's summary is asked for again this often while the page is open. */
export const STOPS_REFRESH_MS = 30_000;

export const stopSummaryAllKey = (factoryId: string) => ['stop-summary', factoryId] as const;
export const stopSummaryKey = (factoryId: string, day: string, limit: number) => ['stop-summary', factoryId, day, limit] as const;

const DAY_MS = 86_400_000;
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TZ });

/** The calendar day of a moment in factory time, "YYYY-MM-DD". */
export function dayKeyAt(when: Date | string | number): string {
  return dayFormat.format(when instanceof Date ? when : new Date(when));
}

/** A day key moved by `delta` days (through noon in factory time, so it never slips a day). */
export function shiftDay(dayKey: string, delta: number): string {
  return dayKeyAt(new Date(new Date(`${dayKey}T12:00:00+05:30`).getTime() + delta * DAY_MS));
}

/** A real calendar day written "YYYY-MM-DD". */
export function isDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** What the day filter holds: today and yesterday follow the calendar; a picked day stays as picked. */
export type DayChoice = { kind: 'today' } | { kind: 'yesterday' } | { kind: 'day'; day: string };

/** The day a choice means now. */
export function dayOfChoice(choice: DayChoice, now: Date = new Date()): string {
  const today = dayKeyAt(now);
  if (choice.kind === 'today') return today;
  if (choice.kind === 'yesterday') return shiftDay(today, -1);
  return choice.day;
}

/**
 * The choice for a day picked on the calendar: today and yesterday become their own buttons; a day that is not
 * one, or is after today, changes nothing (null).
 */
export function choiceForDay(value: string, now: Date = new Date()): DayChoice | null {
  if (!isDayKey(value)) return null;
  const today = dayKeyAt(now);
  if (value > today) return null;
  if (value === today) return { kind: 'today' };
  if (value === shiftDay(today, -1)) return { kind: 'yesterday' };
  return { kind: 'day', day: value };
}

/** The one sentence to read first, and its colour. */
export type StopHeadline =
  | { kind: 'not_recorded'; tone: Tone }
  | { kind: 'none'; tone: Tone }
  | { kind: 'still_stopped'; tone: Tone; count: number }
  | { kind: 'needs_reason'; tone: Tone; count: number }
  | { kind: 'all_explained'; tone: Tone };

/**
 * What matters most about the day, in this order: a machine still stopped (today's, and those still going from
 * earlier days); stops waiting for a reason; else all is in order. A day with no stops whose stops were not being
 * recorded (before 21 Dec 2026, alerts off) is "not recorded", never "no stops".
 */
export function stopHeadline(summary: Pick<StopSummary, 'stops' | 'still_stopped' | 'without_reason' | 'carried_over_total' | 'alerts_on' | 'recorded'>): StopHeadline {
  const stillStopped = Math.max(0, summary.still_stopped) + Math.max(0, summary.carried_over_total);
  if (stillStopped > 0) return { kind: 'still_stopped', tone: 'bad', count: stillStopped };
  const recorded = summary.recorded === undefined ? summary.alerts_on : summary.recorded;
  if (summary.stops <= 0) return recorded === false ? { kind: 'not_recorded', tone: 'idle' } : { kind: 'none', tone: 'good' };
  if (summary.without_reason > 0) return { kind: 'needs_reason', tone: 'warn', count: summary.without_reason };
  return { kind: 'all_explained', tone: 'good' };
}

/** A part of the stopped time as a whole percent of it; null when there is no stopped time to be a part of. */
export function shareOf(minutes: number, total: number): number | null {
  if (!(total > 0) || !(minutes >= 0)) return null;
  return Math.min(100, Math.round((minutes / total) * 100));
}

/** Whether more of the day's stops can be listed, and how many to ask for next. */
export function nextStopsLimit(shown: number, total: number, limit: number): number | null {
  if (shown >= total || limit >= STOPS_MAX) return null;
  return Math.min(STOPS_MAX, limit + STOPS_STEP);
}

/** When a stop was: whether it began or ended on another day than the one shown (then its date is written too). */
export function stopSpan(stop: Pick<StopRow, 'down_since' | 'resolved_at'>, day: string): { startsOtherDay: boolean; endsOtherDay: boolean; going: boolean } {
  return {
    startsOtherDay: dayKeyAt(stop.down_since) !== day,
    endsOtherDay: stop.resolved_at ? dayKeyAt(stop.resolved_at) !== day : false,
    going: !stop.resolved_at,
  };
}
