/**
 * The data the app's own screens share, asked of the API straight, with the website's query keys (so a figure means
 * the same here as there). Every answer is kept on the phone (lib/query.ts): a screen draws what it showed last at once.
 */
import { useQuery } from '@tanstack/react-query';

import { ALERTS_QUERY_KEY } from '@/lib/alerts-app/model';
import type { MyAlertsPage, Plant } from '@/lib/alerts-app/types';
import type { Factory } from '@/lib/types';

import { api } from './api';
import { API_URL } from './config';
import { useSession } from './session';

/** The plant this session is at (the person's own factory, or the plant a company's admin picked). */
export function useSessionPlant(): string | null {
  const s = useSession();
  return s.status === 'in' ? s.user.factory_id : null;
}

export const factoryKey = (factoryId: string) => ['factory', factoryId] as const;

export function useFactory(factoryId: string | null) {
  return useQuery({
    queryKey: factoryKey(factoryId ?? ''),
    queryFn: ({ signal }) => api<Factory>(`/v1/factories/${encodeURIComponent(factoryId ?? '')}`, { signal }),
    enabled: Boolean(factoryId),
    staleTime: 60_000,
  });
}

export const PLANTS_KEY = ['auth-plants'] as const;

/** The plants this account can be at (a company's admin: every plant of the company). */
export function usePlants() {
  return useQuery({
    queryKey: PLANTS_KEY,
    queryFn: ({ signal }) => api<{ plants: Plant[]; current: string | null }>('/v1/auth/plants', { signal }),
    staleTime: 5 * 60_000,
  });
}

/** How often the person's alerts are asked for again while a screen shows them (the website's HOME_REFRESH_MS / INBOX_REFRESH_MS). */
export const HOME_REFRESH_MS = 60_000;

/** The person's alerts (the inbox's, every plant's): the bell's count on the home screen. */
export function useMyAlerts(refetchInterval: number | false = HOME_REFRESH_MS) {
  return useQuery({
    queryKey: ALERTS_QUERY_KEY,
    queryFn: ({ signal }) => api<MyAlertsPage>('/v1/me/alerts?limit=100', { signal }),
    refetchInterval,
    retry: 1,
  });
}

/** A factory's logo (set by our staff), from the API's public address; each version cached for good. */
export function logoUri(factoryId: string, branding: Factory['branding'] | null | undefined): string | null {
  const version = (branding as { logo_version?: number | string } | null | undefined)?.logo_version;
  if (!version) return null;
  return `${API_URL}/v1/public/factories/${encodeURIComponent(factoryId)}/logo?v=${encodeURIComponent(String(version))}`;
}
