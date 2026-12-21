/**
 * The figures of an app's Overall page, plant by plant, asked of the API straight with the website's query keys and
 * rules (src/components/dashboard-app/plants-screen.tsx): the dashboard's machines now and each plant's own shift's
 * availability; the person's alerts by plant; the stock by unit; who is in at each plant. Each answer is kept on the
 * phone, so the page draws at once next time, then asks again every minute (OVERALL_REFRESH_MS).
 */
import { useQueries, useQuery } from '@tanstack/react-query';

import { attendanceKeys, retryAttendance, type AttendanceToday } from '@/lib/attendance';
import { retryImsCall } from '@/lib/ims/retry';
import type { ApiStock } from '@/lib/ims/types';
import { OVERALL_REFRESH_MS, type AppPlant } from '@/lib/plants';
import { currentShiftWindow } from '@/lib/shifts';
import type { AvailabilityResponse } from '@/lib/types';

import { api } from './api';

const id = (factoryId: string) => encodeURIComponent(factoryId);

/** A plant's availability over a window (the website's api.availability: ?from=…&to=…, ISO times). */
export function availabilityPath(factoryId: string, from: Date, to: Date): string {
  return `/v1/factories/${id(factoryId)}/metrics/availability?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;
}

/** A plant's stock, its totals only (the website's imsApi.stock with limit=1). */
export function stockTotalsPath(factoryId: string): string {
  return `/v1/factories/${id(factoryId)}/ims/stock?limit=1`;
}

/** A plant's attendance today (the website's api.attendanceToday). */
export function attendanceTodayPath(factoryId: string): string {
  return `/v1/factories/${id(factoryId)}/attendance/today`;
}

/** The person's alerts counted plant by plant (the website's alertsApi.byPlant). */
export const ALERTS_BY_PLANT_PATH = '/v1/me/alerts/plants';

export type AlertsByPlant = { plants: Array<{ factory_id: string; name: string | null; unread: number; last_24h: number }> };

/** Every plant's machines over its own shift now (plants can work different shifts). */
export function useDashboardOverall(plants: readonly AppPlant[]) {
  return useQueries({
    queries: plants.map((p) => ({
      queryKey: ['overall-dashboard', p.factory_id],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const now = new Date();
        const shift = currentShiftWindow(p.shifts, now);
        return (await api<AvailabilityResponse>(availabilityPath(p.factory_id, shift.from, now), { signal })).machines;
      },
      refetchInterval: OVERALL_REFRESH_MS,
      retry: 1,
    })),
  });
}

export function useAlertsOverall() {
  return useQuery({
    queryKey: ['overall-alerts'],
    queryFn: ({ signal }) => api<AlertsByPlant>(ALERTS_BY_PLANT_PATH, { signal }),
    refetchInterval: OVERALL_REFRESH_MS,
    retry: 1,
  });
}

export function useStockOverall(plants: readonly AppPlant[]) {
  return useQueries({
    queries: plants.map((p) => ({
      queryKey: ['overall-stock', p.factory_id],
      queryFn: async ({ signal }: { signal: AbortSignal }) => (await api<ApiStock>(stockTotalsPath(p.factory_id), { signal })).totals.by_unit,
      refetchInterval: OVERALL_REFRESH_MS,
      retry: retryImsCall,
    })),
  });
}

export function useTeamOverall(plants: readonly AppPlant[]) {
  return useQueries({
    queries: plants.map((p) => ({
      queryKey: attendanceKeys.today(p.factory_id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api<AttendanceToday>(attendanceTodayPath(p.factory_id), { signal }),
      refetchInterval: OVERALL_REFRESH_MS,
      retry: retryAttendance,
    })),
  });
}
