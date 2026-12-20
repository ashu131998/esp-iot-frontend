/**
 * The Stop summary's own rules (lib/stop-summary.ts): which day the filter means, in factory time; the one sentence
 * to read first; a reason's or a machine's share of the stopped time; how many stops are listed; and when a stop's
 * date has to be written beside its time.
 */
import { describe, expect, it } from 'vitest';

import {
  STOPS_MAX, STOPS_STEP, choiceForDay, dayKeyAt, dayOfChoice, isDayKey, nextStopsLimit, shareOf, shiftDay, stopHeadline, stopSpan,
  stopSummaryAllKey, stopSummaryKey,
} from '@/lib/stop-summary';

const NOW = new Date('2026-12-18T04:00:00Z');   // 9:30 am on 18 Dec in the factory

describe('the day, in factory time', () => {
  it('the factory\'s calendar day, whatever the phone\'s time zone', () => {
    expect(dayKeyAt(NOW)).toBe('2026-12-18');
    expect(dayKeyAt('2026-12-17T18:29:59Z')).toBe('2026-12-17');   // 11:59 pm there
    expect(dayKeyAt('2026-12-17T18:30:00Z')).toBe('2026-12-18');   // midnight there
    expect(dayKeyAt(NOW.getTime())).toBe('2026-12-18');
  });

  it('a day moved by days, across months and years', () => {
    expect(shiftDay('2026-12-18', -1)).toBe('2026-12-17');
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftDay('2026-12-18', 0)).toBe('2026-12-18');
  });

  it('a real day written YYYY-MM-DD', () => {
    expect(isDayKey('2026-12-18')).toBe(true);
    for (const bad of ['2026-02-30', '18/12/2026', '2026-12-18T00:00', '', null, undefined, 20261218]) expect(isDayKey(bad), String(bad)).toBe(false);
  });

  it('Today and Yesterday follow the calendar; a picked day stays', () => {
    expect(dayOfChoice({ kind: 'today' }, NOW)).toBe('2026-12-18');
    expect(dayOfChoice({ kind: 'yesterday' }, NOW)).toBe('2026-12-17');
    expect(dayOfChoice({ kind: 'day', day: '2026-12-07' }, NOW)).toBe('2026-12-07');
    // the app left open past midnight: Today is the new day
    expect(dayOfChoice({ kind: 'today' }, new Date('2026-12-18T18:30:00Z'))).toBe('2026-12-19');
  });

  it('a day picked on the calendar: today and yesterday become their own buttons', () => {
    expect(choiceForDay('2026-12-18', NOW)).toEqual({ kind: 'today' });
    expect(choiceForDay('2026-12-17', NOW)).toEqual({ kind: 'yesterday' });
    expect(choiceForDay('2026-12-07', NOW)).toEqual({ kind: 'day', day: '2026-12-07' });
  });

  it('a day after today, or not a day (the field cleared): nothing changes', () => {
    expect(choiceForDay('2026-12-19', NOW)).toBeNull();
    expect(choiceForDay('', NOW)).toBeNull();
    expect(choiceForDay('2026-02-31', NOW)).toBeNull();
  });
});

