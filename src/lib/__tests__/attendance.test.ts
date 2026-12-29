/**
 * The Team app's own rules (lib/attendance.ts) and addresses (lib/attendance-app.ts): how hours are written (a
 * dash for what is not known, never zero), which month is chosen, the sentence to read first, a worker's fingers,
 * every state a registration can be in, the refusals the app has words for, and the month's file, which is the
 * screen's sheet row for row.
 */
import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api';
import {
  LABEL_MAX, NEW_WORD, NO_ANSWER_MS, NO_FILTER, PROFILE_OPTIONS, REQUEST_POLL_MS, STATUS_ORDER, STATUS_TONE, TODAY_REFRESH_MS,
  attendanceKeys, canCancel, canRegisterFinger, choiceForMonth, clockHours, countStatuses, dayKeyAt, defaultDayIn, departmentsOf, rolesOf,
  detailsBody, detailsFormOf, detailsValid, factoryMoment, filterOn, filterWorkers, fingerCounts, fingerNumber, fingersBeingRemoved, firstStatus, presenceWindow, remindMinutes,
  hasPenalties, hasSimulatedTerminal, hoursText, isActive, isMonthKey, machineMessageNote, machineName, machinePhoneNotes, monthCsvHeaders, monthCsvName, monthCsvRows, monthKeyAt, monthName, monthOfChoice, newWorkerBody,
  notComeTone, onAnotherDay, penaltyText, phoneNote, phoneNotes, refusalOf, registrationPhase, reminderOn, reminderReach, reminderWaits, retryAttendance,
  shiftBySun, shiftHours, shiftMark, shiftMonth, shiftsInUse, shiftsToday, definedHoursList, workedHours, workHoursField, statusCountTone, subscriptionEnded, todayHeadline, totalHoursText,
  validFilter, wordChoices, wordPicked, workerEditBody, type MonthSheet, type PunchReminder, type ShiftToday, type TeamWorker, type Terminal,
  type TerminalRequest, type TodayStatus,
} from '@/lib/attendance';
import {
  TEAM_BASE, TEAM_INNER, staffTeamBase, teamBaseOf, teamHref, teamPageOf, teamPath, teamTabOf, workerHref,
} from '@/lib/attendance-app';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import { makeTranslator } from '@/lib/i18n/translate';

const ist = (day: string, clock: string) => new Date(`${day}T${clock}:00+05:30`);
const terminal = (over: Partial<Terminal> = {}): Terminal => ({
  board_id: 'revb-371f98', online: true, last_seen_at: null, sensor_ok: true, fingers: 2, cap: 200, waiting_bytes: 0, clock: 'ok',
  last_punch_at: null, fw: '2.10.0-base', simulated: false, ...over,
});

describe('hours', () => {
  it('whole minutes as hours and minutes; what is not known is a dash, never zero', () => {
    expect(hoursText(545)).toBe('9 h 5 m');
    expect(hoursText(45)).toBe('45 m');
    expect(hoursText(480)).toBe('8 h');
    expect(hoursText(0)).toBe('0 m');   // a whole stay of no length is a known figure
    expect(hoursText(null)).toBe('—');
    expect(hoursText(undefined)).toBe('—');
  });

  it('in the person\'s language', () => {
    const { t } = makeTranslator(hi, 'hi');
    expect(hoursText(545, t)).toBe('9 घं 5 मि');
    expect(hoursText(null, t)).toBe('—');
  });

  it('a total with nothing whole to add up is a dash too: unknown hours, not none', () => {
    expect(totalHoursText({ minutes: 1050 })).toBe('17 h 30 m');
    expect(totalHoursText({ minutes: 0 })).toBe('—');
  });

  it('for a sheet\'s cell: hours and minutes with a colon', () => {
    expect(clockHours(545)).toBe('9:05');
    expect(clockHours(0)).toBe('0:00');
    expect(clockHours(59)).toBe('0:59');
    expect(clockHours(6000)).toBe('100:00');
    expect(clockHours(-5)).toBe('0:00');
  });
});

describe('days and times are the factory\'s', () => {
  it('the day of a moment in factory time', () => {
    expect(dayKeyAt('2026-12-06T19:00:00Z')).toBe('2026-12-07');   // 00:30 on the 7th in the factory
    expect(dayKeyAt(ist('2026-12-07', '23:59'))).toBe('2026-12-07');
  });

  it('a night shift\'s exit is on another day than its row', () => {
    expect(onAnotherDay(ist('2026-12-06', '06:10').toISOString(), '2026-12-05')).toBe(true);
    expect(onAnotherDay(ist('2026-12-05', '22:00').toISOString(), '2026-12-05')).toBe(false);
    expect(onAnotherDay(null, '2026-12-05')).toBe(false);
  });

  it('a day and a time typed in the factory\'s clock are that moment; anything else is none', () => {
    expect(factoryMoment('2026-12-17', '18:00')).toBe(ist('2026-12-17', '18:00').toISOString());
    expect(factoryMoment('2026-12-17', '')).toBeNull();
    expect(factoryMoment('', '18:00')).toBeNull();
    expect(factoryMoment('17-12-2026', '18:00')).toBeNull();
    expect(factoryMoment('2026-12-17', '6pm')).toBeNull();
    expect(factoryMoment('2026-13-40', '18:00')).toBeNull();
  });
});

describe('months', () => {
  const NOW = ist('2026-12-18', '15:00');

  it('this month and last month follow the calendar, in factory time', () => {
    expect(monthKeyAt(NOW)).toBe('2026-12');
    expect(monthKeyAt(new Date('2026-12-31T19:00:00Z'))).toBe('2027-01');   // already January in the factory
    expect(monthOfChoice({ kind: 'this' }, NOW)).toBe('2026-12');
    expect(monthOfChoice({ kind: 'last' }, NOW)).toBe('2026-11');
    expect(monthOfChoice({ kind: 'last' }, ist('2027-01-03', '09:00'))).toBe('2026-12');
    expect(monthOfChoice({ kind: 'month', month: '2026-08' }, NOW)).toBe('2026-08');
  });

  it('a month moved by months, across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-12', -23)).toBe('2025-01');
    expect(shiftMonth('2026-06', 0)).toBe('2026-06');
  });

  it('a month picked from the list: this and last month are their own buttons; none after this month', () => {
    expect(choiceForMonth('2026-12', NOW)).toEqual({ kind: 'this' });
    expect(choiceForMonth('2026-11', NOW)).toEqual({ kind: 'last' });
    expect(choiceForMonth('2026-08', NOW)).toEqual({ kind: 'month', month: '2026-08' });
    expect(choiceForMonth('2027-01', NOW)).toBeNull();
    for (const bad of ['2026-13', '2026-1', 'december', '', null, undefined, 202612]) expect(choiceForMonth(bad, NOW)).toBeNull();
  });

  it('month keys, and their names', () => {
    expect(isMonthKey('2026-12')).toBe(true);
    for (const bad of ['2026-00', '2026-13', '26-12', '1999-12', null]) expect(isMonthKey(bad)).toBe(false);
    expect(monthName('2026-12')).toBe('December 2026');
    expect(monthName('2026-12', 'hi')).toContain('2026');
    expect(monthName('2026-12', 'hi')).not.toBe('December 2026');
    expect(monthName('nonsense')).toBe('nonsense');
  });

  it('a hand entry is first offered for today in this month, else the month\'s first day', () => {
    expect(defaultDayIn('2026-12', NOW)).toBe('2026-12-18');
    expect(defaultDayIn('2026-11', NOW)).toBe('2026-11-01');
  });
});

