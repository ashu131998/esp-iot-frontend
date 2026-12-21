import 'server-only';

import { redirect } from 'next/navigation';

import { logoUrl } from '@/lib/branding';
import { APP_HOME, TILE_HREF, type AppTile } from '@/lib/dashboard-app';
import { companyNameOf, headingFactory, isMultiPlant, plantsWithApp, type AppPlant } from '@/lib/plants';
import { serverApi } from '@/lib/server-api';
import { sessionUser } from '@/lib/server/session-user';

export type { AppPlant } from '@/lib/plants';

/**
 * A client with several plants, for an app's page of plant cards and its Overall page (the owner, 2026-12-20): the
 * person's plants that have this app (our staff switch each app per plant), the plant the session is at, and the
 * company's name and logo. Anyone with one plant goes on to the app itself; our staff (no plant) to their factories.
 */
export async function companyPlants(app: AppTile): Promise<{ plants: AppPlant[]; sessionPlant: string; companyName: string; logoSrc: string | null }> {
  const user = await sessionUser();
  if (!user?.factory_id) redirect(APP_HOME);
  const sessionPlant = user.factory_id;
  const answer = await serverApi.authPlants().catch(() => null);
  const all = answer?.plants ?? [];
  if (!isMultiPlant(all)) redirect(TILE_HREF[app]);
  const factories = await Promise.all(all.map((p) => serverApi.factory(p.factory_id).catch(() => null)));
  const own = headingFactory(all, factories, sessionPlant);
  return {
    plants: plantsWithApp(all, factories, app),
    sessionPlant,
    companyName: companyNameOf(own),
    logoSrc: own ? logoUrl(own.factory_id, own.branding) : null,
  };
}

/**
 * The plant's name to show inside an app (beside its title, under it in the sidebar), for a person with several
 * plants: they came by a plant's card and must see which plant they are in. Null for anyone with one plant (nothing
 * changes for them).
 */
export async function plantNameInApp(user: { company_id?: string | null } | null | undefined, factoryId: string): Promise<string | null> {
  if (!user?.company_id) return null;
  const answer = await serverApi.authPlants().catch(() => null);
  const plants = answer?.plants ?? [];
  if (!isMultiPlant(plants)) return null;
  return plants.find((p) => p.factory_id === factoryId)?.name ?? null;
}
