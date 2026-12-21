/**
 * The Alerts screens before their first data (the website's skeletons.tsx, in the shape of what follows): drawn on
 * the tap's frame, then filled in; a later start draws the saved data instead.
 */
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bone } from '~/components/ui';
import { colors, radius } from '~/lib/theme';

import { AlertsTopBar } from './frame';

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
 * The Alerts app on its way, whole (its top bar, the inbox's skeleton, its tab bar): what covers the screen while a
 * plant is opened (components/plants.tsx), so it turns into the Alerts screen in place, one skeleton.
 */
export function AlertsCoverSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.cover} accessibilityLabel="Loading">
      <AlertsTopBar plant={null} unread={0} onHome={() => undefined} />
      <View style={{ flex: 1 }}>
        <InboxSkeleton />
      </View>
      <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.tab}>
            <Bone width={22} height={22} style={{ borderRadius: radius.md }} />
            <Bone width={44} height={8} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
  bar: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.97)', borderTopWidth: 1, borderTopColor: colors.border },
  tab: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
