/**
 * The Alerts screens before their first data (the website's skeletons.tsx, in the shape of what follows): drawn on
 * the tap's frame, then filled in; a later start draws the saved data instead.
 */
import { StyleSheet, View } from 'react-native';

import { Bone } from '~/components/ui';
import { useStopsTab } from '~/lib/alerts';
import { colors, radius } from '~/lib/theme';

import { AlertsTabs, AlertsTopBar } from './frame';

export function InboxSkeleton() {
  return (
    <View style={{ padding: 16, gap: 20 }} accessibilityLabel="Loading">
      <Bone height={80} style={{ borderRadius: radius.xxl }} />
      <View style={{ gap: 8 }}>
        <Bone width={96} height={16} />
        <Bone height={160} style={{ borderRadius: radius.xxl }} />
      </View>
    </View>
  );
}

export function AlertSkeleton() {
  return (
    <View style={{ padding: 16, gap: 16 }} accessibilityLabel="Loading">
      <Bone width={96} height={16} />
      <Bone height={176} style={{ borderRadius: radius.xxl }} />
    </View>
  );
}

export function StopSummarySkeleton() {
  return (
    <View style={{ gap: 20 }} accessibilityLabel="Loading">
      <Bone height={80} style={{ borderRadius: radius.xxl }} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Bone height={96} style={{ flex: 1, borderRadius: radius.xxl }} />
        <Bone height={96} style={{ flex: 1, borderRadius: radius.xxl }} />
      </View>
      <View style={{ gap: 8 }}>
        <Bone width={96} height={16} />
        <Bone height={160} style={{ borderRadius: radius.xxl }} />
      </View>
    </View>
  );
}

/**
 * The Alerts app on its way, whole: its own top bar (the plant's name on it), the inbox's skeleton and its own bottom
 * bar, exactly as the Alerts screen draws them before its alerts are here. What covers the screen while a plant is
 * opened (components/plants.tsx): the Alerts screen then takes its place without anything moving, so there is one
 * skeleton, then the alerts (the owner, 2026-12-21: "making me feel that 2 screens are there").
 */
export function AlertsCoverSkeleton({ plantId, plant = null }: { plantId: string; plant?: string | null }) {
  const stops = useStopsTab(plantId);
  return (
    <View style={styles.cover} accessibilityLabel="Loading">
      <AlertsTopBar plant={plant} unread={0} onHome={() => undefined} />
      <View style={{ flex: 1 }}>
        <InboxSkeleton />
      </View>
      <AlertsTabs current="index" showStops={stops.show} unread={0} />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
});
