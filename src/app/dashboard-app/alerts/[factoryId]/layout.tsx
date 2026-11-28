import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { StaffAlertsShell } from '@/components/alerts-app/staff-alerts-shell';
import { isInternalStaff } from '@/lib/internal-auth';
import { requireFactoryPage } from '@/lib/server/page-guard';
import { serverApi } from '@/lib/server-api';
import { sessionUser } from '@/lib/server/session-user';
import { STAFF_FACTORY_HEADER } from '@/lib/staff-factory';

export const dynamic = 'force-dynamic';

/**
 * Our staff's Alerts app for a factory, in the FloorBeat app (dashboard.floorbeat.in/factories/<id>/inbox: the
 * middleware serves it here and names the factory): its own look, as the factory's people's Alerts app has
 * (components/alerts-app/staff-alerts-shell.tsx). Our staff's only; there only while the factory's Alerts are on.
 */
export default async function StaffAlertsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ factoryId: string }> }) {
  const { factoryId } = await params;
  const [named, user] = await Promise.all([headers().then((h) => h.get(STAFF_FACTORY_HEADER)), sessionUser()]);
  if (named !== factoryId && !isInternalStaff(user)) notFound();
  await requireFactoryPage(factoryId, 'alerts');
  const factory = await serverApi.factory(factoryId);
  return <StaffAlertsShell factoryId={factoryId} factoryName={factory.name ?? factoryId}>{children}</StaffAlertsShell>;
}
