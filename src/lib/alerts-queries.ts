/**
 * The factory Alerts page's react-query keys, windows and page sizes, shared by the page (which
 * fetches them all on the server, so the page arrives whole instead of four sections popping in
 * one after another) and the sections (which read and refresh them in the browser). One place, so
 * the two cannot drift: the machine section's key once differed by its last part, and the browser
 * fetched everything again behind a skeleton that then jumped (measured 2026-11-24: layout shift 0.78).
 */
import { FOLLOW_UP_DAYS, alertsQueryKeys } from '@/lib/alerts-query-keys';
import { dashboardNow } from '@/lib/date-range';

export { FOLLOW_UP_DAYS, alertsQueryKeys };

/** How many stops the "Recent stops" list shows. */
export const DOWNTIME_REPORTS_LIMIT = 15;
/** How many entries the notification history shows. */
export const NOTIFICATIONS_LIMIT = 30;
/** The lines the filter offers (one request, as the other pages'). */
export const FILTER_LINES_LIMIT = 200;
/** The workers a test alert can be sent to. */
export const TEST_WORKERS_LIMIT = 200;

const DAY_MS = 86_400_000;

/** The machine section's window: the last 24 hours, ending at the end of what this viewer may see. */
export function alertsMachinesWindow(maxDate: string | null): { from: string; to: string } {
  const end = dashboardNow(maxDate);
  return { from: new Date(end.getTime() - DAY_MS).toISOString(), to: end.toISOString() };
}

/** The follow-up figures' window: the last FOLLOW_UP_DAYS days up to `now`. */
export function stopFollowUpWindow(now: Date = new Date()): { from: string; to: string } {
  return { from: new Date(now.getTime() - FOLLOW_UP_DAYS * DAY_MS).toISOString(), to: now.toISOString() };
}
