import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { TeamAppShell } from '@/components/attendance-app/shell';
import { ImsCannotConnect } from '@/components/ims-app/cannot-connect';
import { TEAM_BASE, TEAM_INNER, staffTeamBase } from '@/lib/attendance-app';
import { staffAppsHref } from '@/lib/dashboard-app';
import { inFloorBeatApp } from '@/lib/server/floorbeat-app';
import { requireFactoryPage } from '@/lib/server/page-guard';
import { plantNameInApp } from '@/lib/server/plants';
import { serverApi } from '@/lib/server-api';
import { sessionUser } from '@/lib/server/session-user';
import { STAFF_FACTORY_HEADER, imsFactoryOf } from '@/lib/staff-factory';

export const dynamic = 'force-dynamic';

/**
 * The Team app's pages (the middleware shows anyone signed out the sign-in). It works on one factory: the one the
 * person is signed in at; for our staff the one their address names (/factories/<id>/attendance: the middleware
 * says which, lib/staff-factory.ts). There only for a factory our staff switched attendance on for (display
 * `attendance`): for any other its addresses are "not found", as its home-screen tile is not there.
 */
export default async function TeamSignedInLayout({ children }: { children: React.ReactNode }) {
  const user = await sessionUser();
  // Not told (the API not answering): say so, never "no such page".
  if (user === undefined) return <ImsCannotConnect />;
  const factoryId = imsFactoryOf(user, (await headers()).get(STAFF_FACTORY_HEADER));
  if (!factoryId) notFound();
  await requireFactoryPage(factoryId, 'attendance');
  const inFloorBeat = await inFloorBeatApp();
  // our staff, at the factory's long address: its name beside the title, Home back to that factory's apps
  const forStaff = !user?.factory_id;
  const factory = forStaff ? await serverApi.factory(factoryId).catch(() => null) : null;
  // a company's admin with several plants came by a plant's card: which plant this is
  const plant = forStaff ? null : await plantNameInApp(user, factoryId);
  return (
    <TeamAppShell
      factoryId={factoryId}
      factoryName={forStaff ? (factory?.name ?? factoryId) : plant}
      base={forStaff ? staffTeamBase(factoryId) : inFloorBeat ? TEAM_BASE : TEAM_INNER}
      home={forStaff ? staffAppsHref(factoryId) : undefined}
    >
      {children}
    </TeamAppShell>
  );
}
