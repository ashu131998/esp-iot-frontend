/**
 * The page after an app's tile for a client with several plants (/plants/<app>, the website's PlantsScreen): an Overall
 * card, then a card for each plant that has the app, each an icon and a name as the app tiles are (the owner,
 * 2026-12-20: no text under them, no filters). A plant's card opens the app for that plant; Overall, every plant side by
 * side. A person with one plant never sees it: the app itself opens.
 */
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Factory as FactoryIcon, Layers } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { APP_HOME, TILE_HREF, overallHref, plantCardsApp, type AppTile } from '@/lib/dashboard-app';

import { LanguageToggle } from '~/components/language-toggle';
import { OpenProblem, PlantCard, PlantCardsSkeleton, PlantsHeading, useBack, useOpenPlant } from '~/components/plants';
import { Screen } from '~/components/ui';
import { APP_LOOK } from '~/lib/app-look';
import { APP_NAME } from '~/lib/app-names';
import { useCompanyPlants } from '~/lib/company-plants';
import { useT } from '~/lib/i18n';
import { colors } from '~/lib/theme';

export default function PlantCardsRoute() {
  const app = plantCardsApp(useLocalSearchParams<{ app: string }>().app);
  if (!app) return <Redirect href={APP_HOME as Href} />;
  return <PlantCards app={app} />;
}

function PlantCards({ app }: { app: AppTile }) {
  const { t } = useT();
  const router = useRouter();
  const back = useBack(APP_HOME);
  const company = useCompanyPlants(app);
  const { open, opening, failed, cover } = useOpenPlant(app, company.sessionPlant, company.plants);
  if (!company.sessionPlant) return <Redirect href={APP_HOME as Href} />;
  if (!company.ready) {
    return (
      <Screen>
        <PlantCardsSkeleton />
      </Screen>
    );
  }
  if (!company.multi) return <Redirect href={TILE_HREF[app] as Href} />;
  const look = APP_LOOK[app];
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.page}>
        <PlantsHeading title={t(APP_NAME[app])} logo={company.logo} backLabel={t('All apps')} onBack={back} />
        <View accessibilityLabel={t('Plants')} style={styles.cards}>
          <PlantCard
            testID="plant-overall"
            label={t('Overall')}
            bg={look.bg}
            fg={look.fg}
            icon={(c) => <Layers size={32} color={c} />}
            onPress={() => router.push(overallHref(app) as Href)}
          />
          {company.plants.map((p) => (
            <PlantCard
              key={p.factory_id}
              testID={`plant-${p.factory_id}`}
              label={p.name}
              bg={colors.slate100}
              fg={colors.slate700}
              icon={(c) => <FactoryIcon size={32} color={c} />}
              disabled={opening !== null}
              onPress={() => open(p.factory_id)}
            />
          ))}
        </View>
        {failed ? (
          <View style={{ marginTop: 16 }}>
            <OpenProblem />
          </View>
        ) : null}
        <View style={styles.footer}>
          <LanguageToggle />
        </View>
      </ScrollView>
      {cover}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 32 },
  cards: { marginTop: 24, gap: 16 },
  footer: { marginTop: 'auto', paddingTop: 40, alignItems: 'center' },
});
