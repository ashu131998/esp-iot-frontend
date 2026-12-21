/**
 * The react-query keys of a factory's alerts data (re-exported by lib/alerts-queries.ts, which adds the windows):
 * their own file, free of date code, so the phone app (mobile/) keys its caches the same way.
 */

/** How far back the stop follow-up figures look. */
export const FOLLOW_UP_DAYS = 7;

export const alertsQueryKeys = {
  /** `maxDate`: the end of what this viewer may see (an ended subscription), else null. */
  machines: (factoryId: string, maxDate: string | null) => ['availability-factory-alerts', factoryId, maxDate] as const,
  settings: (factoryId: string) => ['alert-settings', factoryId] as const,
  testWorkers: (factoryId: string) => ['workers', factoryId, 'alert-test'] as const,
  downtimeReports: (factoryId: string) => ['downtime-reports', factoryId] as const,
  downtimeReasons: (factoryId: string) => ['downtime-reasons', factoryId] as const,
  stopFollowUp: (factoryId: string) => ['stop-follow-up', factoryId, FOLLOW_UP_DAYS] as const,
  /** Every follow-up figure of the factory, whatever its window (to refresh them all after a change). */
  stopFollowUpAll: (factoryId: string) => ['stop-follow-up', factoryId] as const,
  notifications: (factoryId: string) => ['notifications', factoryId] as const,
  filterLines: (factoryId: string) => ['factory-lines', factoryId] as const,
  filterMachines: (factoryId: string, lineFilter: string) => ['factory-machines', factoryId, lineFilter] as const,
};
