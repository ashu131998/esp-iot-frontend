import { HydrationBoundary } from '@tanstack/react-query';

import { MobileSettingsCard } from '@/components/alerts/mobile-settings-card';
import { isShown } from '@/lib/display';
import { factorySettingsAhead } from '@/lib/server/factory-alerts-ahead';
import { requireFactoryPage } from '@/lib/server/page-guard';

export const dynamic = 'force-dynamic';

/**
 * Our staff's Alerts app, its Settings tab: who gets push alerts and how (the Alerts switch `alerts.mobile`). The
 * factory's stops are the Stop summary tab (the owner, 2026-12-18: "remove recent stops from setting in alert app").
 */
export default async function StaffAlertSettingsPage({ params }: { params: Promise<{ factoryId: string }> }) {
  const { factoryId } = await params;
  const display = await requireFactoryPage(factoryId, 'alerts');
  if (!isShown(display, 'alerts.mobile')) {
    return <p className="text-sm text-muted">No alert settings are switched on for this factory (Pages &amp; branding).</p>;
  }
  return (
    <HydrationBoundary state={await factorySettingsAhead(factoryId, { mobile: true, downtime: false })}>
      <MobileSettingsCard factoryId={factoryId} />
    </HydrationBoundary>
  );
}
