/**
 * The operator's role in the app (the owner, 2026-12-24: "operator (factory operator) -> having access similar to
 * admin"; "addition deletion of worker is only on admin hands, not operator also"; "while adding worker: he can be
 * operator too: ask for roll"): who may change a factory's data, who manages its people, and what is sent when a
 * person is added as the factory's operator.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', async (original) => ({
  ...(await original<typeof import('@/lib/request-signal')>()),
  fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a),
}));

const { api } = await import('@/lib/api');
const { PASSWORD_MIN, newWorkerBody, operatorLoginValid } = await import('@/lib/attendance');
const { canManagePeople, canWriteFactoryDashboard, isInternalStaff } = await import('@/lib/internal-auth');

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ROLES = ['super_admin', 'internal_admin', 'internal_viewer', 'admin', 'operator', 'employee'] as const;

afterEach(() => {
  fetchWithSignal.mockReset();
});

describe('who may do what', () => {
  it('changing a factory\'s data: its admin, its operator, our super admin; nobody else', () => {
    expect(ROLES.filter((role) => canWriteFactoryDashboard({ role }))).toEqual(['super_admin', 'admin', 'operator']);
    expect(canWriteFactoryDashboard(null)).toBe(false);
    expect(canWriteFactoryDashboard(undefined)).toBe(false);
  });

  it('adding and deleting workers, and the factory\'s sign-ins: its admin and our super admin, never its operator', () => {
    expect(ROLES.filter((role) => canManagePeople({ role }))).toEqual(['super_admin', 'admin']);
    expect(canManagePeople({ role: 'operator' })).toBe(false);
    expect(canManagePeople(null)).toBe(false);
  });

  it('an operator is the factory\'s own, not one of ours', () => {
    expect(isInternalStaff({ role: 'operator' })).toBe(false);
  });
});

describe('a new person, sent', () => {
  const form = { name: ' Nina Sharma ', employee_code: 'IM-200', phone: '98765 43210' };
  const details = { role: 'Manager', department: 'Office', shift_id: 'A' };

  it('a worker is sent with nothing of a sign-in', () => {
    expect(newWorkerBody(form, details, false)).toEqual({ name: 'Nina Sharma', employee_code: 'IM-200', role: 'Manager', department: 'Office', shift_id: 'A', phone: '98765 43210' });
    expect(newWorkerBody(form, details, false, null)).not.toHaveProperty('login_role');
  });

  it('the factory\'s operator is sent with the operator\'s role and their sign-in: the email tidied, the password as typed', () => {
    expect(newWorkerBody(form, details, false, { email: '  Nina@Example.COM ', password: ' pass word 1 ' })).toEqual({
      name: 'Nina Sharma', employee_code: 'IM-200', role: 'Manager', department: 'Office', shift_id: 'A', phone: '98765 43210',
      login_role: 'operator', email: 'nina@example.com', password: ' pass word 1 ',
    });
  });

  it('an operator added at another plant keeps their sign-in; their department and shift are given there', () => {
    expect(newWorkerBody(form, details, true, { email: 'nina@example.com', password: 'a-long-password' })).toEqual({
      name: 'Nina Sharma', employee_code: 'IM-200', role: 'Manager', phone: '98765 43210', login_role: 'operator', email: 'nina@example.com', password: 'a-long-password',
    });
  });

  it('a sign-in can be sent once it has something that reads as an email and a password of eight characters', () => {
    expect(PASSWORD_MIN).toBe(8);
    expect(operatorLoginValid({ email: 'nina@example.com', password: '12345678' })).toBe(true);
    expect(operatorLoginValid({ email: ' nina@example.com ', password: '12345678' })).toBe(true);
    for (const login of [
      { email: '', password: '12345678' }, { email: 'nina', password: '12345678' }, { email: 'nina@', password: '12345678' }, { email: 'nina@example', password: '12345678' },
      { email: 'ni na@example.com', password: '12345678' }, { email: 'nina@example.com', password: '1234567' }, { email: 'nina@example.com', password: '' },
    ]) {
      expect(operatorLoginValid(login), JSON.stringify(login)).toBe(false);
    }
  });

  it('goes to the factory\'s workers, as every worker does: the role and the sign-in with it', async () => {
    fetchWithSignal.mockResolvedValue(answer(201, { worker_id: 'w9', login_role: 'operator' }));
    await api.createWorker('inani-marbles', newWorkerBody(form, details, false, { email: 'nina@example.com', password: 'a-long-password' }));
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(url).toBe('/api/v1/factories/inani-marbles/workers');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Nina Sharma', login_role: 'operator', email: 'nina@example.com', password: 'a-long-password' });
  });

  it('the factory\'s accounts take the operator\'s role too: made with it, or changed to it', async () => {
    fetchWithSignal.mockImplementation(async () => answer(200, { user_id: 'u1', role: 'operator' }));
    await api.factoryCreateUser('inani-marbles', { username: 'nina', password: 'a-long-password', role: 'operator' });
    expect(JSON.parse(fetchWithSignal.mock.calls[0][1].body)).toMatchObject({ username: 'nina', role: 'operator' });
    await api.factoryUpdateUser('inani-marbles', 'u1', { role: 'operator' });
    expect(fetchWithSignal.mock.calls[1][0]).toBe('/api/v1/factories/inani-marbles/users/u1');
    expect(JSON.parse(fetchWithSignal.mock.calls[1][1].body)).toEqual({ role: 'operator' });
  });
});
