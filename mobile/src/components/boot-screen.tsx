import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors } from '~/lib/theme';

import { BrandMark } from './brand-mark';

/** The app's mark on white, as the start screen has it, while something must happen before any screen (a few seconds at most). */
export function BootScreen() {
  return (
    <View style={styles.wrap} accessibilityLabel="FloorBeat">
      <BrandMark size={72} />
      <ActivityIndicator color={colors.muted} style={{ marginTop: 24 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
});