describe('the one sentence to read first', () => {
  const day = (over: { stops?: number; still_stopped?: number; without_reason?: number; carried_over_total?: number; alerts_on?: boolean | null; recorded?: boolean | null } = {}) => (
    { stops: 3, still_stopped: 0, without_reason: 0, carried_over_total: 0, alerts_on: true as boolean | null, ...over }
  );

  it('a machine still stopped comes first: today\'s, and those still going from earlier days', () => {
    expect(stopHeadline(day({ still_stopped: 1, without_reason: 2 }))).toEqual({ kind: 'still_stopped', tone: 'bad', count: 1 });
    expect(stopHeadline(day({ still_stopped: 1, carried_over_total: 2 }))).toEqual({ kind: 'still_stopped', tone: 'bad', count: 3 });
    expect(stopHeadline(day({ stops: 0, carried_over_total: 1 }))).toEqual({ kind: 'still_stopped', tone: 'bad', count: 1 });
  });

  it('then stops waiting for a reason; else all in order', () => {
    expect(stopHeadline(day({ without_reason: 2 }))).toEqual({ kind: 'needs_reason', tone: 'warn', count: 2 });
    expect(stopHeadline(day())).toEqual({ kind: 'all_explained', tone: 'good' });
  });

  it('no stops: said so, unless the day\'s stops were not being recorded', () => {
    expect(stopHeadline(day({ stops: 0, recorded: true }))).toEqual({ kind: 'none', tone: 'good' });
    expect(stopHeadline(day({ stops: 0, recorded: null }))).toEqual({ kind: 'none', tone: 'good' });
    expect(stopHeadline(day({ stops: 0, alerts_on: false, recorded: false }))).toEqual({ kind: 'not_recorded', tone: 'idle' });
    // alerts off now, but stops are recorded either way (since 21 Dec 2026): none is none
    expect(stopHeadline(day({ stops: 0, alerts_on: false, recorded: true }))).toEqual({ kind: 'none', tone: 'good' });
    // stops that were recorded show as they are
    expect(stopHeadline(day({ alerts_on: false, recorded: false }))).toEqual({ kind: 'all_explained', tone: 'good' });
  });

  it('an older server, without `recorded`: whether alerts are on says, as before', () => {
    expect(stopHeadline(day({ stops: 0 }))).toEqual({ kind: 'none', tone: 'good' });
    expect(stopHeadline(day({ stops: 0, alerts_on: null }))).toEqual({ kind: 'none', tone: 'good' });
    expect(stopHeadline(day({ stops: 0, alerts_on: false }))).toEqual({ kind: 'not_recorded', tone: 'idle' });
  });
});

describe('a share of the stopped time', () => {
  it('a whole percent of the total', () => {
    expect(shareOf(34, 59)).toBe(58);
    expect(shareOf(59, 59)).toBe(100);
    expect(shareOf(0, 59)).toBe(0);
    expect(shareOf(1, 3)).toBe(33);
  });

  it('no stopped time to be a part of: no share (never 0 % of nothing)', () => {
    expect(shareOf(0, 0)).toBeNull();
    expect(shareOf(5, 0)).toBeNull();
    expect(shareOf(5, Number.NaN)).toBeNull();
    expect(shareOf(Number.NaN, 10)).toBeNull();
    expect(shareOf(70, 59)).toBe(100);   // never over the whole
  });
});

describe('how many stops are listed', () => {
  it('more while there are more, a step at a time, up to the most', () => {
    expect(nextStopsLimit(50, 120, STOPS_STEP)).toBe(100);
    expect(nextStopsLimit(100, 120, 100)).toBe(150);
    expect(nextStopsLimit(120, 120, 150)).toBeNull();          // all shown
    expect(nextStopsLimit(3, 3, STOPS_STEP)).toBeNull();
    expect(nextStopsLimit(STOPS_MAX, 900, STOPS_MAX)).toBeNull();   // the most the page lists
    expect(nextStopsLimit(480, 900, 480)).toBe(STOPS_MAX);
  });

  it('each day and size has its own cached answer; all of a factory\'s are refreshed together', () => {
    expect(stopSummaryKey('mill', '2026-12-18', 50)).toEqual(['stop-summary', 'mill', '2026-12-18', 50]);
    expect(stopSummaryKey('mill', '2026-12-18', 50).slice(0, 2)).toEqual([...stopSummaryAllKey('mill')]);
  });
});

describe('when a stop was', () => {
  const day = '2026-12-07';
  it('within the day: times only', () => {
    expect(stopSpan({ down_since: '2026-12-07T11:25:00Z', resolved_at: '2026-12-07T11:46:00Z' }, day)).toEqual({ startsOtherDay: false, endsOtherDay: false, going: false });
  });

  it('past midnight: the end names its day', () => {
    expect(stopSpan({ down_since: '2026-12-07T18:20:00Z', resolved_at: '2026-12-07T18:50:00Z' }, day)).toEqual({ startsOtherDay: false, endsOtherDay: true, going: false });
  });

  it('still going, from an earlier day (listed with today): the start names its day', () => {
    expect(stopSpan({ down_since: '2026-12-06T14:30:00Z', resolved_at: null }, day)).toEqual({ startsOtherDay: true, endsOtherDay: false, going: true });
  });
});
