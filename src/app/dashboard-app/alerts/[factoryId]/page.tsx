import { HydrationBoundary } from '@tanstack/react-query';

import { NotificationFeed } from '@/components/alerts/notification-feed';
import { isShown } from '@/lib/display';
import { factoryFeedAhead } from '@/lib/server/factory-alerts-ahead';
import { requireFactoryPage } from '@/lib/server/page-guard';

export const dynamic = 'force-dynamic';

/** Our staff's Alerts app, its first tab: the factory's alerts as they were sent (they have no inbox of their own). */
export default async function StaffAlertsPage({ params }: { params: Promise<{ factoryId: string }> }) {
  const { factoryId } = await params;
  const display = await requireFactoryPage(factoryId, 'alerts');
  if (!isShown(display, 'alerts.feed')) {
    return <p className="text-sm text-muted">The alerts sent are switched off for this factory (Pages &amp; branding).</p>;
  }
  return (
    <HydrationBoundary state={await factoryFeedAhead(factoryId)}>
      <NotificationFeed factoryId={factoryId} />
    </HydrationBoundary>
  );
}
