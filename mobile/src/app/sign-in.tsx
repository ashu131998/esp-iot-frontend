/**
 * Signing in to the app (as the website's DashboardLoginForm): the mark, "FloorBeat", what the app is, and the steps
 * (components/sign-in-steps.tsx). On a first start the language is asked first.
 */
import { useQuery } from '@tanstack/react-query';
import { Linking, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import { OTP_OFF } from '@/lib/otp-sign-in';

import { BrandMark } from '~/components/brand-mark';
import { LanguageChoice } from '~/components/language-choice';
import { LanguageToggle } from '~/components/language-toggle';
import { SignInSteps } from '~/components/sign-in-steps';
import { Card, Screen, Text } from '~/components/ui';
import { useT } from '~/lib/i18n';
import { otpSignIn } from '~/lib/sign-in';
import { colors, text } from '~/lib/theme';

export default function SignIn() {
  const { t, chosen } = useT();
  const otp = useQuery({ queryKey: ['auth-otp'], queryFn: otpSignIn, staleTime: 60_000 }).data ?? OTP_OFF;
  if (!chosen) return <LanguageChoice />;
  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Card style={styles.card}>
            <View style={{ alignItems: 'center', marginBottom: 16 }}>
              <BrandMark size={56} />
            </View>
            <Text weight="semibold" style={[text.lg, { textAlign: 'center' }]}>FloorBeat</Text>
            <Text style={[text.sm, { color: colors.muted, textAlign: 'center', marginTop: 4 }]}>
              {otp.available
                ? t("Your factory's alerts, dashboard and stock. Sign in with your mobile number.")
                : t("Your factory's alerts, dashboard and stock. Sign in with your work email.")}
            </Text>
            <SignInSteps
              otp={otp}
              forgot={t('Forgot your password? Your factory admin can set a new one from the Team page of the dashboard.')}
            />
          </Card>
          <LanguageToggle />
          <Text style={[text.xs, { color: colors.muted }]}>
            <Text style={[text.xs, { color: colors.muted }]} onPress={() => void Linking.openURL('https://floorbeat.in/privacy')}>{t('Privacy')}</Text>
            {' · '}
            <Text style={[text.xs, { color: colors.muted }]} onPress={() => void Linking.openURL('https://floorbeat.in/terms')}>{t('Terms')}</Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 32 },
  card: { width: '100%', maxWidth: 448, padding: 24 },
});
