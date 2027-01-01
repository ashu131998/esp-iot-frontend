/**
 * Presence punches, the app's side (lib/attendance.ts): how many a shift a worker is on and how that is said (the owner,
 * 2026-12-29: "once", "twice", "thrice", etc "till 8"), and what a row says of a worker's presence punches.
 */
import { describe, expect, it } from 'vitest';

import {
  attendanceKeys, checkTimesValue, clockList, madeLateBy, presenceCloses, presenceSummary, timesWord,
  type CheckChoices, type PresencePunch,
} from '@/lib/attendance';
import { englishTranslator } from '@/lib/i18n/translate';

const choices = (most: number): CheckChoices => ({
  times: Array.from({ length: most }, (_, i) => ({ times: i + 1, at: [], ready: true })), now: { times: 1, at: [] },
});
const punch = (clock: string, state: PresencePunch['state'], at: string | null = null): PresencePunch => ({
  due_at: `2026-12-18T${clock}:00+05:30`, state, at: at && `2026-12-18T${at}:00+05:30`, uncertain: false,
});

describe('how many presence punches a shift', () => {
  it('the count a worker is on: once for everybody who has none of their own, never more than their shift has room for', () => {
    expect(checkTimesValue({ check_times: 3, check_choices: choices(8) })).toBe(3);
    expect(checkTimesValue({ check_choices: choices(8) })).toBe(1);
    expect(checkTimesValue({ check_times: 8, check_choices: choices(5) })).toBe(5);
    expect(checkTimesValue({ check_times: 0, check_choices: choices(8) })).toBe(1);
  });

  it('nothing to pick: a shift with no room for one, or a server from before the counts', () => {
    expect(checkTimesValue({ check_times: 2, check_choices: choices(0) })).toBeNull();
    expect(checkTimesValue({ check_times: 2, check_choices: {} })).toBeNull();
    expect(checkTimesValue({})).toBeNull();
  });

  it('said in the owner\'s own words: once, twice, thrice, then the number', () => {
    const { t, tn } = englishTranslator;
    expect([1, 2, 3, 4, 8].map((n) => timesWord(n, t, tn))).toEqual(['Once', 'Twice', 'Thrice', '4 times', '8 times']);
  });

  it('when they are: times of the factory\'s day, as people read them', () => {
    expect(clockList(['12:00', '16:00'], 'en').toLowerCase()).toBe('12:00 pm, 04:00 pm');
    expect(clockList(['00:00', '09:45'], 'en').toLowerCase()).toBe('12:00 am, 09:45 am');
    expect(clockList([], 'en')).toBe('');
  });

  it('has a place of its own among the Team app\'s answers', () => {
    expect(attendanceKeys.checks('inani-marbles')).toEqual(['attendance', 'inani-marbles', 'checks']);
    expect(attendanceKeys.checks('inani-marbles').slice(0, 2)).toEqual([...attendanceKeys.all('inani-marbles')]);
  });
});

describe('a worker\'s presence punches, in short', () => {
  it('how many were made, the missed ones oldest first, and the one open now', () => {
    const list = [punch('10:00', 'made', '10:04'), punch('12:00', 'missed'), punch('14:00', 'missed'), punch('16:00', 'made', '16:01'), punch('18:00', 'open')];
    expect(presenceSummary(list)).toEqual({ made: 2, missed: [list[1], list[2]], open: list[4] });
    expect(presenceSummary([punch('10:00', 'made', '10:04')])).toEqual({ made: 1, missed: [], open: null });
  });

  it('nothing to say: none asked yet, or a factory with none', () => {
    expect(presenceSummary([])).toBeNull();
    expect(presenceSummary(undefined)).toBeNull();
  });

  it('when one that is open closes: the factory\'s minutes after it was due', () => {
    expect(presenceCloses(punch('14:00', 'open'), 15)).toBe(new Date('2026-12-18T14:15:00+05:30').toISOString());
    expect(presenceCloses(punch('23:50', 'open'), 45)).toBe(new Date('2026-12-19T00:35:00+05:30').toISOString());
  });
});

describe('how late one was made', () => {
  const at = (clock: string) => new Date(`2026-12-30T${clock}+05:30`).toISOString();
  it('from when it was due, whether or not its penalty was taken away; null for one in time, or missed', () => {
    const due_at = at('23:00:00');
    expect(madeLateBy({ due_at, at: at('23:43:02'), late: true })).toBe(43);
    expect(madeLateBy({ due_at, at: at('23:43:02'), removed: { minutes: 43, by: null, at: null } })).toBe(43);
    expect(madeLateBy({ due_at, at: at('23:10:00') })).toBeNull();
    expect(madeLateBy({ due_at, at: null, removed: { minutes: 180, by: null, at: null } })).toBeNull();
    expect(madeLateBy({ due_at, at: null })).toBeNull();
  });
});
