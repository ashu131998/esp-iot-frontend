/**
 * A sheet from the bottom of the screen (the owner's rule: forms and choices open in a sheet, never inside the page;
 * the website's Sheet): the screen dims behind it, a tap there or the back button closes it.
 */
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '~/components/ui';
import { useT } from '~/lib/i18n';
import { colors, radius, text } from '~/lib/theme';

export function Sheet({ title, onClose, children, scroll = true }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** false: the content scrolls itself (a long list). */
  scroll?: boolean;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.wrap}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <Text weight="semibold" style={[text.lg, styles.title]} accessibilityRole="header">{title}</Text>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>{children}</ScrollView>
          ) : (
            <View style={[styles.content, { flexShrink: 1 }]}>{children}</View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { maxHeight: '88%', backgroundColor: colors.card, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.slate300, marginBottom: 12 },
  title: { paddingHorizontal: 20, marginBottom: 12 },
  content: { paddingHorizontal: 20, paddingBottom: 4 },
});