describe('the sentence to read first on Today', () => {
  const counts = (over = {}) => ({ total: 50, in: 42, left: 5, not_come: 3, exit_missing: 0, ...over });

  it('"42 of 50 workers are in"', () => {
    expect(todayHeadline({ counts: counts(), terminals: [terminal()] })).toEqual({ kind: 'in', tone: 'good', in: 42, total: 50 });
  });

  it('amber when an exit is missing today; grey when nobody is in', () => {
    expect(todayHeadline({ counts: counts({ exit_missing: 1 }), terminals: [terminal()] }).tone).toBe('warn');
    expect(todayHeadline({ counts: counts({ in: 0 }), terminals: [terminal()] }).tone).toBe('idle');
  });

  it('nobody to count says why: no terminal yet, or no finger registered yet', () => {
    const none = counts({ total: 0, in: 0, left: 0, not_come: 0 });
    expect(todayHeadline({ counts: none, terminals: [] })).toEqual({ kind: 'no_terminal', tone: 'idle' });
    expect(todayHeadline({ counts: none, terminals: [terminal()] })).toEqual({ kind: 'nobody_registered', tone: 'idle' });
  });

  it('each status has its colour: not come is red (the owner, 2026-12-24), as an exit missing is', () => {
    expect(STATUS_TONE).toEqual({ in: 'good', left: 'idle', not_come: 'bad', exit_missing: 'bad' });
  });

  it('a count of who has not come is red as soon as anybody has not, grey when everybody has', () => {
    expect(notComeTone(1)).toBe('bad');
    expect(notComeTone(40)).toBe('bad');
    expect(notComeTone(0)).toBe('idle');
  });
});

describe('not everybody at once: whose rows Today lists first (the owner, 2026-12-24: "only show important data first")', () => {
  const counts = (over: Partial<Record<TodayStatus, number>> = {}) => {
    const each = { in: 0, left: 0, not_come: 0, exit_missing: 0, ...over };
    return { total: each.in + each.left + each.not_come + each.exit_missing, ...each };
  };

  it('the four counts are offered with who has not come first', () => {
    expect(STATUS_ORDER).toEqual(['not_come', 'in', 'left', 'exit_missing']);
    expect([...STATUS_ORDER].sort()).toEqual(Object.keys(STATUS_TONE).sort());   // every status has its button
  });

  it('who has not come is listed first; when everybody has, whose exit is missing; else who is in; else who has left', () => {
    expect(firstStatus(counts({ in: 40, left: 5, not_come: 3, exit_missing: 2 }))).toBe('not_come');
    expect(firstStatus(counts({ in: 40, left: 5, exit_missing: 2 }))).toBe('exit_missing');
    expect(firstStatus(counts({ in: 40, left: 5 }))).toBe('in');
    expect(firstStatus(counts({ left: 5 }))).toBe('left');
    expect(firstStatus(counts())).toBe('not_come');   // nobody at all: the first button
  });

  it('the counts of a list of rows: each status, and all of them', () => {
    const rows = [{ status: 'in' }, { status: 'in' }, { status: 'not_come' }, { status: 'left' }] as const;
    expect(countStatuses(rows)).toEqual({ total: 4, in: 2, left: 1, not_come: 1, exit_missing: 0 });
    expect(countStatuses([])).toEqual({ total: 0, in: 0, left: 0, not_come: 0, exit_missing: 0 });
  });

  it('a count is coloured only while there is somebody to colour it for', () => {
    expect(statusCountTone('not_come', 3)).toBe('bad');
    expect(statusCountTone('not_come', 0)).toBe('idle');
    expect(statusCountTone('in', 3)).toBe('good');
    expect(statusCountTone('in', 0)).toBe('idle');
    expect(statusCountTone('exit_missing', 1)).toBe('bad');
    expect(statusCountTone('left', 9)).toBe('idle');
  });
});

describe('filters: the workers of one shift, of one department (the owner, 2026-12-24)', () => {
  const people = [
    { name: 'Ravi', department: 'Cutting', shift_id: 'A', role: 'Machine Operator' },
    { name: 'Sita', department: 'Gangsaw', shift_id: 'A', role: 'Helper' },
    { name: 'Amit', department: 'cutting ', shift_id: 'B', role: 'Helper' },
    { name: 'Nina', department: null, shift_id: null, role: 'Manager' },
    { name: 'Gita', role: 'Accountant' },
  ];
  const names = (list: ReadonlyArray<{ name: string }>) => list.map((w) => w.name);
  const shifts = [{ shift_id: 'A' }, { shift_id: 'B' }, { shift_id: 'C' }];

  it('no filter keeps everybody', () => {
    expect(filterOn(NO_FILTER)).toBe(false);
    expect(names(filterWorkers(people, NO_FILTER))).toEqual(['Ravi', 'Sita', 'Amit', 'Nina', 'Gita']);
    expect(filterWorkers(people, NO_FILTER)).not.toBe(people);   // a list of its own
  });

  it('one shift; one department (whatever the letters\' case); both together', () => {
    expect(filterOn({ shift: 'A', department: '', role: '' })).toBe(true);
    expect(filterOn({ shift: '', department: 'Cutting', role: '' })).toBe(true);
    expect(names(filterWorkers(people, { shift: 'A', department: '', role: '' }))).toEqual(['Ravi', 'Sita']);
    expect(names(filterWorkers(people, { shift: '', department: 'Cutting', role: '' }))).toEqual(['Ravi', 'Amit']);
    expect(names(filterWorkers(people, { shift: 'B', department: 'Cutting', role: '' }))).toEqual(['Amit']);
    expect(names(filterWorkers(people, { shift: 'B', department: 'Gangsaw', role: '' }))).toEqual([]);
  });

  it('one role (the owner, 2026-12-24: "along with department, show role filter"); with a shift and a department', () => {
    expect(filterOn({ shift: '', department: '', role: 'Helper' })).toBe(true);
    expect(names(filterWorkers(people, { shift: '', department: '', role: 'Helper' }))).toEqual(['Sita', 'Amit']);
    expect(names(filterWorkers(people, { shift: '', department: '', role: 'helper' }))).toEqual(['Sita', 'Amit']);   // whatever the case
    expect(names(filterWorkers(people, { shift: 'B', department: 'Cutting', role: 'Helper' }))).toEqual(['Amit']);
    expect(names(filterWorkers(people, { shift: 'A', department: '', role: 'Manager' }))).toEqual([]);
  });

  it('"All" and "Active" are the list\'s own: neither leaves anybody out of those it is given', () => {
    expect(filterOn({ ...NO_FILTER, everyone: true })).toBe(false);
    expect(names(filterWorkers(people, { ...NO_FILTER, everyone: true }))).toEqual(['Ravi', 'Sita', 'Amit', 'Nina', 'Gita']);
  });

  it('the departments to choose from: those of the list, each once, in the order of the alphabet', () => {
    expect(departmentsOf(people)).toEqual(['Cutting', 'Gangsaw']);
    expect(departmentsOf([{ department: 'gangsaw' }, { department: 'Admin' }, { department: 'Cutting' }, { department: '  ' }, {}])).toEqual(['Admin', 'Cutting', 'gangsaw']);
    expect(departmentsOf([])).toEqual([]);
  });

  it('the roles to choose from: those of the list, each once, in the order of the alphabet', () => {
    expect(rolesOf(people)).toEqual(['Accountant', 'Helper', 'Machine Operator', 'Manager']);
    expect(rolesOf([{ role: 'helper' }, { role: 'Helper ' }, { role: '  ' }, { role: null }])).toEqual(['helper']);
    expect(rolesOf([])).toEqual([]);
  });

  it('the shifts to choose from: the factory\'s that somebody of the list is on', () => {
    expect(shiftsInUse(shifts, people)).toEqual([{ shift_id: 'A' }, { shift_id: 'B' }]);
    expect(shiftsInUse(shifts, [{ shift_id: null }, {}])).toEqual([]);
    expect(shiftsInUse(undefined, people)).toEqual([]);
  });

  it('a filter nobody of the list fits any more is dropped, so a list is never empty with no way back', () => {
    const offered = shiftsInUse(shifts, people);
    const departments = departmentsOf(people);
    const roles = rolesOf(people);
    expect(validFilter({ shift: 'A', department: 'Gangsaw', role: 'Helper' }, offered, departments, roles)).toEqual({ shift: 'A', department: 'Gangsaw', role: 'Helper' });
    expect(validFilter({ shift: 'C', department: 'Dispatch', role: 'Pilot' }, offered, departments, roles)).toEqual(NO_FILTER);
    expect(validFilter({ shift: 'A', department: 'gangsaw', role: 'helper' }, offered, departments, roles)).toEqual({ shift: 'A', department: 'Gangsaw', role: 'Helper' });   // as the list spells it
    expect(validFilter({ shift: 'B', department: '', role: '' }, [], [])).toEqual(NO_FILTER);
    expect(validFilter({ shift: '', department: '', role: 'Helper' }, offered, departments)).toEqual(NO_FILTER);   // no roles handed in: none kept
  });

  it('"All" is kept with no shift; a shift is somebody\'s who works here, so it goes back to "Active"', () => {
    const offered = shiftsInUse(shifts, people);
    expect(validFilter({ ...NO_FILTER, everyone: true }, offered, [], [])).toEqual({ ...NO_FILTER, everyone: true });
    expect(validFilter({ ...NO_FILTER, shift: 'A', everyone: true }, offered, [], [])).toEqual({ ...NO_FILTER, shift: 'A' });
    expect(validFilter({ ...NO_FILTER, everyone: false }, offered, [], [])).toEqual(NO_FILTER);
  });
});

