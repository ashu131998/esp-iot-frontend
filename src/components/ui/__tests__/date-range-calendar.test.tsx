/**
 * The two months of the date picker, side by side: this one, and the next ("To"). In December the next one is of next year
 * (31 December 2026: it said "January 2026" over January 2027's days).
 */
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MonthCalendar } from '@/components/ui/date-range-calendar';
import { LocaleProvider } from '@/lib/i18n/context';

const show = (month: Date, more: { minDate?: Date; maxDate?: Date } = {}) => {
  const html = renderToString(
    <LocaleProvider locale="en" messages={null}>
      <MonthCalendar label="To" month={month} onMonthChange={() => {}} rangeStart={null} rangeEnd={null} hoverDate={null} onDayClick={() => {}} onDayHover={() => {}} minDate={new Date(2026, 11, 7)} {...more} />
    </LocaleProvider>,
  );
  const select = (name: string) => new RegExp(`<select aria-label="${name}"[^>]*>([\\s\\S]*?)</select>`).exec(html)?.[1] ?? '';
  const chosen = (name: string) => /<option value="[^"]*" selected="">([^<]*)</.exec(select(name))?.[1] ?? null;
  const off = (name: string) => new RegExp(`<button[^>]*aria-label="${name}"[^>]*disabled=""`).test(html);
  return { said: `${chosen('Month')} ${chosen('Year')}`, years: [...select('Year').matchAll(/<option value="(\d+)"/g)].map((m) => Number(m[1])), forward: !off('Next month') };
};

describe('the month over the days', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 31, 11)); });
  afterEach(() => { vi.useRealTimers(); });

  it('in December the month after it is next year\'s', () => {
    expect(show(new Date(2026, 11, 1))).toEqual({ said: 'December 2026', years: [2026], forward: false });
    expect(show(new Date(2027, 0, 1))).toEqual({ said: 'January 2027', years: [2026, 2027], forward: false });   // and there is no going on into the future
  });

  it('in any other month nothing changes: a past one can go on to the next', () => {
    vi.setSystemTime(new Date(2027, 2, 10));
    expect(show(new Date(2027, 1, 1))).toEqual({ said: 'February 2027', years: [2026, 2027], forward: true });
    expect(show(new Date(2027, 2, 1)).forward).toBe(false);
    expect(show(new Date(2027, 3, 1))).toMatchObject({ said: 'April 2027', forward: false });
  });

  it('a factory whose data ends stops at that month', () => {
    vi.setSystemTime(new Date(2027, 2, 10));
    expect(show(new Date(2027, 0, 1), { maxDate: new Date(2027, 0, 20) }).forward).toBe(false);
    expect(show(new Date(2026, 11, 1), { maxDate: new Date(2027, 0, 20) }).forward).toBe(true);
  });
});
