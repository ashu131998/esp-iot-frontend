/**
 * The box that adds an entry or exit by hand, or changes one (lib/attendance entryBox and what it is made of).
 *
 * The owner, 2026-12-31: "i added entry from "add an exit", two entry are created for the same day, no, the previous one
 * should be edited, also in add box i should see current entry time". So: where a day has one already the box starts with
 * its time and changes it; a second one is made only when that is picked; and nothing is sent before it is known what the
 * day has.
 */
import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api';
import {
  ONE_MORE, boxDate, changeable, dayAndClock, entryBox, entryChanged, eventKey, eventRef, factoryMoment, monthsToAsk, movesIt, penaltyParts, staysOn,
  dayKeyAt, type DayRow, type EntryBox, type PresencePunch, type PunchEvent, type Stay, type StayRef,
} from '@/lib/attendance';

const DAY = '2026-12-25';
const NEXT = '2026-12-26';
const at = (clock: string, day = DAY, seconds = '00') => new Date(`${day}T${clock}:${seconds}+05:30`).toISOString();

let made = 100;
/** A punch as the terminal made it: to the second. */
const punch = (dir: 'in' | 'out', clock: string, day = DAY): PunchEvent => ({
  at: at(clock, day, '23'), dir, by_hand: false, changed: false, uncertain: false, punch_id: (made += 1), correction_id: null, reason: null, by: null,
});
const byHand = (dir: 'in' | 'out', clock: string, day = DAY): PunchEvent => ({
  at: at(clock, day), dir, by_hand: true, changed: false, uncertain: false, punch_id: null, correction_id: (made += 1), reason: 'forgot', by: 'meena',
});
const stay = (entry: PunchEvent | null, exit: PunchEvent | null, state?: Stay['state']): Stay => ({
  state: state ?? (entry ? (exit ? 'complete' : 'exit_missing') : 'entry_missing'),
  day: dayKeyAt(((entry ?? exit) as PunchEvent).at), minutes: null, in: entry, out: exit,
});
const days = (...stays: Stay[]): Pick<DayRow, 'stays'>[] => [...new Set(stays.map((s) => s.day))].map((day) => ({ stays: stays.filter((s) => s.day === day) }));
const untouched = (dir: 'in' | 'out', over: Partial<EntryBox> = {}): EntryBox => ({ dir, date: null, clock: null, picked: null, reason: '', ...over });
const open = (known: Pick<DayRow, 'stays'>[] | null, box: EntryBox, forStay: StayRef | null = null, day = DAY) => entryBox({ workerId: 'ashu', day, stay: forStay, days: known, box });

describe('his own 25 December: in at 09:57, no exit, opened with "Add the exit"', () => {
  const entry = punch('in', '09:57');
  const his = stay(entry, null);
  const known = days(his);

  it('it starts as an exit that is missing: no time of its own, and what is sent is a new one', () => {
    expect(open(known, untouched('out'), his)).toEqual({ date: DAY, clock: '', events: [], changes: null, unmoved: false, body: null });
    expect(open(known, untouched('out', { clock: '18:00', reason: ' forgot ' }), his).body)
      .toEqual({ kind: 'add', worker_id: 'ashu', dir: 'out', at: at('18:00'), reason: 'forgot' });
  });

  it('"Entry" picked there: the entry on record is what it changes, and its time is in the box', () => {
    const box = open(known, untouched('in'), his);
    expect([box.date, box.clock, box.changes, box.unmoved]).toEqual([DAY, '09:57', entry, true]);
  });

  it('08:00 typed: that entry is changed, no second one is made', () => {
    const { body, unmoved } = open(known, untouched('in', { clock: '08:00', reason: 'came at eight' }), his);
    expect(unmoved).toBe(false);
    expect(body).toEqual({ kind: 'add', worker_id: 'ashu', dir: 'in', at: at('08:00'), reason: 'came at eight', punch_id: entry.punch_id });
  });

  it('the time not changed, or no reason: there is nothing to save yet', () => {
    expect(open(known, untouched('in', { reason: 'x' }), his).body).toBeNull();
    expect(open(known, untouched('in', { clock: '09:57', reason: 'x' }), his).body).toBeNull();   // typed again, the same
    expect(open(known, untouched('in', { clock: '08:00', reason: '  ' }), his).body).toBeNull();
    expect(open(known, untouched('in', { clock: '', reason: 'x' }), his).body).toBeNull();        // the time taken out
  });

  it('a second one is made only where that is picked, and then the box has no time of the other', () => {
    expect(open(known, untouched('in', { picked: ONE_MORE }), his)).toMatchObject({ changes: null, clock: '', date: DAY });
    expect(open(known, untouched('in', { picked: ONE_MORE, clock: '08:00', reason: 'x' }), his).body)
      .toEqual({ kind: 'add', worker_id: 'ashu', dir: 'in', at: at('08:00'), reason: 'x' });
  });

  it('once it was changed it is an entry by hand: changed again, that one is, not the punch before it', () => {
    const changed = { ...byHand('in', '08:00'), was: entry.at };
    const again = stay(changed, null);
    expect(open(days(again), untouched('in', { clock: '08:10', reason: 'x' }), again).body).toMatchObject({ ref_id: changed.correction_id, at: at('08:10') });
    expect(open(days(again), untouched('in', { clock: '08:10', reason: 'x' }), again).body).not.toHaveProperty('punch_id');
  });

  it('somebody changed it while the list was open: what the day has now is what the box changes', () => {
    const now = byHand('in', '08:00');
    const box = open(days(stay(now, null)), untouched('in'), his);
    expect([box.changes, box.clock]).toEqual([now, '08:00']);
  });
});