describe('each shift of today: how many of its workers were expected, how many signed in', () => {
  const shift = (over: Partial<ShiftToday> = {}): ShiftToday => ({
    shift_id: 'A', name: 'Day Shift', start_at: ist('2026-12-18', '08:00').toISOString(), end_at: ist('2026-12-18', '20:00').toISOString(),
    state: 'now', expected: 20, signed_in: 17, ...over,
  });

  it('once anyone is on a shift, every shift is shown, with how many workers are on none', () => {
    const night = shift({ shift_id: 'B', name: 'Night Shift', state: 'ended', expected: 0, signed_in: 0 });
    expect(shiftsToday({ shifts: [shift(), night], no_shift: 3 })).toEqual({ kind: 'shifts', shifts: [shift(), night], noShift: 3 });
    expect(shiftsToday({ shifts: [shift()] })).toEqual({ kind: 'shifts', shifts: [shift()], noShift: 0 });
  });

  it('workers can punch and nobody is on a shift: that is said once, not as rows of nobody', () => {
    const empty = [shift({ expected: 0, signed_in: 0 }), shift({ shift_id: 'B', expected: 0, signed_in: 0 })];
    expect(shiftsToday({ shifts: empty, no_shift: 12 })).toEqual({ kind: 'nobody_on_a_shift', noShift: 12 });
  });

  it('nothing to show: a server that sends no shifts, or a factory where nobody can punch yet', () => {
    expect(shiftsToday({})).toEqual({ kind: 'none' });
    expect(shiftsToday({ shifts: [], no_shift: 4 })).toEqual({ kind: 'none' });
    expect(shiftsToday({ shifts: [shift({ expected: 0, signed_in: 0 })], no_shift: 0 })).toEqual({ kind: 'none' });
    expect(shiftsToday({ shifts: [shift({ expected: 0, signed_in: 0 })] })).toEqual({ kind: 'none' });
    expect(shiftsToday({ shifts: [shift({ expected: 0, signed_in: 0 })], no_shift: -1 })).toEqual({ kind: 'none' });
  });

  it('a shift of the list has a sun or a moon as the server says (by its hours, whatever it is called); one that does not say has a sun', () => {
    expect(shiftBySun(shift({ by_day: true }))).toBe(true);
    expect(shiftBySun(shift({ by_day: false }))).toBe(false);
    expect(shiftBySun(shift({ name: 'Night Shift', by_day: true }))).toBe(true);
    expect(shiftBySun(shift())).toBe(true);
  });
});

describe('a worker\'s shift is shown by its sun or moon, not by its name (the owner, 2026-12-24: "only tell sun moon")', () => {
  const two = [{ shift_id: 'A', name: 'Day Shift', by_day: true }, { shift_id: 'B', name: 'Night Shift', by_day: false }];
  const three = [
    { shift_id: 'M', name: 'Morning', by_day: true }, { shift_id: 'E', name: 'Afternoon', by_day: true }, { shift_id: 'N', name: 'Night', by_day: false },
  ];

  it('a day shift and a night shift: the sun or the moon says it all, no name', () => {
    expect(shiftMark(two, 'A')).toEqual({ name: 'Day Shift', byDay: true, named: false });
    expect(shiftMark(two, 'B')).toEqual({ name: 'Night Shift', byDay: false, named: false });
  });

  it('one shift around the clock: its sun alone', () => {
    expect(shiftMark([{ shift_id: 'G', name: 'General', by_day: true }], 'G')).toEqual({ name: 'General', byDay: true, named: false });
  });

  it('two shifts by day: a sun would not say which, so each has its name too; the one night shift does not', () => {
    expect(shiftMark(three, 'M')).toEqual({ name: 'Morning', byDay: true, named: true });
    expect(shiftMark(three, 'E')).toEqual({ name: 'Afternoon', byDay: true, named: true });
    expect(shiftMark(three, 'N')).toEqual({ name: 'Night', byDay: false, named: false });
  });

  it('a server that does not say which shifts are by day: the name, as before', () => {
    const old = [{ shift_id: 'A', name: 'Day Shift' }, { shift_id: 'B', name: 'Night Shift' }];
    expect(shiftMark(old, 'A')).toEqual({ name: 'Day Shift', byDay: null, named: true });
    expect(shiftMark(old, 'B')).toEqual({ name: 'Night Shift', byDay: null, named: true });
  });

  it('no shift, a shift the factory does not have, or no shifts known: nothing to show', () => {
    expect(shiftMark(two, null)).toBeNull();
    expect(shiftMark(two, '')).toBeNull();
    expect(shiftMark(two, undefined)).toBeNull();
    expect(shiftMark(two, 'Z')).toBeNull();
    expect(shiftMark(undefined, 'A')).toBeNull();
    expect(shiftMark([], 'A')).toBeNull();
  });
});

