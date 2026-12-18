'use client';

import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useCallback } from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { displayOf, isShown, pageOn } from '@/lib/display';

import { alertsApi } from './api';
import { ALERTS_QUERY_KEY, PLANTS_QUERY_KEY, appBase } from './model';

/**
 * The inbox: refreshed when a push arrives (shell.tsx), when the app comes to the front, and every
 * 20 seconds while it is on screen, so a push whose word to the page went missing still shows soon.
 */
export const INBOX_REFRESH_MS = 20_000;

export function useMyAlerts() {
  return useQuery({
    queryKey: ALERTS_QUERY_KEY,
    queryFn: ({ signal }) => alertsApi.alerts({ limit: 100 }, signal),
    refetchInterval: INBOX_REFRESH_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

/** A link inside the app: plain on alerts.floorbeat.in, under /alerts-app when opened there (model.ts appBase). */
export function useAppHref(): (path: string) => string {
  const base = appBase(usePathname());
  return useCallback((path: string) => `${base}${path === '/' && base ? '' : path}` || '/', [base]);
}

/** The factory this person is at (a company's admin: the plant the session is at), once known. */
export function useCurrentFactoryId(): string | null {
  const { user } = useAuth();
  const plants = useQuery({
    queryKey: PLANTS_QUERY_KEY,
    queryFn: ({ signal }) => alertsApi.plants(signal),
    staleTime: 5 * 60_000,
  });
  return plants.data?.current ?? user?.factory_id ?? null;
}

/** The factory's pages and switches (what our staff switched off for it stays off here too). */
export function useAppFactory(factoryId: string | null) {
  return useQuery({
    queryKey: ['alerts-app-factory', factoryId],
    queryFn: ({ signal }) => api.factory(factoryId as string, { signal }),
    staleTime: 5 * 60_000,
    enabled: Boolean(factoryId),
  });
}

/**
 * The Stop summary tab: for the factory's admins (who had its stops under Settings before), unless our staff
 * switched the Alerts page or its downtime section off for the factory (display `alerts`, `alerts.downtime`).
 * `show` is true for an admin from the first draw (the tab never pops in); it goes only once the factory's
 * switches are here and say no.
 */
export function useStopsTab(): { factoryId: string | null; show: boolean; allowed: boolean | null } {
  const { canWriteFactory } = useAuth();
  const factoryId = useCurrentFactoryId();
  const factory = useAppFactory(canWriteFactory ? factoryId : null);
  if (!canWriteFactory || !factoryId) return { factoryId, show: false, allowed: canWriteFactory ? null : false };
  if (!factory.data) return { factoryId, show: true, allowed: null };
  const display = displayOf(factory.data);
  const allowed = pageOn(display, 'alerts') && isShown(display, 'alerts.downtime');
  return { factoryId, show: allowed, allowed };
}
