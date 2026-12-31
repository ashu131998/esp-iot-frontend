/**
 * The Scheduling page by the factory's own shifts (31 December 2026: it said 06:00 - 18:00 and gave tasks those hours at a
 * factory whose day runs from eight to eight), rendered with sample data (server render).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { FactoryRefsProvider } from '@/lib/factory-refs-context';
import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';
import { DEFAULT_SHIFTS, shiftClock, shiftsOf } from '@/lib/shifts';
import type { Shift, WorkerSchedule } from '@/lib/types';

vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ canWriteFactory: true }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/scheduling' }));
const { SchedulingPanel } = await import('@/components/factory/scheduling-panel');
const { newSchedule, withShift } = await import('@/components/factory/schedule-form');

const shift = (shift_id: string, name: string, start_hour: number, hours: number): Shift => {
  const end_hour = (start_hour + hours) % 24, at = (h: number) => `${String(h).padStart(2, '0')}:00`;
  return { shift_id, name, start_hour, end_hour, duration_hours: hours, label: `${at(start_hour)} – ${at(end_hour)}` };
};
const INANI = [shift('A', 'Day Shift', 8, 12), shift('B', 'Night Shift', 20, 12)];
const THREE = [shift('A', 'Morning', 6, 8), shift('B', 'Afternoon', 14, 8), shift('C', 'Night Shift', 22, 8)];
const task = (n: number, shift_id: string, status = 'scheduled'): WorkerSchedule => ({
  schedule_id: `s-${n}`, factory_id: 'inani', worker_id: 'ravi', worker_name: 'Ravi', worker_role: null, task: 'Operate machines', shift_id, schedule_date: '2026-12-31',
  start_time: null, end_time: null, machine_ids: [], config_profile_id: null, config_profile_name: null, notes: '', status, created_at: '2026-12-30T00:00:00Z', updated_at: '2026-12-30T00:00:00Z',
});
const page = (shifts: Shift[], schedules: WorkerSchedule[], messages: Record<string, string> | null = null) => renderToString(
  <QueryClientProvider client={new QueryClient()}>
    <LocaleProvider locale={messages ? 'hi' : 'en'} messages={messages}>
      <FactoryRefsProvider value={{ machines: [], lines: [], minDate: null, maxDate: null, shifts, display: {} }}>
        <SchedulingPanel factoryId="inani" workers={[]} machines={[]} lines={[]} profiles={[]} schedules={schedules} />
      </FactoryRefsProvider>
    </LocaleProvider>
  </QueryClientProvider>,
).replaceAll('<!-- -->', '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

describe('the page', () => {
  it('each shift of the factory, with its own hours, and how many are on it', () => {
    const text = page(INANI, [task(1, 'A'), task(2, 'A'), task(3, 'B'), task(4, 'B', 'completed')]);
    expect(text).toContain('Day Shift 2 08:00 – 20:00');
    expect(text).toContain('Night Shift 1 20:00 – 08:00');   // the finished one is no longer open
    expect(text).not.toContain('06:00');
  });

  it('three shifts: three, and a task says the name its shift has here', () => {
    const text = page(THREE, [task(1, 'B')]);
    for (const one of ['Morning 0 06:00 – 14:00', 'Afternoon 1 14:00 – 22:00', 'Night Shift 0 22:00 – 06:00']) expect(text).toContain(one);
    expect(text).toMatch(/Operate machines Afternoon/);
  });

  it('in Hindi; and a factory with none of its own has the usual two', () => {
    expect(page(INANI, [], hi)).toContain(`${hi['Day Shift']} 0 08:00 – 20:00`);
    expect(page([], [])).toContain('Day Shift 0 06:00 – 18:00');
  });
});

describe('a new task', () => {
  it('starts and ends when the factory\'s shift does', () => {
    expect(newSchedule('ravi', INANI, '2026-12-31')).toMatchObject({ worker_id: 'ravi', shift_id: 'A', schedule_date: '2026-12-31', start_time: '08:00', end_time: '20:00' });
    expect(withShift(newSchedule('ravi', INANI, '2026-12-31'), 'B', INANI)).toMatchObject({ shift_id: 'B', start_time: '20:00', end_time: '08:00' });
  });

  it('a shift the factory does not have keeps the hours that were typed', () => {
    expect(withShift({ shift_id: 'A', start_time: '09:15', end_time: '17:45' }, 'Z', INANI)).toEqual({ shift_id: 'Z', start_time: '09:15', end_time: '17:45' });
  });
});

describe('the pieces', () => {
  it('a shift\'s hours as time fields take them; midnight is 00:00', () => {
    expect(INANI.map(shiftClock)).toEqual([{ start: '08:00', end: '20:00' }, { start: '20:00', end: '08:00' }]);
    expect(shiftClock({ start_hour: 16, end_hour: 24 })).toEqual({ start: '16:00', end: '00:00' });
  });

  it('the factory\'s own shifts, else the usual two', () => {
    expect(shiftsOf(INANI)).toBe(INANI);
    for (const none of [[], null, undefined]) expect(shiftsOf(none)).toBe(DEFAULT_SHIFTS);
  });
});