describe('a worker\'s profile, department and shift', () => {
  it('the usual profiles are those of any factory: its floor and its office, no trade of one industry', () => {
    expect(PROFILE_OPTIONS).toContain('Machine Operator');
    expect(PROFILE_OPTIONS).toContain('Manager');
    expect(PROFILE_OPTIONS).toContain('Accountant');
    for (const profile of PROFILE_OPTIONS) {
      expect(profile).not.toMatch(/weav|loom/i);
      expect(profile.length).toBeLessThanOrEqual(LABEL_MAX);
      // each has its Hindi and its Gujarati
      expect(hi[profile], profile).toBeTruthy();
      expect(gu[profile], profile).toBeTruthy();
    }
    expect(new Set(PROFILE_OPTIONS).size).toBe(PROFILE_OPTIONS.length);
  });

  it('the profiles to choose from: the usual ones, then the factory\'s own, each once', () => {
    expect(wordChoices(PROFILE_OPTIONS, ['Accountant', 'Block Cutter', 'machine operator', 'Weaver'])).toEqual([...PROFILE_OPTIONS, 'Block Cutter', 'Weaver']);
    expect(wordChoices(PROFILE_OPTIONS, undefined)).toEqual([...PROFILE_OPTIONS]);
  });

  it('the departments to choose from are the factory\'s own: none before it has any', () => {
    expect(wordChoices([], ['Cutting', 'Gangsaw'])).toEqual(['Cutting', 'Gangsaw']);
    expect(wordChoices([], [])).toEqual([]);
    expect(wordChoices([], undefined, null)).toEqual([]);
  });

  it('what the worker has now is always in the list, so the form shows what is saved', () => {
    expect(wordChoices([], ['Cutting'], 'Polishing')).toEqual(['Cutting', 'Polishing']);
    expect(wordChoices([], ['Cutting'], ' cutting ')).toEqual(['Cutting']);
    expect(wordChoices(PROFILE_OPTIONS, [], 'operator')).toEqual([...PROFILE_OPTIONS, 'operator']);
    expect(wordChoices([], ['  ', 'Cutting', ''], '')).toEqual(['Cutting']);
  });

  it('a form starts with what the worker has; a new worker with the first usual profile and nothing else', () => {
    expect(detailsFormOf({ role: ' Manager ', department: 'Cutting', shift_id: 'B' })).toEqual({ role: 'Manager', department: 'Cutting', shift_id: 'B' });
    expect(detailsFormOf({ role: 'Manager' })).toEqual({ role: 'Manager', department: '', shift_id: '' });
    expect(detailsFormOf({ role: null, department: null, shift_id: null })).toEqual({ role: 'Machine Operator', department: '', shift_id: '' });
    expect(detailsFormOf()).toEqual({ role: 'Machine Operator', department: '', shift_id: '' });
    expect(detailsFormOf(null)).toEqual({ role: 'Machine Operator', department: '', shift_id: '' });
  });

  it('a shift the factory does not have is no shift in the form: it could not be saved again', () => {
    const shifts = [{ shift_id: 'A' }, { shift_id: 'B' }];
    expect(detailsFormOf({ role: 'Manager', shift_id: 'Z' }, shifts).shift_id).toBe('');
    expect(detailsFormOf({ role: 'Manager', shift_id: 'B' }, shifts).shift_id).toBe('B');
    expect(detailsFormOf({ role: 'Manager', shift_id: null }, shifts).shift_id).toBe('');
    expect(detailsFormOf({ role: 'Manager', shift_id: 'B' }, []).shift_id).toBe('');
    expect(detailsFormOf({ role: 'Manager', shift_id: 'B' }).shift_id).toBe('B');   // the shifts are not known here
  });

  it('what is sent: no department or no shift is null (taken away), never an empty word', () => {
    expect(detailsBody({ role: ' Manager ', department: ' Cutting ', shift_id: 'B' })).toEqual({ role: 'Manager', department: 'Cutting', shift_id: 'B' });
    expect(detailsBody({ role: 'Manager', department: '   ', shift_id: '' })).toEqual({ role: 'Manager', department: null, shift_id: null });
  });

  it('picking a word from a list is that word; picking its last line starts a new one, with nothing typed yet', () => {
    expect(wordPicked('Cutting')).toEqual({ typing: false, value: 'Cutting' });
    expect(wordPicked('')).toEqual({ typing: false, value: '' });              // "No department"
    expect(wordPicked(NEW_WORD)).toEqual({ typing: true, value: '' });
    // no word a factory can save is the last line itself: a word is saved without the space around it
    expect(NEW_WORD).not.toBe(NEW_WORD.trim());
  });

  it('a new worker is sent with their name and profile, and what else was given', () => {
    const form = { name: '  Mohan Lal ', employee_code: ' IM-7 ', phone: ' +91 90000 00010 ' };
    expect(newWorkerBody(form, { role: 'Manager', department: 'Cutting', shift_id: 'B' }, false)).toEqual({
      name: 'Mohan Lal', employee_code: 'IM-7', role: 'Manager', department: 'Cutting', shift_id: 'B', phone: '+91 90000 00010',
    });
    expect(newWorkerBody({ name: 'Mohan Lal', employee_code: ' ', phone: '' }, { role: 'Helper', department: ' ', shift_id: '' }, false))
      .toEqual({ name: 'Mohan Lal', role: 'Helper' });
  });

  it('a new worker added at another plant is sent without a department or a shift: those are a plant\'s own', () => {
    const form = { name: 'Mohan Lal', employee_code: '', phone: '' };
    expect(newWorkerBody(form, { role: 'Manager', department: 'Cutting', shift_id: 'B' }, true)).toEqual({ name: 'Mohan Lal', role: 'Manager' });
  });

  it('it can be saved with a profile and words that are not too long', () => {
    expect(detailsValid({ role: 'Manager', department: '', shift_id: '' })).toBe(true);
    expect(detailsValid({ role: '  ', department: 'Cutting', shift_id: 'A' })).toBe(false);          // a new profile not typed yet
    expect(detailsValid({ role: 'x'.repeat(LABEL_MAX), department: 'y'.repeat(LABEL_MAX), shift_id: '' })).toBe(true);
    expect(detailsValid({ role: 'x'.repeat(LABEL_MAX + 1), department: '', shift_id: '' })).toBe(false);
    expect(detailsValid({ role: 'Manager', department: 'y'.repeat(LABEL_MAX + 1), shift_id: '' })).toBe(false);
  });
});

describe('a worker\'s machine, of the list every client has (the owner, 2026-12-28: "give a dropdown for machine", "machine list is constant", "global list for all the clients")', () => {
  const KINDS = [{ id: 'cutter', name: 'Cutter' }, { id: 'gangsaw', name: 'Gangsaw' }];

  it('the form starts with theirs while it is on the list; a new worker with none; with no list, no machine is asked about', () => {
    expect(detailsFormOf({ role: 'Manager', machine_kind: 'gangsaw' }, undefined, KINDS)).toEqual({ role: 'Manager', department: '', shift_id: '', machine_kind: 'gangsaw' });
    expect(detailsFormOf({ role: 'Manager', machine_kind: 'loom' }, undefined, KINDS).machine_kind).toBe('');
    expect(detailsFormOf(null, undefined, KINDS).machine_kind).toBe('');
    expect(detailsFormOf({ role: 'Manager' }, undefined, KINDS).machine_kind).toBe('');
    for (const none of [undefined, []]) expect(detailsFormOf({ role: 'Manager', machine_kind: 'cutter' }, undefined, none)).not.toHaveProperty('machine_kind');
  });

  it('it is sent beside the department and the shift; none is null (taken away); not asked about, nothing is sent', () => {
    const form = { role: 'Manager', department: 'Cutting', shift_id: 'B', machine_kind: 'cutter' };
    expect(detailsBody(form)).toEqual({ role: 'Manager', department: 'Cutting', shift_id: 'B', machine_kind: 'cutter' });
    expect(workerEditBody({ ...form, machine_kind: '' }, '')).toEqual({ role: 'Manager', department: 'Cutting', shift_id: 'B', machine_kind: null, phone: null });
    expect(detailsBody({ role: 'Manager', department: '', shift_id: '' })).not.toHaveProperty('machine_kind');
  });

  it('a new worker is sent with the machine chosen, at another plant too: the list is every plant\'s; none chosen: without', () => {
    const who = { name: 'Mohan Lal', employee_code: '', phone: '' };
    const details = { role: 'Helper', department: 'Cutting', shift_id: 'A', machine_kind: 'cutter' };
    expect(newWorkerBody(who, details, false)).toEqual({ name: 'Mohan Lal', role: 'Helper', department: 'Cutting', shift_id: 'A', machine_kind: 'cutter' });
    expect(newWorkerBody(who, details, true)).toEqual({ name: 'Mohan Lal', role: 'Helper', machine_kind: 'cutter' });
    expect(newWorkerBody(who, { ...details, machine_kind: '' }, true)).toEqual({ name: 'Mohan Lal', role: 'Helper' });
  });

  it('its name, as the list has it', () => {
    expect(machineName({ machine_kind: 'gangsaw' }, KINDS)).toBe('Gangsaw');
    for (const none of [{ machine_kind: 'loom' }, { machine_kind: null }, {}]) expect(machineName(none, KINDS)).toBeNull();
    expect(machineName({ machine_kind: 'gangsaw' }, undefined)).toBeNull();
  });

  it('what the form says of the message: during their shift; at any hour with no shift; or that there is no number for it', () => {
    const form = { role: 'Helper', department: '', shift_id: 'B', machine_kind: 'cutter' };
    expect(machineMessageNote(form, '98765 43210', true)).toBe('shift');
    expect(machineMessageNote({ ...form, shift_id: '' }, '98765 43210', true)).toBe('always');
    expect(machineMessageNote(form, '  ', true)).toBe('no_number');
    // no machine chosen, or nothing is sent from this server: nothing is promised
    for (const none of ['', undefined]) expect(machineMessageNote({ ...form, machine_kind: none }, '98765 43210', true)).toBeNull();
    for (const off of [false, undefined]) expect(machineMessageNote(form, '98765 43210', off)).toBeNull();
  });

  it('whose rows say something of their number: those with a machine whose number WhatsApp cannot dial, and only where messages go', () => {
    const w = (worker_id: string, over: Partial<TeamWorker>) => ({ worker_id, status: 'active', machine_kind: 'cutter', number_ok: false, ...over }) as TeamWorker;
    const workers = [w('none', {}), w('fine', { number_ok: true }), w('no machine', { machine_kind: null }), w('left', { status: 'left' }), w('old server', { number_ok: undefined }), w('unset', { machine_kind: undefined })];
    expect([...machinePhoneNotes({ workers, machine_messages: true })]).toEqual(['none']);
    expect([...machinePhoneNotes({ workers, machine_messages: false })]).toEqual([]);
    expect([...machinePhoneNotes({ workers })]).toEqual([]);
  });
});

