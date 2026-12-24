import { HydrationBoundary } from '@tanstack/react-query';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

import { AppHomeScreen } from '@/components/dashboard-app/home-screen';
import { appTiles, homeTarget, homeTitle, plantsHref, staffTileHref, staffTiles, tilesFor } from '@/lib/dashboard-app';
import { WORKER_HEADER } from '@/lib/worker-access';
import { logoUrl } from '@/lib/branding';
import { displayOf } from '@/lib/display';
import { isInternalStaff } from '@/lib/internal-auth';
import { isMultiPlant, unionTiles } from '@/lib/plants';
import { serverApi } from '@/lib/server-api';
import { alertsAhead } from '@/lib/server/alerts-ahead';
import { sessionUser } from '@/lib/server/session-user';
import { STAFF_FACTORY_HEADER } from '@/lib/staff-factory';

export const dynamic = 'force-dynamic';

/**
 * The FloorBeat app's home screen (its root, dashboard.floorbeat.in/: the middleware serves it here for the
 * factory the person is signed in at): a tile for each of the person's apps (lib/dashboard-app.ts appTiles), the
 * same in the phone app, the iPhone's Home Screen app and a computer's browser. With one app only, it opens that.
 *
 * Our staff get it for the factory they picked (/factories/<id>/apps), with its apps at the factory's long addresses
 * (lib/dashboard-app.ts staffTiles, staffTileHref) and the way back to the factories.
 */
export default async function AppHomePage({ params }: { params: Promise<{ factoryId: string }> }) {
  const { factoryId } = await params;
  // our staff: the middleware names the factory they opened (from their session, even when the API is slow to say who)
  const asked = await headers();
  const named = asked.get(STAFF_FACTORY_HEADER);
  const [factory, user, alerts, plantsAnswer] = await Promise.all([
    serverApi.factory(factoryId).catch(() => null),
    sessionUser(),
    // the person's alerts with the page, asked for alongside: the bell's count at once, the inbox opened from it too
    named === factoryId ? Promise.resolve(null) : alertsAhead(),
    // a company's admin: every plant of the company (the owner, 2026-12-20)
    named === factoryId ? Promise.resolve(null) : serverApi.authPlants().catch(() => null),
  ]);
  if (!factory) notFound();
  const staff = named === factoryId || isInternalStaff(user);
  const display = displayOf(factory);
  const plants = staff ? [] : (plantsAnswer?.plants ?? []);
  const multi = isMultiPlant(plants);
  let tiles = staff ? staffTiles(display) : appTiles(display);
  if (multi) {
    // an app on at any of the plants has its tile; each tile opens its page of plant cards
    const others = await Promise.all(plants.filter((p) => p.factory_id !== factoryId).map((p) => serverApi.factory(p.factory_id).catch(() => null)));
    tiles = unionTiles([tiles, ...others.flatMap((f) => (f ? [appTiles(displayOf(f))] : []))]);
  }
  // a worker's sign-in opens their alerts and the Team app, nothing else (the owner, 2026-12-24). The middleware says so
  // from the session itself: a slow answer about who this is never shows a worker the other apps
  if (!staff) tiles = tilesFor(tiles, asked.get(WORKER_HEADER) === '1' ? 'employee' : user?.role);
  const only = homeTarget(tiles);
  if (only) redirect(staff ? staffTileHref(tiles[0], factoryId) : multi ? plantsHref(tiles[0]) : only);
  const ahead = !staff && tiles.includes('alerts') ? alerts : null;
  const screen = (
    <AppHomeScreen
      factoryId={factoryId}
      factoryName={homeTitle(factory, factoryId, { staff })}
      logoSrc={logoUrl(factoryId, factory.branding)}
      tiles={tiles}
      staff={staff}
      plantCards={multi}
    />
  );
  return ahead ? <HydrationBoundary state={ahead}>{screen}</HydrationBoundary> : screen;
}
