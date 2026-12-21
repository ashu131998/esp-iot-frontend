/**
 * The plant pages of a client with several plants (the owner, 2026-12-20: "new pages: just coming aftr the 4 apps,
 * showing cards for different plants, and one card of overall summary"), as the website draws them
 * (src/components/dashboard-app/plants-screen.tsx): their heading, their skeletons, a plant's card, and opening an app
 * for a plant (another plant moves the session there first: lib/plant-switch.ts, under the app's skeleton).
 */
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { ChevronRight, Factory as FactoryIcon } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TILE_HREF, type AppTile } from '@/lib/dashboard-app';
import type { Plant } from '@/lib/plants';

import { useT } from '~/lib/i18n';
import { INSTANT_PARAM } from '~/lib/links';
import { switchPlant } from '~/lib/plant-switch';
import { colors, radius, text } from '~/lib/theme';

import { FactoryLogo } from './factory-logo';
import { BrandMark } from './brand-mark';
import { AlertsCoverSkeleton } from './alerts/skeletons';
import { PageSkeleton } from './page-skeleton';
import { ListEmpty, ListGroup, RowDivider } from './simple';
import { Bone, ErrorText, Text } from './ui';

/** Back where the page came from, else to `fallback` (a page opened from outside has nothing behind it). */
export function useBack(fallback: string) {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback as Href);
  };
}