describe('a worker\'s own working hours (the owner, 2026-12-29: "one employe having 8 hour, other 12 hours", "shift belongs to factory, work hour belong to worker")', () => {
  const HOURS = [8, 10, 12];                                                               // what the factory defined
  const INANI = [{ shift_id: 'A', start_hour: 8, duration_hours: 12 }, { shift_id: 'B', start_hour: 20, duration_hours: 12 }];
  const MIXED = [{ shift_id: 'S', start_hour: 9, duration_hours: 8 }, { shift_id: 'L', start_hour: 17, duration_hours: 16 }];
  const field = (shift_id: string, work_hours: string | undefined = '', shifts = INANI) => workHoursField({ shift_id, work_hours }, shifts, HOURS);

  it('what can be chosen: the whole shift, or one of those the factory defined (12 hours in a 12-hour shift is the whole of it)', () => {
    expect(field('A')).toEqual({ options: [8, 10], whole: 12, value: '', from: null, to: null });
    expect(field('S', '', MIXED)).toEqual({ options: [10, 12], whole: 8, value: '', from: null, to: null });   // longer than the shift, too
    expect(field('S', '8', MIXED)?.value).toBe('');
  });

  it('...and from when until when they are: from the start of the shift, over midnight too', () => {
    expect(field('A', '8')).toMatchObject({ value: '8', from: '08:00', to: '16:00' });
    expect(field('B', '8')).toMatchObject({ value: '8', from: '20:00', to: '04:00' });
    expect(field('S', '12', MIXED)).toMatchObject({ value: '12', from: '09:00', to: '21:00' });
  });

  it('on no shift: how long is told where every shift is as long; when they come is not', () => {
    expect(field('', '8')).toEqual({ options: [8, 10], whole: 12, value: '8', from: null, to: null });
    expect(field('', '', MIXED)).toMatchObject({ options: [8, 10, 12], whole: null, value: '' });
  });

  it('not asked about: a server from before them, or none to choose', () => {
    expect(workHoursField({ shift_id: 'A' }, INANI, HOURS)).toBeNull();
    expect(workHoursField({ shift_id: 'A', work_hours: '' }, INANI, undefined)).toBeNull();
    expect(workHoursField({ shift_id: 'A', work_hours: '' }, INANI, [12])).toBeNull();
  });

  it('the list to define: each with how many who work here are on it, and what can be added', () => {
    const w = (work_hours: number | null, status = 'active') => ({ worker_id: `${work_hours}${status}`, status, work_hours }) as TeamWorker;
    const data = { workers: [w(8), w(8), w(null), w(12, 'left')], work_hours_choices: [8, 12], work_hours_limits: { min: 7, max: 13 } };
    expect(definedHoursList(data)).toEqual({ defined: [{ hours: 8, workers: 2 }, { hours: 12, workers: 0 }], addable: [7, 9, 10, 11, 13] });
    expect(definedHoursList({ workers: [] })).toBeNull();
  });

  it('how long a shift is, and how many hours a worker works', () => {
    expect([shiftHours(INANI, 'A'), shiftHours(INANI, null), shiftHours(MIXED, null), shiftHours(MIXED, 'L'), shiftHours([{ shift_id: 'A' }], 'A'), shiftHours(undefined, 'A')]).toEqual([12, 12, null, 16, null, null]);
    expect(workedHours({ shift_id: 'A', work_hours: 8 }, INANI)).toBe(8);
    expect(workedHours({ shift_id: 'A', work_hours: null }, INANI)).toBe(12);
    expect(workedHours({ shift_id: 'S', work_hours: 10 }, MIXED)).toBe(10);
    expect(workedHours({ shift_id: null, work_hours: 10 }, MIXED)).toBe(10);
    expect(workedHours({ shift_id: null }, MIXED)).toBeNull();
  });

  it('the form starts with theirs; the whole shift is sent as null; not asked about, nothing is sent', () => {
    expect(detailsFormOf({ role: 'Manager', work_hours: 8 }, undefined, undefined, HOURS)).toEqual({ role: 'Manager', department: '', shift_id: '', work_hours: '8' });
    for (const none of [null, undefined]) expect(detailsFormOf({ role: 'Manager', work_hours: none }, undefined, undefined, HOURS).work_hours).toBe('');
    expect(detailsFormOf(null, undefined, undefined, HOURS).work_hours).toBe('');
    for (const none of [undefined, []]) expect(detailsFormOf({ role: 'Manager', work_hours: 8 }, undefined, undefined, none)).not.toHaveProperty('work_hours');
    const form = { role: 'Manager', department: '', shift_id: 'A', work_hours: '8' };
    expect(detailsBody(form)).toEqual({ role: 'Manager', department: null, shift_id: 'A', work_hours: 8 });
    expect(workerEditBody({ ...form, work_hours: '' }, '')).toEqual({ role: 'Manager', department: null, shift_id: 'A', work_hours: null, phone: null });
    expect(detailsBody({ role: 'Manager', department: '', shift_id: 'A' })).not.toHaveProperty('work_hours');
  });

  it('a new worker is sent with them at the plant the form is open in; at another plant they are given there, with the shift', () => {
    const who = { name: 'Mohan Lal', employee_code: '', phone: '' };
    const details = { role: 'Helper', department: '', shift_id: 'A', work_hours: '8' };
    expect(newWorkerBody(who, details, false)).toEqual({ name: 'Mohan Lal', role: 'Helper', shift_id: 'A', work_hours: 8 });
    expect(newWorkerBody(who, details, true)).toEqual({ name: 'Mohan Lal', role: 'Helper' });
    expect(newWorkerBody(who, { ...details, work_hours: '' }, false)).toEqual({ name: 'Mohan Lal', role: 'Helper', shift_id: 'A' });
  });
});

