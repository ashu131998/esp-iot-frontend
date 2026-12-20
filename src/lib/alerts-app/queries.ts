'use client';

import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useCallback } from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { displayOf, isShown, pageOn } from '@/lib/display';

import { alertsApi } from './api';
import { appBase, inboxPlant, inboxQueryKey } from './model';

/**
 * The inbox: refreshed when a push arrives (shell.tsx), when the app comes to the front, and every
 * 20 seconds while it is on screen, so a push whose word to the page went missing still shows soon.
 */
export const INBOX_REFRESH_MS = 20_000;

/** The plant the inbox is for (model.ts inboxPlant): a company's admin inside the FloorBeat app; else none. */
export function useInboxPlant(): string | null {
  const { user } = useAuth();
  return inboxPlant(user, appBase(usePathname()) === '/inbox');
}

export function useMyAlerts() {
  const plant = useInboxPlant();
  return useQuery({
    queryKey: inboxQueryKey(plant),
    queryFn: ({ signal }) => alertsApi.alerts({ limit: 100, plant }, signal),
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
  const { user, canWriteFactory } = useAuth();
  // the factory the session is at (a company's admin: the plant they are at now)
  const factoryId = user?.factory_id ?? null;
  const factory = useAppFactory(canWriteFactory ? factoryId : null);
  if (!canWriteFactory || !factoryId) return { factoryId, show: false, allowed: canWriteFactory ? null : false };
  if (!factory.data) return { factoryId, show: true, allowed: null };
  const display = displayOf(factory.data);
  const allowed = pageOn(display, 'alerts') && isShown(display, 'alerts.downtime');
  return { factoryId, show: allowed, allowed };
}