/** The page's heading: the company's logo or the app's mark, the way back, and what the page is. */
export function PlantsHeading({ title, logo, backLabel, onBack }: { title: string; logo: string | null; backLabel: string; onBack: () => void }) {
  return (
    <View style={styles.header}>
      {logo ? (
        <FactoryLogo uri={logo} />
      ) : (
        <BrandMark size={40} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={onBack} style={{ alignSelf: 'flex-start' }}>
          <Text weight="medium" style={[text.xs, styles.back]}>{`‹ ${backLabel}`.toUpperCase()}</Text>
        </Pressable>
        <Text weight="semibold" style={text.xl} numberOfLines={2} accessibilityRole="header">{title}</Text>
      </View>
    </View>
  );
}

function HeadingSkeleton() {
  return (
    <View style={styles.header}>
      <Bone width={40} height={40} style={{ borderRadius: radius.lg }} />
      <View style={{ flex: 1, gap: 6 }}>
        <Bone width={72} height={10} />
        <Bone width="45%" height={20} />
      </View>
    </View>
  );
}

/** The cards page on its way (the website's PlantCardsSkeleton). */
export function PlantCardsSkeleton() {
  return (
    <View style={styles.page} accessibilityLabel="Loading">
      <HeadingSkeleton />
      <View style={styles.cards}>
        {[0, 1, 2, 3].map((i) => <Bone key={i} height={112} style={{ borderRadius: radius.xxxl }} />)}
      </View>
    </View>
  );
}

/** An Overall page on its way (the website's OverallSkeleton): every plant together on top, then a row for each plant. */
export function OverallSkeleton() {
  return (
    <View style={[styles.page, { gap: 20 }]} accessibilityLabel="Loading">
      <HeadingSkeleton />
      <Bone height={80} style={{ borderRadius: radius.xxl }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {[0, 1, 2, 3].map((i) => <Bone key={i} height={80} style={{ flexGrow: 1, flexBasis: '40%', borderRadius: radius.xxl }} />)}
      </View>
      <View style={{ gap: 8 }}>
        <Bone width={80} height={14} />
        {[0, 1, 2, 3].map((i) => <Bone key={i} height={64} style={{ borderRadius: radius.xl }} />)}
      </View>
    </View>
  );
}

/**
 * Opening an app for a plant from a card or a row: at once for the plant the session is at; for another, the app's
 * skeleton covers the screen while the session moves there. `failed`: the plant could not be opened.
 */
export function useOpenPlant(app: AppTile, sessionPlant: string | null) {
  const router = useRouter();
  const [opening, setOpening] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const href = TILE_HREF[app] as Href;
  const open = (plantId: string) => {
    if (opening) return;
    setFailed(false);
    if (plantId === sessionPlant) {
      router.push(href);
      return;
    }
    setOpening(plantId);
    switchPlant(plantId)
      // In place (no slide): the cover below is already the app's own skeleton, so it turns into the app, one skeleton
      // (the owner, 2026-12-21: "double skeleton"). The cover stays until the app is on top of it (it goes when this
      // screen shows again): taken away at once, the cards flashed between the two.
      .then(() => router.push({ pathname: href as string, params: { [INSTANT_PARAM]: '1' } } as Href))
      .catch(() => {
        setFailed(true);
        setOpening(null);
      });
  };
  // Back on this screen (from the app it opened): the cover is gone.
  useFocusEffect(
    useCallback(() => {
      setOpening(null);
    }, []),
  );
  const cover = opening ? (
    <View style={StyleSheet.absoluteFill} accessibilityState={{ busy: true }}>
      {app === 'alerts' ? <AlertsCoverSkeleton /> : <WebCoverSkeleton />}
    </View>
  ) : null;
  return { open, opening, failed, cover };
}

export function OpenProblem() {
  const { t } = useT();
  return <ErrorText>{t('Could not open that plant. Try again.')}</ErrorText>;
}

/** A card of the cards page: an icon in its square and a name (up to two lines, never out of the card), nothing under it. */
export function PlantCard({ label, icon, bg, fg, onPress, disabled, testID }: {
  label: string;
  icon: (color: string) => ReactNode;
  bg: string;
  fg: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: colors.slate100 }}
      style={({ pressed }) => [plantStyles.card, pressed && { transform: [{ scale: 0.99 }] }, disabled && { opacity: 0.6 }]}
    >
      <View style={[plantStyles.cardIcon, { backgroundColor: bg }]}>{icon(fg)}</View>
      <Text weight="semibold" style={plantStyles.cardLabel} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

/** What a plant's row of an Overall page says: a line under its name, a figure at its end, and whether it needs a look. */
export interface RowFigures {
  line: string;
  value?: string;
  valueLabel?: string;
  bad?: boolean;
}

/** The Overall page's plants, one row each, which opens the app for that plant. */
export function PlantRows({ plants, row, onOpen, opening }: {
  plants: readonly Plant[];
  /** A plant's figures (null: on their way; 'failed': it did not answer). */
  row: (plant: Plant, index: number) => RowFigures | null | 'failed';
  onOpen: (plantId: string) => void;
  opening: string | null;
}) {
  const { t } = useT();
  return (
    <ListGroup title={t('Plants')} count={plants.length}>
      {plants.length === 0 ? <ListEmpty>{t('No plant has this app yet.')}</ListEmpty> : null}
      {plants.map((plant, i) => {
        const figures = row(plant, i);
        const known = figures && figures !== 'failed' ? figures : null;
        return (
          <View key={plant.factory_id}>
            {i > 0 ? <RowDivider /> : null}
            <Pressable
              testID={`plant-row-${plant.factory_id}`}
              accessibilityRole="button"
              disabled={opening !== null}
              onPress={() => onOpen(plant.factory_id)}
              android_ripple={{ color: colors.gray100 }}
              style={[styles.row, opening !== null && { opacity: 0.6 }]}
            >
              <View style={styles.rowIcon}>
                <FactoryIcon size={20} color={colors.slate700} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="medium" style={text.base} numberOfLines={2}>{plant.name}</Text>
                <Text style={[text.sm, { color: known?.bad ? colors.red600 : colors.muted }]} numberOfLines={2}>
                  {known ? known.line : figures === 'failed' ? t('Could not load this plant.') : t('Loading…')}
                </Text>
              </View>
              {known?.value !== undefined ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text weight="semibold" style={[text.base, { fontVariant: ['tabular-nums'] }]}>{known.value}</Text>
                  {known.valueLabel ? <Text style={{ fontSize: 11, lineHeight: 14, color: colors.muted }}>{known.valueLabel}</Text> : null}
                </View>
              ) : null}
              <ChevronRight size={16} color="#d1d5db" />
            </Pressable>
          </View>
        );
      })}
    </ListGroup>
  );
}

export const plantStyles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 112, padding: 20, borderRadius: radius.xxxl,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.gray100, elevation: 1, overflow: 'hidden',
  },
  cardIcon: { width: 64, height: 64, borderRadius: radius.xxl, alignItems: 'center', justifyContent: 'center' },
  cardLabel: { flex: 1, minWidth: 0, fontSize: 20, lineHeight: 25 },
});

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { height: 40, width: 128 },
  back: { color: colors.primary, letterSpacing: 0.6 },
  cards: { marginTop: 24, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowIcon: { width: 40, height: 40, borderRadius: radius.xl, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
});

/** A website page on its way, placed as the web view places it (clear of the phone's bars): the cover for those apps. */
function WebCoverSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: colors.background }}>
      <View style={{ flex: 1 }}>
        <PageSkeleton />
      </View>
    </View>
  );
}
