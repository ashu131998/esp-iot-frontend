/**
 * An app's every-plant summary for a client with several plants (/overall/<app>, the cards' Overall card):
 * plant-wise figures and all plants together, nothing finer (components/overall.tsx). A person with one plant never
 * sees it: the app itself opens.
 */
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

import { APP_HOME, TILE_HREF, plantCardsApp, type AppTile } from '@/lib/dashboard-app';

import { OverallScreen } from '~/components/overall';
import { OverallSkeleton } from '~/components/plants';
import { Screen } from '~/components/ui';
import { useCompanyPlants } from '~/lib/company-plants';

export default function OverallRoute() {
  const app = plantCardsApp(useLocalSearchParams<{ app: string }>().app);
  if (!app) return <Redirect href={APP_HOME as Href} />;
  return <Overall app={app} />;
}

function Overall({ app }: { app: AppTile }) {
  const company = useCompanyPlants(app);
  if (!company.sessionPlant) return <Redirect href={APP_HOME as Href} />;
  if (!company.ready) {
    return (
      <Screen>
        <OverallSkeleton />
      </Screen>
    );
  }
  if (!company.multi) return <Redirect href={TILE_HREF[app] as Href} />;
  return <OverallScreen app={app} company={{ ...company, sessionPlant: company.sessionPlant }} />;
}
