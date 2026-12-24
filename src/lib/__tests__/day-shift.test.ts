/**
 * A worker's shift for one day (the owner, 2026-12-24: "operator will change the shift of a day anytime they
 * want"): the app's own rules (lib/attendance.ts) and its two calls (lib/api.ts). What is checked: which day a
 * choice means, which days can be set, the shift a form opens on, when saving would change anything; and for the
 * calls the address, the method, exactly what is sent, and that a refusal comes back with the server's own words.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', async (original) => ({
  ...(await original<typeof import('@/lib/request-signal')>()),
  fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a),
}));

const { ApiError, api } = await import('@/lib/api');
const { addDays, dayPickOf, dayShiftChanges, ownShiftOn, shiftDayAllowed, shiftOfDay } = await import('@/lib/attendance');

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const RANGE = { from: '2026-12-17', to: '2027-02-16' };   // today is 18 Dec
const RAVI = { shift_id: 'A', shift_days: [{ day: '2026-12-18', shift_id: 'B' }, { day: '2026-12-20', shift_id: null }] };

afterEach(() => {
  fetchWithSignal.mockReset();
});

describe('a day moved by whole days', () => {
  it('over a month\'s end, a year\'s end and a leap day; back as well as on', () => {
    expect(addDays('2026-12-18', 0)).toBe('2026-12-18');
    expect(addDays('2026-12-18', 1)).toBe('2026-12-19');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-12-18', 60)).toBe('2027-02-16');
  });
});

describe('which of the three choices a day is', () => {
  it('today, tomorrow, or another day (yesterday too)', () => {
    expect(dayPickOf('2026-12-18', '2026-12-18')).toBe('today');
    expect(dayPickOf('2026-12-19', '2026-12-18')).toBe('tomorrow');
    expect(dayPickOf('2026-12-20', '2026-12-18')).toBe('other');
    expect(dayPickOf('2026-12-17', '2026-12-18')).toBe('other');
    expect(dayPickOf('2027-01-01', '2026-12-31')).toBe('tomorrow');
  });
});

describe('the days whose shift can be set', () => {
  it('from the first to the last day the server takes, both included', () => {
    for (const day of ['2026-12-17', '2026-12-18', '2027-01-01', '2027-02-16']) expect(shiftDayAllowed(day, RANGE), day).toBe(true);
    for (const day of ['2026-12-16', '2027-02-17', '2025-12-18']) expect(shiftDayAllowed(day, RANGE), day).toBe(false);
  });

  it('never something that is no date: half typed, a day that does not exist, nothing', () => {
    for (const day of ['', '2026-12', '2026-12-1', '18-12-2026', '2027-02-30', '2026-13-01', 'tomorrow']) expect(shiftDayAllowed(day, RANGE), day).toBe(false);
  });

  it('none where the server does not take a day\'s shift (one from before this)', () => {
    expect(shiftDayAllowed('2026-12-18', undefined)).toBe(false);
  });
});

describe('the shift a worker is on that day', () => {
  it('the day\'s own when it has one, their usual shift otherwise; none is an empty choice', () => {
    expect(shiftOfDay(RAVI, '2026-12-18')).toBe('B');
    expect(shiftOfDay(RAVI, '2026-12-19')).toBe('A');
    expect(shiftOfDay(RAVI, '2026-12-20')).toBe('');    // put on no shift that day
    expect(shiftOfDay({ shift_id: null }, '2026-12-18')).toBe('');
    expect(shiftOfDay({}, '2026-12-18')).toBe('');      // a server that says nothing of shifts
  });

  it('whether the day has a shift of its own', () => {
    expect(ownShiftOn(RAVI, '2026-12-18')).toEqual({ day: '2026-12-18', shift_id: 'B' });
    expect(ownShiftOn(RAVI, '2026-12-20')).toEqual({ day: '2026-12-20', shift_id: null });
    expect(ownShiftOn(RAVI, '2026-12-19')).toBeUndefined();
    expect(ownShiftOn({}, '2026-12-18')).toBeUndefined();
  });
});

describe('whether saving would change anything', () => {
  it('yes when the shift chosen is not the one they are on that day', () => {
    expect(dayShiftChanges(RAVI, '2026-12-19', 'B')).toBe(true);    // a day worker put on nights
    expect(dayShiftChanges(RAVI, '2026-12-19', '')).toBe(true);     // or on no shift
    expect(dayShiftChanges(RAVI, '2026-12-18', 'A')).toBe(true);    // a day of its own, set to something else
    expect(dayShiftChanges(RAVI, '2026-12-20', 'A')).toBe(true);
  });

  it('no when it is: their usual shift on an ordinary day, or what the day says already', () => {
    expect(dayShiftChanges(RAVI, '2026-12-19', 'A')).toBe(false);
    expect(dayShiftChanges(RAVI, '2026-12-18', 'B')).toBe(false);
    expect(dayShiftChanges(RAVI, '2026-12-20', '')).toBe(false);
    expect(dayShiftChanges({ shift_id: null }, '2026-12-18', '')).toBe(false);
  });
});

describe('the calls', () => {
  const SAVED = { worker_id: 'd1', shift_id: 'A', shift_days: [{ day: '2026-12-18', shift_id: 'B' }] };

  it('a day\'s shift goes to that worker and that day, with the shift and nothing else', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, SAVED));
    expect(await api.attendanceSetDayShift('inani-marbles', 'd1', '2026-12-18', 'B')).toEqual(SAVED);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/workers/d1/shift-days/2026-12-18');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ shift_id: 'B' });
  });

  it('no shift that day is sent as null, never as an empty word', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { ...SAVED, shift_days: [{ day: '2026-12-18', shift_id: null }] }));
    await api.attendanceSetDayShift('inani-marbles', 'd1', '2026-12-18', null);
    expect(JSON.parse(fetchWithSignal.mock.calls[0][1].body)).toEqual({ shift_id: null });
  });

  it('taking it back deletes that day\'s own shift: nothing is sent with it', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { ...SAVED, shift_days: [] }));
    expect((await api.attendanceClearDayShift('inani-marbles', 'd1', '2026-12-18')).shift_days).toEqual([]);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/workers/d1/shift-days/2026-12-18');
    expect(init.method).toBe('DELETE');
    expect(init.body).toBeUndefined();
  });

  it('a worker\'s id is written safely into the address', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, SAVED));
    await api.attendanceSetDayShift('inani-marbles', 'a b/c', '2026-12-18', 'B');
    expect(fetchWithSignal.mock.calls[0][0]).toBe('/api/v1/factories/inani-marbles/attendance/workers/a%20b%2Fc/shift-days/2026-12-18');
  });

  it('a refusal comes back with the server\'s own words and number', async () => {
    fetchWithSignal.mockImplementation(async () => answer(422, { error: 'That day is over: its shift can no longer be changed' }));
    const err = await api.attendanceSetDayShift('inani-marbles', 'd1', '2026-12-01', 'B').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, message: 'That day is over: its shift can no longer be changed' });
    const gone = await api.attendanceClearDayShift('inani-marbles', 'd1', '2026-12-01').catch((e: unknown) => e);
    expect(gone).toMatchObject({ status: 422 });
  });
});
