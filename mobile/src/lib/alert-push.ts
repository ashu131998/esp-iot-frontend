/**
 * An alert as its push brought it, so a tapped notification draws its alert at once, before the server answers
 * (the phone keeps the last pushes: FloorBeatNative.recentPushes, query-api notify/fcm.js fcmData: every value a
 * string, the facts in `view` as JSON, plus received_at in ms). The server's own copy replaces it a moment later; until
 * then it offers no answers (those come with the alert itself). Pure: __tests__/alerts-push.test.ts.
 */
import type { MyAlert } from '@/lib/alerts-app/types';

/** One push as the phone kept it. */
export type KeptPush = Record<string, unknown>;

/** The kept pushes, newest first; nothing for anything unreadable. */
export function parsePushes(json: string | null | undefined): KeptPush[] {
  if (!json) return [];
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) ? list.filter((p): p is KeptPush => Boolean(p) && typeof p === 'object') : [];
  } catch {
    return [];
  }
}

const str = (v: unknown): string => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v));

function viewOf(push: KeptPush): Record<string, unknown> | null {
  const raw = push.view;
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The alert a push stands for; null when it names none. */
export function alertFromPush(push: KeptPush, now: number = Date.now()): MyAlert | null {
  const id = str(push.notification_id);
  if (!id) return null;
  const view = viewOf(push);
  const received = typeof push.received_at === 'number' && Number.isFinite(push.received_at) ? push.received_at : now;
  const at = typeof view?.at === 'string' && !Number.isNaN(Date.parse(view.at)) ? view.at : new Date(received).toISOString();
  return {
    notification_id: id,
    factory_id: str(push.factory_id),
    factory_name: null,
    type: str(push.type) || str(view?.kind),
    title: str(push.title) || null,
    severity: str(push.severity) || null,
    message: str(push.body),
    machine_id: null,
    machine_name: typeof view?.machine === 'string' && view.machine ? view.machine : null,
    payload: view ? { view } : null,
    created_at: at,
    read_at: null,
    resolved_at: null,
    resolution: null,
  };
}

/** The alert `id` from the kept pushes, if one of them is it. */
export function alertFromPushes(json: string | null | undefined, id: string, now: number = Date.now()): MyAlert | null {
  const push = parsePushes(json).find((p) => str(p.notification_id) === id);
  return push ? alertFromPush(push, now) : null;
}
