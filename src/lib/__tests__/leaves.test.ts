/**
 * Leaves in the Team app (the owner, 2026-12-24: "add one more tab: Leaves, this can be accessed by operator and
 * admin, it helps in applying leaves"): the app's own rules (lib/attendance.ts) and its three calls (lib/api.ts).
 * What is checked: how a new leave's form starts, when it can be saved and what stops it, exactly what is sent,
 * how the list is grouped, and where the tab lives.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', async (original) => ({
  ...(await original<typeof import('@/lib/request-signal')>()),
  fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a),
}));

const { ApiError, api } = await import('@/lib/api');
const {
  EVERYBODY, LEAVE_MAX_DAYS, LEAVE_NOTE_MAX, attendanceKeys, holidayToday, leaveBody, leaveDayCount, leaveFormOf, leaveFormProblem, leaveGroups,
} = await import('@/lib/attendance');
const { teamHref, teamPageOf, teamTabOf } = await import('@/lib/attendance-app');
type Leave = import('@/lib/attendance').Leave;

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const TODAY = '2026-12-24';
const DAYS = { from: '2026-11-23', to: '2027-12-25' };
const leave = (over: Partial<Leave>): Leave => ({
  leave_id: 1, everybody: false, worker_id: 'd1', name: 'Ramesh Kumar', employee_code: 'IM-100', from_day: TODAY, to_day: TODAY, days: 1, note: null,
  state: 'now', made_by: 'boss', made_at: '2026-12-23T04:30:00.000Z', ...over,
});

afterEach(() => {
  fetchWithSignal.mockReset();
});

describe('a new leave\'s form', () => {
  it('opens on today alone, with nobody chosen', () => {
    expect(leaveFormOf(TODAY)).toEqual({ who: '', from: TODAY, to: TODAY, note: '' });
  });

  it('how many days: the first and the last both count; none when they are no dates or the wrong way round', () => {
    expect(leaveDayCount('2026-12-24', '2026-12-24')).toBe(1);
    expect(leaveDayCount('2026-12-24', '2026-12-27')).toBe(4);
    expect(leaveDayCount('2026-12-30', '2027-01-02')).toBe(4);
    for (const [from, to] of [['2026-12-25', '2026-12-24'], ['', '2026-12-24'], ['2026-12-24', ''], ['2026-02-30', '2026-03-01'], ['24-12-2026', '25-12-2026']]) {
      expect(leaveDayCount(from, to), `${from} ${to}`).toBe(0);
    }
  });

  it('what still stops it, the first of: nobody chosen, days that are none, days the server does not take, too long', () => {
    const form = { who: 'd1', from: TODAY, to: '2026-12-26', note: '' };
    expect(leaveFormProblem(form, DAYS)).toBeNull();
    expect(leaveFormProblem({ ...form, who: EVERYBODY }, DAYS)).toBeNull();
    expect(leaveFormProblem({ ...form, who: '' }, DAYS)).toBe('who');
    expect(leaveFormProblem({ ...form, who: '', to: '' }, DAYS)).toBe('who');     // said first
    expect(leaveFormProblem({ ...form, to: '2026-12-23' }, DAYS)).toBe('days');
    expect(leaveFormProblem({ ...form, from: '' }, DAYS)).toBe('days');
    expect(leaveFormProblem({ ...form, from: '2026-11-22', to: '2026-11-22' }, DAYS)).toBe('range');
    expect(leaveFormProblem({ ...form, to: '2027-12-26', from: '2027-12-20' }, DAYS)).toBe('range');
    expect(leaveFormProblem({ ...form, to: '2027-03-26' }, DAYS)).toBe('long');
    expect(leaveFormProblem({ ...form, to: '2027-03-25' }, DAYS)).toBeNull();     // 92 days: the longest
    expect(LEAVE_MAX_DAYS).toBe(92);
    expect(LEAVE_NOTE_MAX).toBe(200);
    // a server that does not say which days it takes: only the days themselves are judged
    expect(leaveFormProblem({ ...form, from: '2020-01-01', to: '2020-01-02' }, undefined)).toBeNull();
  });

  it('is sent as a worker\'s leave with its days; why, only when something was written', () => {
    expect(leaveBody({ who: 'd1', from: TODAY, to: '2026-12-26', note: '  fever ' })).toEqual({ worker_id: 'd1', from: TODAY, to: '2026-12-26', note: 'fever' });
    expect(leaveBody({ who: 'd1', from: TODAY, to: TODAY, note: '   ' })).toEqual({ worker_id: 'd1', from: TODAY, to: TODAY });
  });

  it('everybody is sent as a holiday, with no worker named', () => {
    expect(leaveBody({ who: EVERYBODY, from: '2026-12-25', to: '2026-12-25', note: 'Christmas' })).toEqual({ everybody: true, from: '2026-12-25', to: '2026-12-25', note: 'Christmas' });
  });
});

describe('the list', () => {
  const all = [
    leave({ leave_id: 1, from_day: '2026-12-01', to_day: '2026-12-02', state: 'over' }),
    leave({ leave_id: 2, from_day: '2026-12-10', to_day: '2026-12-12', state: 'over' }),
    leave({ leave_id: 3, state: 'now' }),
    leave({ leave_id: 4, from_day: '2026-12-25', to_day: '2026-12-25', state: 'coming', everybody: true, worker_id: null, name: null }),
    leave({ leave_id: 5, from_day: '2026-12-28', to_day: '2026-12-30', state: 'coming' }),
  ];

  it('who is away now, who is to be (soonest first), and those over (latest first)', () => {
    const groups = leaveGroups(all);
    expect(groups.now.map((l) => l.leave_id)).toEqual([3]);
    expect(groups.coming.map((l) => l.leave_id)).toEqual([4, 5]);
    expect(groups.over.map((l) => l.leave_id)).toEqual([2, 1]);
    expect(leaveGroups([])).toEqual({ now: [], coming: [], over: [] });
  });

  it('a holiday today: only one that runs now and is everybody\'s', () => {
    expect(holidayToday(all)).toBe(false);   // the holiday is tomorrow
    expect(holidayToday([leave({ everybody: true, worker_id: null, name: null })])).toBe(true);
    expect(holidayToday([leave({ everybody: true, state: 'over' })])).toBe(false);
  });
});

describe('where the tab lives', () => {
  it('Leaves is a page and a tab of its own, under any of the app\'s bases', () => {
    expect(teamPageOf('/attendance/leaves')).toEqual({ page: 'leaves' });
    expect(teamPageOf('/factories/inani-marbles/attendance/leaves/')).toEqual({ page: 'leaves' });
    expect(teamPageOf('/attendance-app/leaves')).toEqual({ page: 'leaves' });
    expect(teamTabOf({ page: 'leaves' })).toBe('leaves');
    expect(teamHref('/attendance', '/leaves')).toBe('/attendance/leaves');
    expect(teamPageOf('/attendance/leaves/7')).toBeNull();
    expect(attendanceKeys.leaves('inani-marbles')).toEqual(['attendance', 'inani-marbles', 'leaves']);
  });
});

describe('the calls', () => {
  it('the list is read from the factory\'s own address: nothing is sent', async () => {
    const list = { factory_id: 'inani-marbles', today: TODAY, leaves: [], workers: [], days: DAYS };
    fetchWithSignal.mockResolvedValue(answer(200, list));
    expect(await api.attendanceLeaves('inani-marbles')).toEqual(list);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/leaves');
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
  });

  it('a new leave is posted with what the form holds, and nothing else', async () => {
    fetchWithSignal.mockResolvedValue(answer(201, { leave: leave({}) }));
    await api.attendanceAddLeave('inani-marbles', leaveBody({ who: 'd1', from: TODAY, to: '2026-12-26', note: 'fever' }));
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/leaves');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ worker_id: 'd1', from: TODAY, to: '2026-12-26', note: 'fever' });
  });

  it('taking one back deletes that leave by its number: nothing is sent with it', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { leave: { ...leave({}), cancelled: true } }));
    expect((await api.attendanceCancelLeave('inani-marbles', 7)).leave.cancelled).toBe(true);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/leaves/7');
    expect(init.method).toBe('DELETE');
    expect(init.body).toBeUndefined();
  });

  it('a refusal comes back with the server\'s own words, number and code', async () => {
    fetchWithSignal.mockImplementation(async () => answer(409, { error: 'They are on leave already on one of those days', code: 'leave_overlaps' }));
    const err = await api.attendanceAddLeave('inani-marbles', { worker_id: 'd1', from: TODAY, to: TODAY }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, message: 'They are on leave already on one of those days' });
  });
});
