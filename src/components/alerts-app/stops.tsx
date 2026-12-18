'use client';

import { StopSummaryScreen, StopSummarySkeleton } from '@/components/alerts/stop-summary';
import { useStopsTab } from '@/lib/alerts-app/queries';
import { useT } from '@/lib/i18n/context';

/**
 * The Stop summary tab (components/alerts/stop-summary.tsx) for the factory the person is at. It is the factory's
 * admins' (the stops were under their Settings before, 2026-12-18), while the factory's downtime section is on;
 * anyone else opening its address is told it is not theirs.
 */
export function AlertsStops() {
  const { t } = useT();
  const { factoryId, allowed } = useStopsTab();
  if (allowed === false) {
    return (
      <div className="rounded-2xl bg-white px-5 py-8 text-center shadow-sm ring-1 ring-gray-100">
        <p className="font-medium text-foreground">{t('The Stop summary is not available for this account.')}</p>
      </div>
    );
  }
  if (!factoryId) return <StopSummarySkeleton />;
  return <StopSummaryScreen factoryId={factoryId} />;
}