describe('opened for no stay in particular ("Add an entry or exit")', () => {
  it('a day with nothing: a new one, and nothing to choose', () => {
    const box = open([], untouched('in', { clock: '09:00', reason: 'x' }));
    expect(box).toMatchObject({ events: [], changes: null });
    expect(box.body).toEqual({ kind: 'add', worker_id: 'ashu', dir: 'in', at: at('09:00'), reason: 'x' });
  });

  it('a day with one entry and one exit: whichever is picked is the one it changes', () => {
    const whole = stay(punch('in', '09:05'), punch('out', '18:10'));
    expect(open(days(whole), untouched('in'))).toMatchObject({ changes: whole.in, clock: '09:05' });
    expect(open(days(whole), untouched('out'))).toMatchObject({ changes: whole.out, clock: '18:10' });
  });

  it('a day with two entries: it says nothing by itself, whoever fills it in picks one, or one more', () => {
    const [morning, noon] = [stay(punch('in', '09:00'), punch('out', '13:00')), stay(punch('in', '14:00'), punch('out', '18:00'))];
    const known = days(noon, morning);
    const typed = { clock: '08:30', reason: 'x' };
    expect(open(known, untouched('in', typed))).toMatchObject({ events: [morning.in, noon.in], changes: undefined, body: null });
    expect(open(known, untouched('in', { ...typed, picked: eventKey(noon.in as PunchEvent) })).body).toMatchObject({ punch_id: noon.in?.punch_id, at: at('08:30') });
    expect(open(known, untouched('in', { ...typed, picked: ONE_MORE })).body).not.toHaveProperty('punch_id');
  });

  it('an exit of the day missing: an exit is a new one, though the day has another', () => {
    const [morning, noon] = [stay(punch('in', '09:00'), punch('out', '13:00')), stay(punch('in', '14:00'), null)];
    expect(open(days(morning, noon), untouched('out'))).toMatchObject({ events: [morning.out], changes: null, clock: '' });
    // and while they are still inside: the exit they will make is not the morning's
    expect(open(days(morning, { ...noon, state: 'open' }), untouched('out'))).toMatchObject({ changes: null });
  });

  it('another day chosen: it is about what that day has, whatever was picked on the first', () => {
    const [today, before] = [stay(punch('in', '09:05'), null), stay(punch('in', '08:40', '2026-12-24'), punch('out', '17:00', '2026-12-24'))];
    const box = untouched('in', { date: '2026-12-24', picked: eventKey(today.in as PunchEvent) });
    expect(open(days(before, today), box)).toMatchObject({ date: '2026-12-24', changes: before.in, clock: '08:40' });
    expect(open(days(before, today), untouched('in', { date: '2026-12-20' }))).toMatchObject({ events: [], changes: null, clock: '' });
  });

  it('nobody picked yet: nothing can be sent', () => {
    expect(entryBox({ workerId: '', day: DAY, days: [], box: untouched('in', { clock: '09:00', reason: 'x' }) }).body).toBeNull();
  });
});

describe('nothing is saved before it is known what the day has: a second one could be made again', () => {
  it('all filled in, and still nothing to send; what was typed stays when it is known', () => {
    const his = stay(punch('in', '09:57'), null);
    const typed = untouched('in', { clock: '08:00', reason: 'x' });
    expect(open(null, typed, his)).toEqual({ date: DAY, clock: '08:00', events: [], changes: undefined, unmoved: false, body: null });
    expect(open(days(his), typed, his)).toMatchObject({ clock: '08:00', changes: his.in, body: { punch_id: his.in?.punch_id } });
  });
});

