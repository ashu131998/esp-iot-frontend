/**
 * A client with several plants, for an app's page of plant cards and its Overall page (as the website's server
 * gathers it: src/lib/server/plants.ts companyPlants): the person's plants that have this app, the plant the session
 * is at, and the company's name and logo, from the account's plants (GET /v1/auth/plants) and each plant's factory
 * (the same answers the home screen keeps, so they draw at once from the saved data).
 */
import { useQueries } from '@tanstack/react-query';

import type { AppTile } from '@/lib/dashboard-app';
import { companyNameOf, headingFactory, isMultiPlant, plantsWithApp, type AppPlant } from '@/lib/plants';
import type { Factory } from '@/lib/types';

import { api } from './api';
import { factoryKey, logoUri, usePlants, useSessionPlant } from './queries';

export interface CompanyPlants {
  /** Every answer is here (or failed): the page can decide what to show. */
  ready: boolean;
  /** Two or more plants (else the app itself opens, as on the website). */
  multi: boolean;
  sessionPlant: string | null;
  plants: AppPlant[];
  companyName: string;
  logo: string | null;
}

export function useCompanyPlants(app: AppTile): CompanyPlants {
  const sessionPlant = useSessionPlant();
  const answer = usePlants();
  const all = answer.data?.plants ?? [];
  const factories = useQueries({
    queries: all.map((p) => ({
      queryKey: factoryKey(p.factory_id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api<Factory>(`/v1/factories/${encodeURIComponent(p.factory_id)}`, { signal }),
      staleTime: 60_000,
    })),
  });
  const data = factories.map((q) => q.data ?? null);
  const own = headingFactory(all, data, sessionPlant ?? '');
  return {
    // the website: a plants call that fails lists none (the app itself opens)
    ready: (answer.data !== undefined || answer.isError) && factories.every((q) => q.data !== undefined || q.isError),
    multi: isMultiPlant(all),
    sessionPlant,
    plants: plantsWithApp(all, data, app),
    companyName: companyNameOf(own),
    logo: own ? logoUri(own.factory_id, own.branding) : null,
  };
}
