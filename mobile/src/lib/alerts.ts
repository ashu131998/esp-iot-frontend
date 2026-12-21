/**
 * The Alerts app's data on the phone, from the API straight (query-api me-routes.js, stop-summary): the inbox, one
 * alert, the answers, the camera, ringing hours, a test push, the Stop summary and a stop's reason. The website's own
 * rules and query keys (src/lib/alerts-app/model.ts and the rest), so the home screen's bell and the inbox share one
 * cache, and a word or a figure means the same here as there.
 */
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { ALERTS_QUERY_KEY, INBOX_REFRESH_MS, alertQueryKey, inboxPlant, inboxQueryKey, stopsTab, type StopsTab } from '@/lib/alerts-app/model';
import type { RingRules, RingRulesAnswer } from '@/lib/alerts-app/ring-rules';
import type { MyAlert, MyAlertsPage, ReplyResult, TestPushResult } from '@/lib/alerts-app/types';
import { canWriteFactoryDashboard } from '@/lib/internal-auth';
import type { LiveStart, LiveStatus } from '@/lib/live';
import type { StopSummary } from '@/lib/stop-summary';
import type { DowntimeReason, DowntimeReport } from '@/lib/types';

import FloorBeatNative from '../../modules/floorbeat-native';
import { alertFromPushes } from './alert-push';
import { api } from './api';
import { API_URL } from './config';
import { useFactory } from './queries';
import { useSession } from './session';

const ME = '/v1/me';
const enc = encodeURIComponent;

/** The calls the Alerts screens make (the website's alertsApi and the stop calls of its api, to the API straight). */
export const alertsCalls = {
  alerts: (plant: string | null, signal?: AbortSignal) =>
    api<MyAlertsPage>(`${ME}/alerts?limit=100${plant ? `&factory_id=${enc(plant)}` : ''}`, { signal }),
  alert: (id: string, signal?: AbortSignal) => api<MyAlert>(`${ME}/alerts/${enc(id)}`, { signal }),
  markRead: (id: string) => api<{ read_at: string }>(`${ME}/alerts/${enc(id)}/read`, { method: 'POST' }),
  /** Marks the unread alerts read: every plant's, or one plant's. */
  markAllRead: (plant: string | null) =>
    api<{ read: number }>(`${ME}/alerts/read-all${plant ? `?factory_id=${enc(plant)}` : ''}`, { method: 'POST' }),
  reply: (id: string, optionId: string) => api<ReplyResult>(`${ME}/alerts/${enc(id)}/reply`, { method: 'POST', body: { option_id: optionId } }),
  startLive: (id: string) => api<LiveStart>(`${ME}/alerts/${enc(id)}/live`, { method: 'POST', body: {} }),
  liveStatus: (id: string, signal?: AbortSignal) => api<LiveStatus>(`${ME}/alerts/${enc(id)}/live`, { signal }),
  ringRules: (signal?: AbortSignal) => api<RingRulesAnswer>(`${ME}/ring-rules`, { signal }),
  saveRingRules: (rules: RingRules) => api<RingRulesAnswer>(`${ME}/ring-rules`, { method: 'PUT', body: rules }),
  testPush: () => api<TestPushResult>(`${ME}/push/test`, { method: 'POST' }),
  stopSummary: (factoryId: string, day: string, limit: number, signal?: AbortSignal) =>
    api<StopSummary>(`/v1/factories/${enc(factoryId)}/stop-summary?day=${enc(day)}&limit=${limit}`, { signal }),
  downtimeReasons: (factoryId: string, signal?: AbortSignal) =>
    api<{ reasons: DowntimeReason[] }>(`/v1/factories/${enc(factoryId)}/downtime-reasons`, { signal }),
  setDowntimeReason: (factoryId: string, reportId: string, reasonCode: string) =>
    api<DowntimeReport>(`/v1/factories/${enc(factoryId)}/downtime-reports/${enc(reportId)}`, { method: 'PUT', body: { reason_code: reasonCode } }),
  setDowntimeFixed: (factoryId: string, reportId: string) =>
    api<DowntimeReport>(`/v1/factories/${enc(factoryId)}/downtime-reports/${enc(reportId)}/fixed`, { method: 'PUT', body: { fixed: true } }),
};