describe('the reminder to punch (the owner, 2026-12-24: "send remider to each worker 15/20 or maybe 30 min before to punch")', () => {
  const reminder = (over: Partial<PunchReminder> = {}): PunchReminder => ({
    factory_id: 'inani-marbles', minutes: 0, language: 'hi', choices: { minutes: [15, 20, 30], languages: ['hi', 'gu', 'en'] }, available: true,
    reach: { on_shift: 0, reachable: 0, missing: [] }, last: null, ...over,
  });

  it('what an admin chooses between: off first, then the waits the server offers', () => {
    expect(reminderWaits(reminder())).toEqual([0, 15, 20, 30]);
    expect(reminderWaits({ choices: { minutes: [10, 0, 45], languages: ['hi'] } })).toEqual([0, 10, 45]);
    expect(reminderWaits({ choices: { minutes: [], languages: [] } })).toEqual([0]);
  });

  it('on once a wait is set; off at 0, and before the server has said', () => {
    expect(reminderOn(reminder({ minutes: 15 }))).toBe(true);
    expect(reminderOn(reminder())).toBe(false);
    expect(reminderOn(null)).toBe(false);
    expect(reminderOn(undefined)).toBe(false);
  });

  it('whom it reaches: nobody on a shift yet; everyone on a shift; or only those with a number', () => {
    expect(reminderReach({ on_shift: 0, reachable: 0 })).toEqual({ kind: 'nobody' });
    expect(reminderReach({ on_shift: 20, reachable: 20 })).toEqual({ kind: 'all', count: 20 });
    expect(reminderReach({ on_shift: 20, reachable: 17 })).toEqual({ kind: 'some', reachable: 17, count: 20 });
    expect(reminderReach({ on_shift: 3, reachable: 0 })).toEqual({ kind: 'some', reachable: 0, count: 3 });
    // figures that cannot be are not shown as they came
    expect(reminderReach({ on_shift: 3, reachable: -1 })).toEqual({ kind: 'some', reachable: 0, count: 3 });
    expect(reminderReach({ on_shift: 3, reachable: 5 })).toEqual({ kind: 'all', count: 3 });
  });

  it('whose rows say something of their number: those the server lists, and only while the reminder is on', () => {
    const on = reminder({ minutes: 20, reach: { on_shift: 3, reachable: 1, missing: ['sita', 'amit'] } });
    expect([...phoneNotes(on)]).toEqual(['sita', 'amit']);
    expect([...phoneNotes({ ...on, minutes: 0 })]).toEqual([]);   // off: nothing to put right
    expect([...phoneNotes(null)]).toEqual([]);
    expect([...phoneNotes(undefined)]).toEqual([]);
    expect([...phoneNotes(reminder({ minutes: 15 }))]).toEqual([]);
  });

  it('what such a row says: no number at all, or one to check; nothing of anybody else', () => {
    const missing = new Set(['sita', 'amit', 'nina']);
    expect(phoneNote({ worker_id: 'sita', phone: null }, missing)).toBe('none');
    expect(phoneNote({ worker_id: 'nina', phone: '   ' }, missing)).toBe('none');
    expect(phoneNote({ worker_id: 'amit', phone: '123' }, missing)).toBe('check');
    expect(phoneNote({ worker_id: 'ravi', phone: null }, missing)).toBeNull();   // not on a shift, say: the reminder is not theirs
    expect(phoneNote({ worker_id: 'sita', phone: null }, new Set())).toBeNull();
  });

  it('a worker\'s details and number as the edit sheet sends them: the number as typed without the spaces around it; none takes it away', () => {
    const form = { role: 'Operator', department: 'Cutting', shift_id: 'A' };
    expect(workerEditBody(form, ' +91 98765 43210 ')).toEqual({ role: 'Operator', department: 'Cutting', shift_id: 'A', phone: '+91 98765 43210' });
    expect(workerEditBody(form, '')).toEqual({ role: 'Operator', department: 'Cutting', shift_id: 'A', phone: null });
    expect(workerEditBody({ role: 'Helper', department: '', shift_id: '' }, '   ')).toEqual({ role: 'Helper', department: null, shift_id: null, phone: null });
  });

  it('the reminder is kept by factory, under the app\'s own key: whatever changes a worker asks for it again', () => {
    expect(attendanceKeys.reminder('inani-marbles')).toEqual(['attendance', 'inani-marbles', 'reminder']);
    expect(attendanceKeys.reminder('inani-marbles').slice(0, 2)).toEqual([...attendanceKeys.all('inani-marbles')]);
  });
});

describe('the presence-punch reminder (the owner, 2026-12-24: "window starts at the time of 15/20/30, and you have till (punchtime + Minutes a worker gets for each) to punch")', () => {
  it('its minutes as a server says them; one from before the reminder had minutes said only on (15) or off', () => {
    expect(remindMinutes({ remind_min: 20, alert: true })).toBe(20);
    expect(remindMinutes({ remind_min: 0, alert: true })).toBe(0);
    expect(remindMinutes({ alert: true })).toBe(15);
    expect(remindMinutes({ alert: false })).toBe(0);
  });

  it('the console\'s example, one due at 2:00 pm: it opens when the reminder goes, and a touch counts until its minutes after', () => {
    expect(presenceWindow(20, 15)).toEqual({ due: '2:00 pm', opens: '1:40 pm', closes: '2:15 pm' });
    expect(presenceWindow(30, 45)).toEqual({ due: '2:00 pm', opens: '1:30 pm', closes: '2:45 pm' });
    expect(presenceWindow(15, 5)).toEqual({ due: '2:00 pm', opens: '1:45 pm', closes: '2:05 pm' });
    expect(presenceWindow(0, 15)).toEqual({ due: '2:00 pm', opens: '1:58 pm', closes: '2:15 pm' });   // no reminder: two minutes early
  });
});

describe('what a worker\'s row says of their fingers in words: only that one is being removed', () => {
  const finger = (state: string, n = 0) => ({ finger: n, device_id: 'revb-371f98', state, registered_from: '2026-12-01T04:35:00.000Z' });

  it('nothing while all is well: a finger, or both, registered', () => {
    expect(fingersBeingRemoved({ fingers: [finger('registered')] })).toBe(0);
    expect(fingersBeingRemoved({ fingers: [finger('registered'), finger('registered', 1)] })).toBe(0);
  });

  it('no finger registered yet: nothing in words, the struck fingerprint says it (the owner, 2026-12-24: "no more need to show no finger registered?")', () => {
    expect(fingersBeingRemoved({ fingers: [] })).toBe(0);
  });

  it('one on its way off the terminal: said, with how many', () => {
    expect(fingersBeingRemoved({ fingers: [finger('registered'), finger('removing', 1)] })).toBe(1);
    expect(fingersBeingRemoved({ fingers: [finger('removing'), finger('removing', 1)] })).toBe(2);
  });
});

describe('a worker\'s fingers', () => {
  const finger = (n: number, state = 'registered') => ({ finger: n, device_id: 't1', state, registered_from: '2026-12-01T04:35:00.000Z' });

  it('how many the terminal holds, and how many are on their way off it', () => {
    expect(fingerCounts({ fingers: [] })).toEqual({ registered: 0, removing: 0 });
    expect(fingerCounts({ fingers: [finger(34), finger(35, 'removing')] })).toEqual({ registered: 1, removing: 1 });
  });

  it('one more can be registered while they work here and have fewer than two on the terminal', () => {
    expect(canRegisterFinger({ status: 'active', fingers: [] })).toBe(true);
    expect(canRegisterFinger({ status: 'active', fingers: [finger(34)] })).toBe(true);
    expect(canRegisterFinger({ status: 'active', fingers: [finger(34), finger(35)] })).toBe(false);
    expect(canRegisterFinger({ status: 'active', fingers: [finger(34), finger(35, 'removing')] })).toBe(false);   // still on the sensor
    expect(canRegisterFinger({ status: 'left', fingers: [] })).toBe(false);
  });

  it('a sensor slot is the worker\'s first finger (even) or second', () => {
    expect(fingerNumber(34)).toBe(1);
    expect(fingerNumber(35)).toBe(2);
    expect(fingerNumber(0)).toBe(1);
  });

  it('who still works here; whether the terminal is the simulated one', () => {
    expect(isActive({ status: 'active' })).toBe(true);
    expect(isActive({ status: 'left' })).toBe(false);
    expect(hasSimulatedTerminal([terminal()])).toBe(false);
    expect(hasSimulatedTerminal([terminal(), terminal({ simulated: true })])).toBe(true);
    expect(hasSimulatedTerminal(undefined)).toBe(false);
  });
});

