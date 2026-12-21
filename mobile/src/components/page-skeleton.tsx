/** A page on its way (the web view's first paint): a top bar and cards, drawn on the tap's frame (the owner, 2026-12-21: "atleast show skeleton"). */
import { StyleSheet, View } from 'react-native';

import { colors, radius } from '~/lib/theme';

import { Bone } from './ui';

export function PageSkeleton() {
  return (
    <View style={styles.wrap} accessibilityLabel="Loading" pointerEvents="none">
      <View style={styles.bar}>
        <Bone width={28} height={28} style={{ borderRadius: radius.lg }} />
        <Bone width={140} height={18} />
      </View>
      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Bone height={84} style={{ flex: 1, borderRadius: radius.xxl }} />
          <Bone height={84} style={{ flex: 1, borderRadius: radius.xxl }} />
        </View>
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} height={72} style={{ borderRadius: radius.xxl }} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: '#fff' },
});
