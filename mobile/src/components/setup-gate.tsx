/**
 * The first start after signing in, for a person with the Alerts app (the website's NotificationsGate, installed app,
 * and its BatteryFirst; lib/setup.ts): the app opens once the phone rings. "Turn on notifications" (Android's own
 * question); when the phone blocked them, the way to its settings, looked at again when the app comes back to the
 * front; then, once, the phone maker's battery steps, remembered on the phone. The words are the website's
 * (src/lib/alerts-app/push.ts notificationsStepWords, native.ts batterySteps).
 */
import { BatteryCharging, BellRing } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';

import { notificationsStepWords } from '@/lib/alerts-app/push';

import FloorBeatNative, { type PhoneHello } from '../../modules/floorbeat-native';
import { useT } from '~/lib/i18n';
import { askNotifications } from '~/lib/notifications';
import { registerPush } from '~/lib/push';
import { BATTERY_DONE_KEY, batterySettingsCall, batterySteps, setupStep } from '~/lib/setup';
import { kv } from '~/lib/storage';
import { colors, radius, text } from '~/lib/theme';

import { BrandMark } from './brand-mark';
import { LanguageToggle } from './language-toggle';
import { Button, Screen, Text } from './ui';

function readHello(): PhoneHello | null {
  try {
    return FloorBeatNative.hello();
  } catch {
    return null;
  }
}

export function SetupGate({ children }: { children: ReactNode }) {
  const { t } = useT();
  const [hello, setHello] = useState(readHello);
  const [batteryDone, setBatteryDone] = useState(() => kv.get(BATTERY_DONE_KEY) === '1');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const recheck = useCallback(() => setHello(readHello()), []);

  // Back from the phone's Settings (allowed there, or turned off): look again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') recheck();
    });
    return () => sub.remove();
  }, [recheck]);

  const step = setupStep(hello, batteryDone);
  if (step === 'app') return <>{children}</>;

  if (step === 'battery' && hello) {
    return (
      <StepScreen
        testID="setup-battery"
        title={t('Keep alerts on time')}
        lead={t('Some phones stop apps in the background to save battery, and then alerts come late. Let FloorBeat Alerts run in the background:')}
        section={t('Battery')}
        icon={<BatteryCharging size={16} color={colors.foreground} />}
        steps={batterySteps(hello.maker, t)}
      >
        <Button size="lg" title={t('Open settings')} onPress={() => FloorBeatNative[batterySettingsCall(hello)]()} />
        <Button
          size="lg"
          variant="secondary"
          testID="setup-battery-done"
          title={t('Done')}
          onPress={() => {
            kv.set(BATTERY_DONE_KEY, '1');
            setBatteryDone(true);
          }}
        />
      </StepScreen>
    );
  }

  const enable = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const state = await askNotifications();
      const next = readHello();
      setHello(next);
      if (state === 'on' && next?.push) await registerPush();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const words = notificationsStepWords(step === 'blocked' ? 'blocked' : 'turn-on', 'android', t);
  return (
    <StepScreen
      testID={`setup-${step}`}
      title={words.title}
      lead={words.lead}
      section={t('Notifications')}
      icon={<BellRing size={16} color={colors.foreground} />}
      steps={words.steps}
    >
      {step === 'turn-on' ? (
        <Button size="lg" testID="setup-turn-on" title={busy ? t('Turning on…') : t('Turn on notifications')} loading={busy} onPress={() => void enable()} />
      ) : (
        <>
          <Button size="lg" title={t('Open settings')} onPress={() => FloorBeatNative.openNotificationSettings()} />
          <Button size="lg" variant="secondary" title={t('Check again')} onPress={recheck} />
        </>
      )}
      {failed ? (
        <Text accessibilityRole="alert" style={[text.sm, { color: colors.red700 }]}>{t('Could not turn on notifications. Try again.')}</Text>
      ) : null}
    </StepScreen>
  );
}

/** One step's screen: the mark, what it is and why, then its numbered steps and buttons in a card. */
function StepScreen({ testID, title, lead, section, icon, steps, children }: {
  testID: string;
  title: string;
  lead: string;
  section: string;
  icon: ReactNode;
  steps: string[];
  children: ReactNode;
}) {
  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.page} testID={testID}>
        <View style={styles.head}>
          <BrandMark size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="semibold" style={text.xl} accessibilityRole="header">{title}</Text>
            <Text style={[text.sm, { color: colors.muted }]}>{lead}</Text>
          </View>
        </View>
        <View style={styles.card}>
          <View style={styles.sectionTitle}>
            {icon}
            <Text weight="semibold" style={text.sm}>{section}</Text>
          </View>
          <View style={{ marginTop: 12, gap: 8 }}>
            {steps.map((line, i) => (
              <View key={line} style={styles.stepRow}>
                <Text style={[text.sm, styles.stepNumber]}>{`${i + 1}.`}</Text>
                <Text style={[text.sm, { flex: 1 }]}>{line}</Text>
              </View>
            ))}
          </View>
          <View style={{ marginTop: 16, gap: 8 }}>{children}</View>
        </View>
        <View style={styles.footer}>
          <LanguageToggle />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: 20, paddingHorizontal: 16, paddingVertical: 32, width: '100%', maxWidth: 512, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: { backgroundColor: colors.card, borderRadius: radius.xxl, borderWidth: 1, borderColor: colors.gray100, padding: 20, elevation: 1 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepRow: { flexDirection: 'row', gap: 8, paddingLeft: 4 },
  stepNumber: { minWidth: 18, color: colors.foreground },
  footer: { alignItems: 'flex-end' },
});
