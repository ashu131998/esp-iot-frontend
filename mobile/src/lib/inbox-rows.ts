/**
 * The inbox as one list, for a fast scrolling list (FlashList): the website's sections (src/components/alerts-app/inbox.tsx,
 * lib/alerts-app/model.ts groupAlerts): "Needs your answer" first, each row with its own day (those mix days: the owner,
 * 2026-12-21, "i need date also, not just time"), then each day under its own heading, its rows with their time alone.
 * Pure: __tests__/alerts-inbox-rows.test.ts.
 */
import { dayKeyOf, groupAlerts } from '@/lib/alerts-app/model';
import type { MyAlert } from '@/lib/alerts-app/types';

export type InboxRow =
  | { kind: 'heading'; key: string; group: 'answer' | 'day'; day: string | null; count: number }
  | { kind: 'alert'; key: string; alert: MyAlert; day: string | null; first: boolean; last: boolean };

export function inboxRows(items: MyAlert[]): InboxRow[] {
  const groups = groupAlerts(items);
  const rows: InboxRow[] = [];
  if (groups.needsAnswer.length > 0) {
    rows.push({ kind: 'heading', key: 'h:answer', group: 'answer', day: null, count: groups.needsAnswer.length });
    groups.needsAnswer.forEach((alert, i, all) => {
      rows.push({ kind: 'alert', key: `a:${alert.notification_id}`, alert, day: dayKeyOf(alert.created_at), first: i === 0, last: i === all.length - 1 });
    });
  }
  for (const group of groups.days) {
    rows.push({ kind: 'heading', key: `h:${group.key}`, group: 'day', day: group.key, count: group.items.length });
    group.items.forEach((alert, i, all) => {
      rows.push({ kind: 'alert', key: `a:${alert.notification_id}`, alert, day: null, first: i === 0, last: i === all.length - 1 });
    });
  }
  return rows;
}
