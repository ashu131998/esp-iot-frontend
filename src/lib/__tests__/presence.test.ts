/**
 * Presence punches, the app's side (lib/attendance.ts): what the "punch alert" select offers and sends (the owner,
 * 2026-12-24: "punch alert in: every 1 hour, every 2 hour, ... every (shift duration/2) hour", by default half the
 * shift), and what a row says of a worker's presence punches.
 */
import { describe, expect, it } from 'vitest';

import {
  HALF_SHIFT, attendanceKeys, checkEveryHours, checkEveryPicked, checkEveryValue, presenceCloses, presenceSummary,
  type CheckChoices, type PresencePunch,
} from '@/lib/attendance';

const TWELVE: CheckChoices = { hours: [1, 2, 3, 4, 5, 6], half_minutes: 360 };
const NINE: CheckChoices = { hours: [1, 2, 3, 4], half_minutes: 270 };
const NO_SHIFT: CheckChoices = { hours: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], half_minutes: null };
const punch = (clock: string, state: PresencePunch['state'], at: string | null = null): PresencePunch => ({
  due_at: `2026-12-18T${clock}:00+05:30`, state, at: at && `2026-12-18T${at}:00+05:30`, uncertain: false,
});

describe('the "punch alert" select', () => {
  it('offers each whole hour the shift allows, and half the shift once: not twice where the half is a whole hour', () => {
    expect(checkEveryHours(TWELVE)).toEqual([1, 2, 3, 4, 5]);            // every 6 hours is "half the shift" itself
    expect(checkEveryHours(NINE)).toEqual([1, 2, 3, 4]);                 // half of nine hours is four and a half: no hour is it
    expect(checkEveryHours(NO_SHIFT)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(checkEveryHours({ hours: [1], half_minutes: 60 })).toEqual([]);
    expect(checkEveryHours(undefined)).toEqual([]);                      // a server from before presence punches
  });

  it('shows half the shift for everybody who has no hours of their own', () => {
    expect(HALF_SHIFT).toBe('');
    expect(checkEveryValue({ check_every_h: null, check_choices: TWELVE })).toBe(HALF_SHIFT);
    expect(checkEveryValue({ check_choices: TWELVE })).toBe(HALF_SHIFT);
    expect(checkEveryValue({})).toBe(HALF_SHIFT);
  });

  it('shows a worker\'s own hours; hours that are the half, or that their shift no longer allows, are the half', () => {
    expect(checkEveryValue({ check_every_h: 2, check_choices: TWELVE })).toBe('2');
    expect(checkEveryValue({ check_every_h: 6, check_choices: TWELVE })).toBe(HALF_SHIFT);   // six hours is half of twelve
    expect(checkEveryValue({ check_every_h: 6, check_choices: NINE })).toBe(HALF_SHIFT);     // moved to a shorter shift since
    expect(checkEveryValue({ check_every_h: 10, check_choices: NO_SHIFT })).toBe('10');
    expect(checkEveryValue({ check_every_h: 2 })).toBe(HALF_SHIFT);
  });

  it('sends the hours picked, or nothing for half the shift', () => {
    expect(checkEveryPicked('1')).toBe(1);
    expect(checkEveryPicked('12')).toBe(12);
    expect(checkEveryPicked(HALF_SHIFT)).toBeNull();
    for (const odd of ['0', '-2', '1.5', 'two', ' ']) expect(checkEveryPicked(odd)).toBeNull();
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