describe('a registration, state by state', () => {
  const request = (over: Partial<TerminalRequest>): TerminalRequest => ({
    request_id: 'r_8f3a1c', op: 'enrol', worker_id: 'ravi', finger: 35, state: 'sent', step: null, of: null, reason: null, match: null,
    match_worker: null, ended: false, until: null, created_at: null, updated_at: null, ...over,
  });

  it('sent: "Sending to the terminal"; ten seconds with nothing from it: "the terminal did not answer"', () => {
    expect(registrationPhase(request({ state: 'sent' }), 0)).toEqual({ kind: 'sending' });
    expect(registrationPhase(request({ state: 'sent' }), NO_ANSWER_MS - 1)).toEqual({ kind: 'sending' });
    expect(registrationPhase(request({ state: 'sent' }), NO_ANSWER_MS)).toEqual({ kind: 'silent' });
    expect(NO_ANSWER_MS).toBe(10_000);
  });

  it('waiting: put the finger on the sensor; a terminal that answers late is no longer "silent"', () => {
    expect(registrationPhase(request({ state: 'waiting', of: 6 }), 3000)).toEqual({ kind: 'touch', of: 6 });
    expect(registrationPhase(request({ state: 'waiting' }), 60_000)).toEqual({ kind: 'touch', of: null });
  });

  it('step: "Reading 2 of 6 taken"', () => {
    expect(registrationPhase(request({ state: 'step', step: 2, of: 6 }), 8000)).toEqual({ kind: 'reading', step: 2, of: 6 });
    expect(registrationPhase(request({ state: 'step' }), 8000)).toEqual({ kind: 'reading', step: 0, of: null });
  });

  it('saved and cancelled', () => {
    expect(registrationPhase(request({ state: 'saved', ended: true }), 20_000)).toEqual({ kind: 'saved' });
    expect(registrationPhase(request({ state: 'cancelled', ended: true }), 20_000)).toEqual({ kind: 'cancelled' });
  });

  it.each([
    ['timeout', 'no_finger'],
    ['unclear', 'unclear'],
    ['busy', 'busy'],
    ['expired', 'no_answer'],
    ['not_sent', 'no_answer'],
    ['clock', 'clock'],
    ['range', 'sensor'],
    ['sensor', 'sensor'],
    ['wet', 'other'],        // a reason newer firmware may send: "it did not work"
  ])('failed with "%s" is %s', (reason, why) => {
    expect(registrationPhase(request({ state: 'failed', reason, ended: true }), 20_000)).toEqual({ kind: 'failed', why, owner: null });
  });

  it('failed with no reason at all, or a state the app does not know: it did not work', () => {
    expect(registrationPhase(request({ state: 'failed', reason: null }), 0)).toEqual({ kind: 'failed', why: 'other', owner: null });
    expect(registrationPhase(request({ state: 'done' }), 0)).toEqual({ kind: 'failed', why: 'other', owner: null });
  });

  it('a finger that is already registered names the worker who owns it', () => {
    const exists = request({ state: 'failed', reason: 'exists', match: 12, match_worker: { worker_id: 'sita', name: 'Sita' }, ended: true });
    expect(registrationPhase(exists, 20_000)).toEqual({ kind: 'failed', why: 'exists', owner: 'Sita' });
    expect(registrationPhase({ ...exists, match_worker: null }, 20_000)).toEqual({ kind: 'failed', why: 'exists', owner: null });
  });

  it('the server gave up waiting: the terminal did not answer', () => {
    expect(registrationPhase(request({ state: 'no_answer', ended: true }), 95_000)).toEqual({ kind: 'failed', why: 'no_answer', owner: null });
  });

  it('it can be cancelled while it is on its way or under way, not once it has ended', () => {
    expect(canCancel({ kind: 'sending' })).toBe(true);
    expect(canCancel({ kind: 'silent' })).toBe(true);
    expect(canCancel({ kind: 'touch', of: 6 })).toBe(true);
    expect(canCancel({ kind: 'reading', step: 1, of: 6 })).toBe(true);
    expect(canCancel({ kind: 'saved' })).toBe(false);
    expect(canCancel({ kind: 'cancelled' })).toBe(false);
    expect(canCancel({ kind: 'failed', why: 'busy', owner: null })).toBe(false);
  });

  it('it is asked about every 2 seconds, today every half minute', () => {
    expect(REQUEST_POLL_MS).toBe(2000);
    expect(TODAY_REFRESH_MS).toBe(30_000);
  });
});

describe('refusals', () => {
  const refused = (status: number, body: unknown) => new ApiError('said by the server', status, body);

  it.each(['terminal_offline', 'terminal_busy', 'no_free_place', 'consent_missing', 'no_terminal', 'worker_left', 'both_fingers', 'subscription_ended'])(
    'the app has words for "%s"',
    (code) => {
      expect(refusalOf(refused(409, { error: 'x', code }))).toBe(code);
    },
  );

  it('any other failure is "other"; no failure is none', () => {
    expect(refusalOf(refused(409, { error: 'x', code: 'something_new' }))).toBe('other');
    expect(refusalOf(refused(500, null))).toBe('other');
    expect(refusalOf(new Error('network'))).toBe('other');
    expect(refusalOf(null)).toBeNull();
    expect(refusalOf(undefined)).toBeNull();
  });

  it('a subscription that has ended is told apart, by its status and code', () => {
    expect(subscriptionEnded(refused(403, { code: 'subscription_ended' }))).toBe(true);
    expect(subscriptionEnded(refused(403, { code: 'other' }))).toBe(false);
    expect(subscriptionEnded(refused(409, { code: 'subscription_ended' }))).toBe(false);
    expect(subscriptionEnded(null)).toBe(false);
  });

  it('a refusal is not asked again; a fault of the network or the server is, once', () => {
    expect(retryAttendance(0, refused(404, null))).toBe(false);
    expect(retryAttendance(0, refused(403, null))).toBe(false);
    expect(retryAttendance(0, refused(500, null))).toBe(true);
    expect(retryAttendance(1, refused(500, null))).toBe(false);
    expect(retryAttendance(0, new Error('network'))).toBe(true);
  });
});

