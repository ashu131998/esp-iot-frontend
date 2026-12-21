/**
 * The days the Stop summary's "Pick a day" offers on a phone: the days before yesterday, newest first, one tap each
 * (today and yesterday have their own buttons; no day after today). Pure: __tests__/alerts-stop-days.test.ts.
 */
import { shiftDay } from '@/lib/stop-summary';

/** How far back the list goes. */
export const PICK_DAYS = 120;

export function pickableDays(today: string, count: number = PICK_DAYS): string[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => shiftDay(today, -(i + 2)));
}
