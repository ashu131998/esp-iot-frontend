/**
 * The app's first question (the owner, 2026-11-21: "in the starting of the app, ask language"): English, हिन्दी or
 * ગુજરાતી, before signing in, asked in all three at once (no language is known yet). As the website's LanguageChoice.
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { LOCALES, LOCALE_NAMES, type Locale } from '@/lib/i18n/locale';

import { useT } from '~/lib/i18n';
import { colors, radius, text } from '~/lib/theme';

import { BrandMark } from './brand-mark';
import { Screen, Text } from './ui';

const QUESTION: Record<Locale, string> = {
  en: 'Choose your language',
  hi: 'अपनी भाषा चुनें',
  gu: 'તમારી ભાષા પસંદ કરો',
};

export function LanguageChoice() {
  const { setLocale } = useT();
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.wrap}>
        <View style={styles.head}>
          <BrandMark size={56} />
          <View style={{ gap: 4, alignItems: 'center' }}>
            {LOCALES.map((l) => (
              <Text key={l} weight={l === 'en' ? 'semibold' : 'regular'} style={l === 'en' ? text.xl : [text.base, { color: colors.muted }]}>
                {QUESTION[l]}
              </Text>
            ))}
          </View>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel={QUESTION.en} style={{ gap: 12 }}>
          {LOCALES.map((l) => (
            <Pressable
              key={l}
              testID={`language-${l}`}
              accessibilityRole="button"
              onPress={() => setLocale(l)}
              android_ripple={{ color: colors.slate100 }}
              style={styles.choice}
            >
              <Text weight="semibold" style={text.lg}>{LOCALE_NAMES[l]}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', gap: 32, paddingHorizontal: 24, paddingVertical: 40, width: '100%', maxWidth: 384, alignSelf: 'center' },
  head: { alignItems: 'center', gap: 16 },
  choice: {
    height: 56, borderRadius: radius.xxl, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.slate200, overflow: 'hidden', elevation: 1,
  },
});
