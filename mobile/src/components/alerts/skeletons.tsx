/**
 * The Alerts screens before their first data (the website's skeletons.tsx, in the shape of what follows): drawn on
 * the tap's frame, then filled in; a later start draws the saved data instead.
 */
import { View } from 'react-native';

import { Bone } from '~/components/ui';
import { radius } from '~/lib/theme';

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