/** The picture sent with a camera alert (behind the session: the request carries the access token). */
export const alertPictureUri = (id: string) => `${API_URL}${ME}/alerts/${enc(id)}/picture`;

/** Which plant's alerts the inbox shows (model.ts inboxPlant): a company's admin, the plant the session is at. */
export function useInboxPlant(): string | null {
  const s = useSession();
  return s.status === 'in' ? inboxPlant(s.user, true) : null;
}

/** Whether the person can change the factory (its admins): the Stop summary, a stop's reason, Mark fixed. */
export function useCanWriteFactory(): boolean {
  const s = useSession();
  return s.status === 'in' && canWriteFactoryDashboard(s.user);
}

/**
 * The inbox: shared with the home screen's bell (the same key for everyone but a company's admin inside a plant),
 * asked for again every INBOX_REFRESH_MS while a screen of it shows, when the app comes back, and when a push comes
 * (app/(app)/_layout.tsx).
 */
export function useInbox() {
  const plant = useInboxPlant();
  const focused = useIsFocused();
  return useQuery({
    queryKey: inboxQueryKey(plant),
    queryFn: ({ signal }) => alertsCalls.alerts(plant, signal),
    refetchInterval: focused ? INBOX_REFRESH_MS : false,
    refetchOnReconnect: true,
  });
}

/** For how long a plant's alerts fetched ahead count as fresh (the inbox then draws them without asking first). */
const AHEAD_FRESH_MS = 15_000;

/**
 * A plant's inbox fetched ahead, while the app's session moves to that plant (components/plants.tsx): the API gives a
 * person their alerts of any plant whichever plant the session is at, so the inbox opens drawn instead of under a
 * second skeleton. Under the key the inbox will use there (a company's admin: the plant's own). Never throws.
 */
export function inboxAhead(queryClient: QueryClient, user: { company_id?: string | null } | null, plantId: string): Promise<void> {
  const plant = inboxPlant({ company_id: user?.company_id, factory_id: plantId }, true);
  return queryClient.prefetchQuery({
    queryKey: inboxQueryKey(plant),
    queryFn: ({ signal }) => alertsCalls.alerts(plant, signal),
    staleTime: AHEAD_FRESH_MS,
  });
}

/** The alert `id` as the phone has it already: from the inbox's list, else from its push. */
function heldAlert(queryClient: ReturnType<typeof useQueryClient>, plant: string | null, id: string): MyAlert | undefined {
  for (const key of [inboxQueryKey(plant), ALERTS_QUERY_KEY]) {
    const found = queryClient.getQueryData<MyAlertsPage>(key)?.items.find((a) => a.notification_id === id);
    if (found) return found;
  }
  try {
    return alertFromPushes(FloorBeatNative.recentPushes(), id) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * One alert: drawn at once from what the phone holds (opened from the inbox: its row; from a notification: its push),
 * then checked with the server.
 */
export function useAlert(id: string) {
  const queryClient = useQueryClient();
  const plant = useInboxPlant();
  return useQuery({
    queryKey: alertQueryKey(id),
    queryFn: ({ signal }) => alertsCalls.alert(id, signal),
    retry: false,
    initialData: () => heldAlert(queryClient, plant, id),
    initialDataUpdatedAt: 0,
    staleTime: 0,
  });
}

/** The alerts this app has already told the server were read (once per alert while the app runs). */
export const readSent = new Set<string>();

/**
 * The Stop summary tab for the person at a plant (model.ts stopsTab): the factory's admins, while its downtime section
 * is on. `plantId`: the plant to say it for (the cover while that plant is opened); the session's own without one.
 */
export function useStopsTab(plantId?: string | null): StopsTab {
  const s = useSession();
  const canWrite = s.status === 'in' && canWriteFactoryDashboard(s.user);
  const factoryId = plantId ?? (s.status === 'in' ? s.user.factory_id : null);
  const factory = useFactory(canWrite ? factoryId : null);
  return stopsTab(canWrite, factoryId, factory.data);
}
