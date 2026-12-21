import { alertFromPush, alertFromPushes, parsePushes } from '../lib/alert-push';

const push = {
  notification_id: 'ntf-1',
  title: 'Loom 3 is DOWN',
  body: 'Loom 3 stopped at 10:00',
  severity: 'HIGH',
  type: 'machine_down',
  factory_id: 'factory-01',
  url: '/alerts/ntf-1',
  asks: '1',
  view: JSON.stringify({ kind: 'machine_down', machine: 'Loom 3', at: '2026-12-21T04:30:00Z' }),
  received_at: 1_766_291_400_000,
};

describe('an alert from its push', () => {
  it('draws the alert from what the push brought', () => {
    const alert = alertFromPush(push)!;
    expect(alert).toMatchObject({
      notification_id: 'ntf-1', title: 'Loom 3 is DOWN', message: 'Loom 3 stopped at 10:00', severity: 'HIGH', type: 'machine_down',
      factory_id: 'factory-01', machine_name: 'Loom 3', created_at: '2026-12-21T04:30:00Z', read_at: null, resolved_at: null,
    });
    expect(alert.payload?.view).toEqual({ kind: 'machine_down', machine: 'Loom 3', at: '2026-12-21T04:30:00Z' });
  });

  it('falls back to when it came, and to the facts kind, and copes with no facts', () => {
    const alert = alertFromPush({ notification_id: 'ntf-2', received_at: 1_766_291_400_000, view: '{"kind":"camera_truck"}' })!;
    expect(alert.created_at).toBe(new Date(1_766_291_400_000).toISOString());
    expect(alert.type).toBe('camera_truck');
    expect(alert.title).toBeNull();
    const bare = alertFromPush({ notification_id: 'ntf-3', view: 'not json' }, 1_000)!;
    expect(bare.payload).toBeNull();
    expect(bare.created_at).toBe(new Date(1_000).toISOString());
  });

  it('names no alert without an id', () => {
    expect(alertFromPush({ title: 'x' })).toBeNull();
  });

  it('finds the alert among the kept pushes, and survives anything unreadable', () => {
    const json = JSON.stringify([{ notification_id: 'ntf-9' }, push]);
    expect(alertFromPushes(json, 'ntf-1')?.title).toBe('Loom 3 is DOWN');
    expect(alertFromPushes(json, 'ntf-404')).toBeNull();
    expect(parsePushes('nope')).toEqual([]);
    expect(parsePushes('{"a":1}')).toEqual([]);
    expect(parsePushes(null)).toEqual([]);
    expect(parsePushes('[1, null, {"notification_id":"x"}]')).toEqual([{ notification_id: 'x' }]);
  });
});
