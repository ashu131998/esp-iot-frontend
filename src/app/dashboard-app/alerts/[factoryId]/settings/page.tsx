import { HydrationBoundary } from '@tanstack/react-query';

import { DowntimeReportsCard } from '@/components/alerts/downtime-reports-card';
import { MobileSettingsCard } from '@/components/alerts/mobile-settings-card';
import { isShown } from '@/lib/display';
import { factorySettingsAhead } from '@/lib/server/factory-alerts-ahead';
import { requireFactoryPage } from '@/lib/server/page-guard';

export const dynamic = 'force-dynamic';

/** Our staff's Alerts app, its Settings tab: who gets push alerts and how, and the downtime reasons (the Alerts switches). */
export default async function StaffAlertSettingsPage({ params }: { params: Promise<{ factoryId: string }> }) {
  const { factoryId } = await params;
  const display = await requireFactoryPage(factoryId, 'alerts');
  const mobile = isShown(display, 'alerts.mobile');
  const downtime = isShown(display, 'alerts.downtime');
  if (!mobile && !downtime) {
    return <p className="text-sm text-muted">No alert settings are switched on for this factory (Pages &amp; branding).</p>;
  }
  return (
    <HydrationBoundary state={await factorySettingsAhead(factoryId, { mobile, downtime })}>
      {mobile && <MobileSettingsCard factoryId={factoryId} />}
      {downtime && <DowntimeReportsCard factoryId={factoryId} />}
    </HydrationBoundary>
  );
}
