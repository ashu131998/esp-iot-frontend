import type { MyAlert } from '@/lib/alerts-app/types';

import { inboxRows } from '../lib/inbox-rows';

const alert = (id: string, at: string, extra: Partial<MyAlert> = {}): MyAlert => ({
  notification_id: id, factory_id: 'f1', factory_name: null, type: 'machine_down', title: id, severity: 'HIGH', message: '',
  machine_id: null, machine_name: null, payload: null, created_at: at, read_at: null, resolved_at: null, resolution: null, ...extra,
});
const asks = { payload: { kind: 'downtime_reason', options: [{ id: 'o1', label: 'Other' }] } };

describe('the inbox as one list', () => {
  it('puts the questions first, each with its day, then each day under its heading, newest first', () => {
    const rows = inboxRows([
      alert('a', '2026-12-20T05:00:00Z'),
      alert('q-old', '2026-12-19T05:00:00Z', asks),
      alert('b', '2026-12-21T05:00:00Z'),
      alert('c', '2026-12-21T06:00:00Z'),
    ]);
    expect(rows.map((r) => (r.kind === 'heading' ? `#${r.group}:${r.day ?? ''}:${r.count}` : r.key))).toEqual([
      '#answer::1', 'a:q-old', '#day:2026-12-21:2', 'a:c', 'a:b', '#day:2026-12-20:1', 'a:a',
    ]);
    const question = rows[1];
    expect(question.kind === 'alert' && question.day).toBe('2026-12-19');
    const underDay = rows[3];
    expect(underDay.kind === 'alert' && underDay.day).toBeNull();
  });

  it('marks the first and last row of each section (their card corners)', () => {
    const rows = inboxRows([alert('b', '2026-12-21T05:00:00Z'), alert('c', '2026-12-21T06:00:00Z'), alert('d', '2026-12-21T07:00:00Z')]);
    const flags = rows.filter((r) => r.kind === 'alert').map((r) => (r.kind === 'alert' ? `${r.first ? 'F' : '-'}${r.last ? 'L' : '-'}` : ''));
    expect(flags).toEqual(['F-', '--', '-L']);
  });

  it('lists an answered question under its day', () => {
    const rows = inboxRows([alert('q', '2026-12-21T05:00:00Z', { ...asks, resolved_at: '2026-12-21T05:05:00Z' })]);
    expect(rows.map((r) => r.key)).toEqual(['h:2026-12-21', 'a:q']);
  });

  it('is empty for no alerts', () => {
    expect(inboxRows([])).toEqual([]);
  });
});
