/**
 * The Team app's calls for the reminder to punch (lib/api.ts): reading it, setting it, and saving a worker's
 * mobile number with their details (the reminder goes to it). What is checked: the address, the method, exactly
 * what is sent (never more than was chosen), and that a refusal comes back with the server's own words.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', async (original) => ({
  ...(await original<typeof import('@/lib/request-signal')>()),
  fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a),
}));

const { ApiError, api } = await import('@/lib/api');
const { workerEditBody } = await import('@/lib/attendance');

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const REMINDER = {
  factory_id: 'inani-marbles', minutes: 20, language: 'gu', choices: { minutes: [15, 20, 30], languages: ['hi', 'gu', 'en'] }, available: true,
  reach: { on_shift: 10, reachable: 7, missing: ['d2', 'd5', 'n2'] }, last: null,
};

afterEach(() => {
  fetchWithSignal.mockReset();
});

describe('the reminder to punch', () => {
  it('is read from the factory\'s own address: nothing is sent', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, REMINDER));
    expect(await api.attendanceReminder('inani-marbles')).toEqual(REMINDER);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/reminder');
    expect(init).toMatchObject({ method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    expect(init.body).toBeUndefined();
  });

  it('is set with what was chosen and nothing else: how long before, and the language', async () => {
    fetchWithSignal.mockImplementation(async () => answer(200, REMINDER));   // an answer can be read once: a new one each call
    expect(await api.attendanceSetReminder('inani-marbles', { minutes: 20, language: 'gu' })).toEqual(REMINDER);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/reminder');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ minutes: 20, language: 'gu' });
    // switched off: 0, the language as it was
    await api.attendanceSetReminder('inani-marbles', { minutes: 0, language: 'gu' });
    expect(JSON.parse(fetchWithSignal.mock.calls[1][1].body)).toEqual({ minutes: 0, language: 'gu' });
  });

  it('a refusal comes back with the server\'s own words and number', async () => {
    fetchWithSignal.mockResolvedValue(answer(422, { error: 'The reminder can go 15, 20, 30 minutes before a shift, or not at all (0)' }));
    const err = await api.attendanceSetReminder('inani-marbles', { minutes: 45 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, message: 'The reminder can go 15, 20, 30 minutes before a shift, or not at all (0)' });
  });
});

describe('a worker\'s mobile number, saved with their details', () => {
  const form = { role: 'Accountant', department: 'Office', shift_id: 'A' };

  it('goes to the worker\'s own address with the three details: the number as typed, without the spaces around it', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { worker_id: 'd5' }));
    await api.updateWorker('inani-marbles', 'd5', workerEditBody(form, ' 98765 43214 '));
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/workers/d5');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ role: 'Accountant', department: 'Office', shift_id: 'A', phone: '98765 43214' });
  });

  it('a number rubbed out is taken away (null), never sent as an empty word', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, { worker_id: 'd5' }));
    await api.updateWorker('inani-marbles', 'd5', workerEditBody(form, '   '));
    expect(JSON.parse(fetchWithSignal.mock.calls[0][1].body)).toEqual({ role: 'Accountant', department: 'Office', shift_id: 'A', phone: null });
  });
});

describe('a presence punch missed: the admin\'s word (To fix)', () => {
  const body = { worker_id: 'ashu', due_at: '2026-12-25T05:30:00.000Z', present: true };

  it('is posted to the factory\'s own address with whose, which moment and the word, nothing more', async () => {
    fetchWithSignal.mockResolvedValue(answer(201, { review: { worker_id: 'ashu', due_at: body.due_at, present: true } }));
    expect(await api.attendanceReviewCheck('inani-marbles', body)).toEqual({ review: { worker_id: 'ashu', due_at: body.due_at, present: true } });
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/attendance/checks/review');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(body);
  });

  it('a refusal comes back with the server\'s own words', async () => {
    fetchWithSignal.mockResolvedValue(answer(422, { error: 'The terminal recorded no missed presence punch of this worker at that time' }));
    const err = await api.attendanceReviewCheck('inani-marbles', { ...body, present: false }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as InstanceType<typeof ApiError>).status).toBe(422);
    expect((err as Error).message).toContain('no missed presence punch');
  });
});