describe('a night shift: in on one day, out on the next', () => {
  const night = stay(punch('in', '20:00'), punch('out', '08:02', NEXT));

  it('opened for its exit the box is on the exit\'s own date; "Entry" picked, on the entry\'s', () => {
    expect(open(days(night), untouched('out'), night)).toMatchObject({ date: NEXT, clock: '08:02', changes: night.out });
    expect(open(days(night), untouched('in'), night)).toMatchObject({ date: DAY, clock: '20:00', changes: night.in });
    expect(boxDate(untouched('out', { picked: ONE_MORE }), DAY, night)).toBe(DAY);
    expect(boxDate(untouched('out', { date: '2026-12-27' }), DAY, night)).toBe('2026-12-27');
  });

  it('the morning after shows that exit, made that day, and it can be changed there', () => {
    expect(staysOn(days(night), NEXT)).toEqual([night]);
    expect(changeable(days(night), NEXT, 'out')).toEqual({ events: [night.out], start: night.out });
    expect(changeable(days(night), NEXT, 'in')).toEqual({ events: [], start: null });   // the entry is the day before's
  });

  it('an exit moved over midnight keeps being the same one', () => {
    const box = open(days(night), untouched('out', { date: DAY, clock: '23:50', reason: 'x' }), night);
    expect(box.body).toMatchObject({ dir: 'out', at: at('23:50'), punch_id: night.out?.punch_id });
  });
});

describe('what is asked for', () => {
  it('the month of the day; on the first of a month the one before too; and that of the stay it was opened for', () => {
    expect(monthsToAsk(DAY)).toEqual(['2026-12']);
    expect(monthsToAsk('2027-01-01')).toEqual(['2027-01', '2026-12']);
    expect(monthsToAsk('2026-12-01')).toEqual(['2026-12', '2026-11']);
    expect(monthsToAsk('2026-12-05', { day: '2026-11-30', in: null, out: null })).toEqual(['2026-12', '2026-11']);
    expect(monthsToAsk('2026-12-01', { day: '2026-11-30', in: null, out: null })).toEqual(['2026-12', '2026-11']);
  });

  it('a date that is not whole yet: nothing', () => {
    for (const day of ['', '2026-12', '2026-13-45', 'yesterday']) expect(monthsToAsk(day), day).toEqual([]);
  });
});

describe('the pieces', () => {
  it('which entry it is, and what a correction names it by', () => {
    const [terminal, hand] = [punch('in', '09:00'), byHand('in', '09:00')];
    expect(eventKey(terminal)).not.toBe(eventKey(hand));
    expect(eventRef(terminal)).toEqual({ punch_id: terminal.punch_id });
    expect(eventRef(hand)).toEqual({ ref_id: hand.correction_id });
  });

  it('a moment as the fields have it, and back: the factory\'s clock, to the minute', () => {
    expect(dayAndClock(at('09:57', DAY, '59'))).toEqual({ day: DAY, clock: '09:57' });
    expect(dayAndClock(at('00:05', NEXT))).toEqual({ day: NEXT, clock: '00:05' });   // still yesterday in London
    for (const clock of ['00:00', '08:00', '12:00', '23:59']) {
      const { day, clock: back } = dayAndClock(at(clock));
      expect([back, factoryMoment(day, back)]).toEqual([clock, at(clock)]);
    }
  });

  it('it moves only by a minute or more: the seconds of a punch are no change', () => {
    const one = punch('in', '09:57');   // 09:57:23
    expect(movesIt(one, at('09:57'))).toBe(false);
    expect(movesIt(one, at('09:58'))).toBe(true);
    expect(movesIt(one, at('09:57', NEXT))).toBe(true);
    expect(movesIt(one, null)).toBe(false);
  });

  it('refused because somebody was first: told apart from every other refusal', () => {
    expect(entryChanged(new ApiError('changed', 409, { code: 'entry_changed' }))).toBe(true);
    for (const other of [new ApiError('no', 409, { code: 'leave_overlaps' }), new ApiError('no', 422), new Error('off'), null, undefined]) expect(entryChanged(other)).toBe(false);
  });
});

describe('what a day\'s penalty is made of (the owner, 2026-12-31: "include late arrival time also in penalty, right?")', () => {
  const missed = (penalty_min: number): PresencePunch => ({ due_at: at('11:00'), state: 'missed', at: null, uncertain: false, penalty_min });

  it('coming late and presence punches apart, when somebody came late', () => {
    expect(penaltyParts({ penalty_min: 477, late_min: 117, checks: [missed(180), missed(180)] })).toEqual({ late: 117, presence: 360 });
    expect(penaltyParts({ penalty_min: 43, late_min: 43, checks: [] })).toEqual({ late: 43, presence: 0 });
    expect(penaltyParts({ penalty_min: 43, late_min: 43 })).toEqual({ late: 43, presence: 0 });   // a factory with no presence punches
  });

  it('nobody late, or nothing to pay: the total, and each presence punch, say it all', () => {
    expect(penaltyParts({ penalty_min: 180, late_min: null, checks: [missed(180)] })).toBeNull();
    expect(penaltyParts({ penalty_min: 0, late_min: null, checks: [] })).toBeNull();
    expect(penaltyParts({})).toBeNull();
  });

  it('a total that is not the two together is never explained by them', () => {
    expect(penaltyParts({ penalty_min: 360, late_min: 117, checks: [missed(180), missed(180)] })).toBeNull();
  });
});
