/**
 * The app's home screen (the website's AppHomeScreen / HomeTiles): a big tile for each of the person's apps, an icon
 * and a name only (the owner, 2026-12-20: "no need to show any information on the cards, except number of alerts on
 * bell icon"), the bell with the unread count. A client with several plants: each tile opens its page of plant cards.
 * With one app only, it opens that app. Drawn at once from the saved data; a skeleton only on the very first start.
 */
import { useQueries } from '@tanstack/react-query';
import { Redirect, useRouter, type Href } from 'expo-router';
import { LogOut, MonitorSmartphone } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TILE_HREF, appTiles, homeTarget, homeTitle, plantsHref, type AppTile } from '@/lib/dashboard-app';
import { displayOf } from '@/lib/display';
import { isMultiPlant, unionTiles } from '@/lib/plants';
import type { Factory } from '@/lib/types';

import { FactoryLogo } from '~/components/factory-logo';
import { BrandMark } from '~/components/brand-mark';
import { LanguageToggle } from '~/components/language-toggle';
import { SetupGate } from '~/components/setup-gate';
import { Bone, Screen, Text } from '~/components/ui';
import { api } from '~/lib/api';
import { APP_LOOK, APP_NAME } from '~/lib/app-look';
import { useT } from '~/lib/i18n';
import { factoryKey, logoUri, useFactory, useMyAlerts, usePlants, useSessionPlant } from '~/lib/queries';
import { mark } from '~/lib/perf';
import { signOut } from '~/lib/sign-out';
import { colors, radius, text } from '~/lib/theme';

export default function Home() {
  const plant = useSessionPlant();
  const factory = useFactory(plant);
  const plants = usePlants();
  const list = plants.data?.plants ?? [];
  const multi = isMultiPlant(list);
  // a company's admin: an app on at any of the plants has its tile
  const others = useQueries({
    queries: (multi ? list.filter((p) => p.factory_id !== plant) : []).map((p) => ({
      queryKey: factoryKey(p.factory_id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api<Factory>(`/v1/factories/${encodeURIComponent(p.factory_id)}`, { signal }),
      staleTime: 60_000,
    })),
  });

  if (!plant) return null;
  if (!factory.data) return <HomeSkeleton />;

  let tiles = appTiles(displayOf(factory.data));
  if (multi) tiles = unionTiles([tiles, ...others.flatMap((q) => (q.data ? [appTiles(displayOf(q.data))] : []))]);
  const only = homeTarget(tiles);
  if (only) return <Redirect href={(multi ? plantsHref(tiles[0]) : only) as Href} />;

  const screen = (
    <HomeTiles
      factoryId={plant}
      title={homeTitle(factory.data, plant)}
      logo={logoUri(plant, factory.data.branding)}
      tiles={tiles}
      plantCards={multi}
    />
  );
  // With the Alerts app, it opens once the phone rings (the website's NotificationsGate around its home screen).
  return tiles.includes('alerts') ? <SetupGate>{screen}</SetupGate> : screen;
}

function HomeTiles({ factoryId, title, logo, tiles, plantCards }: {
  factoryId: string; title: string; logo: string | null; tiles: AppTile[]; plantCards: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.header}>
          {logo ? (
            <FactoryLogo uri={logo} />
          ) : (
            <BrandMark size={40} />
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="medium" style={[text.xs, styles.kicker]}>FLOORBEAT</Text>
            <Text weight="semibold" style={text.xl} numberOfLines={2} testID="home-title">{title}</Text>
          </View>
          <Pressable accessibilityRole="link" accessibilityLabel={t('Devices')} hitSlop={8} onPress={() => router.push('/devices' as Href)} style={styles.headerButton}>
            <MonitorSmartphone size={18} color={colors.muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Sign out')}
            disabled={leaving}
            hitSlop={8}
            onPress={() => {
              setLeaving(true);
              void signOut().finally(() => setLeaving(false));
            }}
            style={[styles.headerButton, styles.signOut]}
          >
            <LogOut size={16} color={colors.muted} />
            <Text style={[text.sm, { color: colors.muted }]}>{t('Sign out')}</Text>
          </Pressable>
        </View>

        <View accessibilityLabel={t('Apps')} style={styles.tiles}>
          {tiles.map((tile) => (
            <Tile key={tile} tile={tile} href={plantCards ? plantsHref(tile) : TILE_HREF[tile]} factoryId={factoryId} />
          ))}
        </View>

        <View style={styles.footer}>
          <LanguageToggle />
        </View>
      </ScrollView>
    </Screen>
  );
}

function Tile({ tile, href }: { tile: AppTile; href: string; factoryId: string }) {
  const { t } = useT();
  const router = useRouter();
  const { Icon, bg, fg } = APP_LOOK[tile];
  return (
    <Pressable
      testID={`tile-${tile}`}
      accessibilityRole="link"
      onPress={() => {
        mark(`tap ${tile}`);
        router.push(href as Href);
      }}
      android_ripple={{ color: colors.slate100 }}
      style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.99 }] }]}
    >
      <View style={[styles.tileIcon, { backgroundColor: bg }]}>
        <Icon size={32} color={fg} />
        {tile === 'alerts' ? <UnreadBadge /> : null}
      </View>
      <Text weight="semibold" style={[text.xl, { flex: 1 }]} numberOfLines={2}>{t(APP_NAME[tile])}</Text>
    </Pressable>
  );
}

function UnreadBadge() {
  const { t } = useT();
  const unread = useMyAlerts().data?.unread ?? 0;
  if (unread <= 0) return null;
  return (
    <View style={styles.badge} accessibilityLabel={t('{count} unread', { count: unread })}>
      <Text weight="semibold" style={[text.xs, { color: '#fff', textAlign: 'center' }]}>{unread > 99 ? '99+' : unread}</Text>
    </View>
  );
}

/** The home screen's own skeleton (first start only: afterwards the saved data draws it at once). */
function HomeSkeleton() {
  return (
    <Screen>
      <View style={styles.page} accessibilityLabel="Loading">
        <View style={styles.header}>
          <Bone width={40} height={40} style={{ borderRadius: radius.lg }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Bone width={72} height={10} />
            <Bone width="60%" height={20} />
          </View>
        </View>
        <View style={styles.tiles}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.tile, { gap: 16 }]}>
              <Bone width={64} height={64} style={{ borderRadius: radius.xxl }} />
              <Bone width="45%" height={22} />
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kicker: { color: colors.muted, letterSpacing: 0.6 },
  headerButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  signOut: { paddingLeft: 4 },
  tiles: { marginTop: 24, gap: 16 },
  tile: {
    flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 112, padding: 20, borderRadius: radius.xxxl,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.gray100, elevation: 1, overflow: 'hidden',
  },
  tileIcon: { width: 64, height: 64, borderRadius: radius.xxl, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', right: -6, top: -6, minWidth: 24, borderRadius: radius.full, backgroundColor: colors.red500,
    paddingHorizontal: 6, paddingVertical: 2, borderWidth: 2, borderColor: '#fff',
  },
  footer: { marginTop: 'auto', paddingTop: 40, alignItems: 'center' },
});
