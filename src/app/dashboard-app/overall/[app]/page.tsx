import { notFound } from 'next/navigation';

import { OverallScreen } from '@/components/dashboard-app/plants-screen';
import { plantCardsApp } from '@/lib/dashboard-app';
import { companyPlants } from '@/lib/server/plants';

export const dynamic = 'force-dynamic';

/**
 * An app's every-plant summary for a client with several plants (/overall/<app> in the FloorBeat app, the cards'
 * Overall card): plant-wise figures and all plants together, nothing finer.
 */
export default async function OverallPage({ params }: { params: Promise<{ app: string }> }) {
  const app = plantCardsApp((await params).app);
  if (!app) notFound();
  const { plants, sessionPlant, companyName, logoSrc } = await companyPlants(app);
  return <OverallScreen app={app} companyName={companyName} logoSrc={logoSrc} plants={plants} sessionPlant={sessionPlant} />;
}
