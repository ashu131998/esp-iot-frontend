/** The language switch under a screen (the website's LanguageToggle): English · हिन्दी · ગુજરાતી. */
import { Pressable, StyleSheet, View } from 'react-native';

import { LOCALES, LOCALE_NAMES } from '@/lib/i18n/locale';

import { useT } from '~/lib/i18n';
import { colors, radius, text } from '~/lib/theme';

import { Text } from './ui';

export function LanguageToggle() {
  const { locale, setLocale, t } = useT();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('Language')} style={styles.row}>
      {LOCALES.map((l) => {
        const on = l === locale;
        return (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => setLocale(l)}
            style={[styles.item, on && styles.itemOn]}
          >
            <Text weight={on ? 'semibold' : 'regular'} style={[text.sm, { color: on ? colors.foreground : colors.muted }]}>{LOCALE_NAMES[l]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, backgroundColor: colors.slate100, borderRadius: radius.full, padding: 4 },
  item: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full },
  itemOn: { backgroundColor: colors.card, elevation: 1 },
});
