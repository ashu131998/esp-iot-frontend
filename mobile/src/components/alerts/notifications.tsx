/**
 * This phone's notifications, on the Alerts screens: the inbox's prompt while the phone will not ring (the website's
 * PushPrompt) and Settings' card (its NotificationsCard), on, off or blocked, with a test push once on. Checked again
 * whenever the app or the screen comes back (the person may have changed it in the phone's settings meanwhile).
 */
import { useFocusEffect } from 'expo-router';
import { BellOff } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import FloorBeatNative, { type NotificationsState } from '../../../modules/floorbeat-native';
import { Button, Text } from '~/components/ui';
import { alertsCalls } from '~/lib/alerts';
import { useT } from '~/lib/i18n';
import { askNotifications, notificationsState } from '~/lib/notifications';
import { registerPush } from '~/lib/push';
import { colors, radius, text } from '~/lib/theme';

import { Dot, Panel } from './simple';

type Note = 'enable-failed' | 'test-sent' | 'test-failed' | null;

/** The phone's screen where the app is let run in the background: the maker's own auto-start screen when it has one. */
export function openBatterySetup(): void {
  try {
    const hello = FloorBeatNative.hello();
    if (hello.autostart) FloorBeatNative.openAutostartSettings();
    else FloorBeatNative.openBatterySettings();
  } catch {
    // a build without the phone code (a test run): nothing to open
  }
}

export function useNotificationsSwitch() {
  const [state, setState] = useState<NotificationsState>(() => notificationsState());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const recheck = useCallback(() => setState(notificationsState()), []);
  useFocusEffect(recheck);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') recheck();
    });
    return () => sub.remove();
  }, [recheck]);

  const enable = useCallback(async () => {
    setBusy(true);
    setNote(null);
    try {
      const next = await askNotifications();
      setState(next);
      if (next === 'on') void registerPush();
      else if (next === 'off') setNote('enable-failed');
    } catch {
      setNote('enable-failed');
    } finally {
      setBusy(false);
    }
  }, []);

  const openSettings = useCallback(() => {
    try {
      FloorBeatNative.openNotificationSettings();
    } catch {
      // a phone without the screen: nothing to open
    }
  }, []);

  const test = useCallback(async () => {
    setBusy(true);
    setNote(null);
    try {
      const result = await alertsCalls.testPush();
      setNote(result.sent > 0 ? 'test-sent' : 'test-failed');
    } catch {
      setNote('test-failed');
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, note, enable, openSettings, recheck, test };
}

/** On the inbox while this phone will not ring: what is missing and the one tap that fixes it. Nothing once it rings. */
export function PushPrompt() {
  const { t } = useT();
  const { state, busy, note, enable, openSettings } = useNotificationsSwitch();
  if (state === 'on') return null;
  return (
    <View accessibilityLiveRegion="polite" style={styles.prompt}>
      <View style={styles.promptTitle}>
        <BellOff size={20} color={colors.amber900} />
        <Text weight="semibold" style={[text.base, { color: colors.amber900, flex: 1 }]}>{t('Your phone will not ring yet')}</Text>
      </View>
      <Text style={[text.sm, styles.promptText]}>
        {state === 'off'
          ? t('Turn on notifications so your phone rings the moment a machine stops.')
          : t("Notifications are blocked for this app. Allow them in your phone's settings.")}
      </Text>
      {state === 'off' ? (
        <Button size="lg" style={{ marginTop: 12 }} title={busy ? t('Turning on…') : t('Turn on notifications')} loading={busy} onPress={() => void enable()} />
      ) : (
        <Button size="lg" style={{ marginTop: 12 }} title={t('Open settings')} onPress={openSettings} />
      )}
      {note === 'enable-failed' ? (
        <Text accessibilityRole="alert" style={[text.sm, { color: colors.red700, marginTop: 8 }]}>{t('Could not turn on notifications. Try again.')}</Text>
      ) : null}
    </View>
  );
}

/** Settings' notifications card: no "turn off" in the app (it opens only with notifications on). */
export function NotificationsCard() {
  const { t } = useT();
  const { state, busy, note, enable, openSettings, test } = useNotificationsSwitch();
  const line = state === 'on'
    ? t('Notifications are on for this phone.')
    : state === 'off'
      ? t('Notifications are off. Turn them on so your phone rings when a machine stops.')
      : t("Notifications are blocked for this app. Allow them in your phone's settings.");
  return (
    <Panel title={t('Notifications')} icon={<Dot tone={state === 'on' ? 'good' : state === 'off' ? 'warn' : 'bad'} />}>
      <Text style={[text.sm, { color: colors.muted, marginTop: 8 }]}>{line}</Text>
      <View style={styles.buttons}>
        {state === 'off' ? (
          <Button title={busy ? t('Turning on…') : t('Turn on notifications')} loading={busy} onPress={() => void enable()} />
        ) : state === 'on' ? (
          <Button variant="secondary" title={t('Send a test')} disabled={busy} onPress={() => void test()} />
        ) : (
          <Button title={t('Open settings')} onPress={openSettings} />
        )}
      </View>
      {note ? (
        <Text accessibilityLiveRegion="polite" style={[text.sm, { color: colors.muted, marginTop: 12 }]}>
          {note === 'enable-failed'
            ? t('Could not turn on notifications. Try again.')
            : note === 'test-sent'
              ? t('Test sent. It should ring in a few seconds.')
              : t('The test could not be sent.')}
        </Text>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  prompt: { borderWidth: 1, borderColor: colors.amber200, backgroundColor: colors.amber50, borderRadius: radius.xxl, padding: 16 },
  promptTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  promptText: { color: 'rgba(120,53,15,0.8)', marginTop: 4 },
  buttons: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
