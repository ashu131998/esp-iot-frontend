import { notFound } from 'next/navigation';

import { PlantsScreen } from '@/components/dashboard-app/plants-screen';
import { plantCardsApp } from '@/lib/dashboard-app';
import { companyPlants } from '@/lib/server/plants';

export const dynamic = 'force-dynamic';

/**
 * The page after an app's tile for a client with several plants (/plants/<app> in the FloorBeat app): an Overall card
 * and one card per plant that has the app. A person with one plant never sees it: they are sent on to the app.
 */
export default async function PlantCardsPage({ params }: { params: Promise<{ app: string }> }) {
  const app = plantCardsApp((await params).app);
  if (!app) notFound();
  const { plants, sessionPlant, companyName, logoSrc } = await companyPlants(app);
  return <PlantsScreen app={app} companyName={companyName} logoSrc={logoSrc} plants={plants.map(({ factory_id, name }) => ({ factory_id, name }))} sessionPlant={sessionPlant} />;
}