describe('the month\'s file is the screen\'s sheet', () => {
  const sheet: Pick<MonthSheet, 'rows' | 'totals'> = {
    rows: [
      { worker_id: 'gita', name: 'Gita', employee_code: null, role: 'operator', status: 'active', days_present: 0, minutes: 0, incomplete_days: 0 },
      { worker_id: 'ravi', name: 'Ravi, K.', employee_code: 'E-7', role: 'operator', status: 'active', days_present: 3, minutes: 1050, incomplete_days: 1 },
      { worker_id: 'sita', name: 'Sita', employee_code: 'E-9', role: 'operator', status: 'left', days_present: 1, minutes: 360, incomplete_days: 0 },
    ],
    totals: { workers: 3, days_present: 4, minutes: 1410, incomplete_days: 1 },
  };

  it('one row per worker in the screen\'s order, then the totals; hours twice (9:05 and minutes)', () => {
    expect(monthCsvRows(sheet)).toEqual([
      ['', 'Gita', 0, '0:00', 0, 0],
      ['E-7', 'Ravi, K.', 3, '17:30', 1050, 1],
      ['E-9', 'Sita', 1, '6:00', 360, 0],
      ['', 'Total', 4, '23:30', 1410, 1],
    ]);
  });

  it('every figure in the file is the sheet\'s own, and the totals are the sums of the rows', () => {
    const rows = monthCsvRows(sheet, 'कुल');
    const body = rows.slice(0, -1);
    const total = rows[rows.length - 1];
    expect(total[1]).toBe('कुल');
    expect(body.map((r) => r[2])).toEqual(sheet.rows.map((r) => r.days_present));
    expect(body.map((r) => r[4])).toEqual(sheet.rows.map((r) => r.minutes));
    expect(body.reduce((sum, r) => sum + Number(r[2]), 0)).toBe(total[2]);
    expect(body.reduce((sum, r) => sum + Number(r[4]), 0)).toBe(total[4]);
    expect(body.reduce((sum, r) => sum + Number(r[5]), 0)).toBe(total[5]);
  });

  it('where the factory has presence punches: their penalty at the end, twice as the hours are; the columns before it stay where they were', () => {
    expect(monthCsvHeaders(sheet)).toEqual(['Employee code', 'Name', 'Days present', 'Hours', 'Minutes', 'Days not complete']);
    expect(hasPenalties(sheet)).toBe(false);
    const withPenalty = { ...sheet, rows: sheet.rows.map((r, i) => ({ ...r, penalty_min: i === 1 ? 170 : 0 })), totals: { ...sheet.totals, penalty_min: 170 } };
    expect(hasPenalties(withPenalty)).toBe(true);
    expect(monthCsvHeaders(withPenalty)).toEqual([...monthCsvHeaders(sheet), 'Penalty', 'Penalty (minutes)']);
    const rows = monthCsvRows(withPenalty);
    expect(rows.map((r) => r.slice(0, 6))).toEqual(monthCsvRows(sheet));       // not a figure of the hours moved
    expect(rows.map((r) => r.slice(6))).toEqual([['0:00', 0], ['2:50', 170], ['0:00', 0], ['2:50', 170]]);
    expect(rows.every((r) => r.length === monthCsvHeaders(withPenalty).length)).toBe(true);
    expect(monthCsvHeaders(withPenalty, makeTranslator(hi, 'hi').t).slice(6)).toEqual(['पेनल्टी', 'पेनल्टी (मिनट)']);
  });

  it('a penalty in a column: hours and minutes, or a dash for none', () => {
    expect([penaltyText(170), penaltyText(40), penaltyText(0), penaltyText(null), penaltyText(undefined)]).toEqual(['2 h 50 m', '40 m', '—', '—', '—']);
  });

  it('an empty month is the totals row alone; the file is named by factory and month', () => {
    expect(monthCsvRows({ rows: [], totals: { workers: 0, days_present: 0, minutes: 0, incomplete_days: 0 } })).toEqual([['', 'Total', 0, '0:00', 0, 0]]);
    expect(monthCsvName('inani-marbles', '2026-12')).toBe('attendance-inani-marbles-2026-12.csv');
  });
});

describe('what is asked for is kept by factory', () => {
  it('every list of a factory is under one key, so a change refreshes them all', () => {
    const all = attendanceKeys.all('f1');
    for (const key of [attendanceKeys.today('f1'), attendanceKeys.workers('f1'), attendanceKeys.toFix('f1'), attendanceKeys.month('f1', '2026-12'), attendanceKeys.workerDays('f1', 'w1', '2026-12')]) {
      expect(key.slice(0, all.length)).toEqual([...all]);
    }
    expect(attendanceKeys.today('f2').slice(0, 2)).not.toEqual([...all]);
    // a registration being watched is not one of them: a refresh of the lists never restarts it
    expect(attendanceKeys.request('f1', 'r_1').slice(0, 2)).not.toEqual([...all]);
  });
});

describe('the Team app\'s addresses', () => {
  it('its base: /attendance for the factory\'s people, the factory\'s long address for our staff, the inner one', () => {
    expect(TEAM_BASE).toBe('/attendance');
    expect(TEAM_INNER).toBe('/attendance-app');
    expect(staffTeamBase('shree-mills')).toBe('/factories/shree-mills/attendance');
    expect(staffTeamBase('a b')).toBe('/factories/a%20b/attendance');
    expect(teamBaseOf('/attendance/workers')).toBe('/attendance');
    expect(teamBaseOf('/factories/shree-mills/attendance/month')).toBe('/factories/shree-mills/attendance');
    expect(teamBaseOf('/attendance-app')).toBe('/attendance-app');
    for (const other of ['/', '/inbox', '/team', '/attendances', '/factories/shree-mills/team', '/factories/a/b/attendance', null, undefined]) {
      expect(teamBaseOf(other), String(other)).toBeNull();
    }
  });

  it('an address without its base', () => {
    expect(teamPath('/attendance')).toBe('/');
    expect(teamPath('/attendance/')).toBe('/');
    expect(teamPath('/attendance/workers/wkr-1?month=2026-11')).toBe('/workers/wkr-1');
    expect(teamPath('/factories/shree-mills/attendance/to-fix')).toBe('/to-fix');
    expect(teamPath('/attendance-app/month')).toBe('/month');
    expect(teamPath('/overview')).toBeNull();
  });

  it('which page an address is, under any of its bases', () => {
    expect(teamPageOf('/attendance')).toEqual({ page: 'today' });
    expect(teamPageOf('/attendance/workers')).toEqual({ page: 'workers' });
    expect(teamPageOf('/attendance/workers/wkr-1a2b')).toEqual({ page: 'worker', workerId: 'wkr-1a2b' });
    expect(teamPageOf('/attendance/workers/a%20b')).toEqual({ page: 'worker', workerId: 'a b' });
    expect(teamPageOf('/attendance/to-fix')).toEqual({ page: 'to-fix' });
    expect(teamPageOf('/factories/shree-mills/attendance/month')).toEqual({ page: 'month' });
    expect(teamPageOf('/attendance-app/workers/')).toEqual({ page: 'workers' });
    for (const none of ['/attendance/settings', '/attendance/workers/a/b', '/attendance/workers/%E0%A4%A', '/inbox', null]) {
      expect(teamPageOf(none), String(none)).toBeNull();
    }
  });

  it('a worker\'s month is under the Workers tab; an address that is no page is Attendance', () => {
    expect(teamTabOf({ page: 'today' })).toBe('today');
    expect(teamTabOf({ page: 'worker', workerId: 'w1' })).toBe('workers');
    expect(teamTabOf({ page: 'workers' })).toBe('workers');
    expect(teamTabOf({ page: 'to-fix' })).toBe('to-fix');
    expect(teamTabOf({ page: 'month' })).toBe('month');
    expect(teamTabOf(null)).toBe('today');
  });

  it('links under a base', () => {
    expect(teamHref('/attendance', '/')).toBe('/attendance');
    expect(teamHref('/attendance', '/workers')).toBe('/attendance/workers');
    expect(teamHref('/attendance/', 'month')).toBe('/attendance/month');
    expect(teamHref('/factories/shree-mills/attendance', '/to-fix')).toBe('/factories/shree-mills/attendance/to-fix');
    expect(teamHref('/attendance', '?month=2026-11')).toBe('/attendance?month=2026-11');
    expect(workerHref('/attendance', 'wkr-1a2b')).toBe('/attendance/workers/wkr-1a2b');
    expect(workerHref('/attendance', 'wkr-1a2b', '2026-11')).toBe('/attendance/workers/wkr-1a2b?month=2026-11');
    expect(workerHref('/factories/m/attendance', 'a b', null)).toBe('/factories/m/attendance/workers/a%20b');
  });
});
