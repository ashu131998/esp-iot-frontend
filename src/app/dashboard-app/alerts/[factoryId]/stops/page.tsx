import { StopSummaryScreen } from '@/components/alerts/stop-summary';
import { isShown } from '@/lib/display';
import { requireFactoryPage } from '@/lib/server/page-guard';

export const dynamic = 'force-dynamic';

/**
 * Our staff's Alerts app, its Stop summary tab: a day's stops of the factory (components/alerts/stop-summary.tsx),
 * as its admins have it in theirs. There while the factory's downtime section is on (the Alerts switch
 * `alerts.downtime`).
 */
export default async function StaffStopSummaryPage({ params }: { params: Promise<{ factoryId: string }> }) {
  const { factoryId } = await params;
  const display = await requireFactoryPage(factoryId, 'alerts');
  if (!isShown(display, 'alerts.downtime')) {
    return <p className="text-sm text-muted">The stops are switched off for this factory (Pages &amp; branding).</p>;
  }
  return <StopSummaryScreen factoryId={factoryId} />;
}
