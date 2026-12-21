/**
 * Settings (the website's AlertsSettings): notifications, when an admin's phone rings, the language, the account and
 * signing out, and what to do when alerts do not arrive. The factory's own alert settings (its admins: who gets alerts
 * and how, the reminders) are the website's, opened in the web view (app/(app)/w), as the app's split has it.
 */
import { useRouter, type Href } from 'expo-router';
import { BatteryCharging, BellRing, ChevronRight, LogOut, MonitorSmartphone } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { displayOf, isShown, pageOn } from '@/lib/display';
import { canWriteFactoryDashboard } from '@/lib/internal-auth';

import { NotificationsCard, openBatterySetup } from '~/components/alerts/notifications';
import { RingRulesCard } from '~/components/alerts/ring-rules-card';
import { GRAY_100, Panel } from '~/components/alerts/simple';
import { LanguageToggle } from '~/components/language-toggle';
import { Button, Text } from '~/components/ui';
import { appBuild } from '~/lib/app-build';
import { useFormat, useT } from '~/lib/i18n';
import { useFactory, usePlants } from '~/lib/queries';
import { useSession } from '~/lib/session';
import { signOut } from '~/lib/sign-out';
import { colors, radius, text } from '~/lib/theme';

export default function AlertsSettings() {
  const { t } = useT();
  const f = useFormat();
  const build = appBuild();
  const router = useRouter();
  const session = useSession();
  const user = session.status === 'in' ? session.user : null;
  const plants = usePlants().data;
  const currentId = plants?.current ?? user?.factory_id ?? null;
  const factoryName = plants?.plants.find((p) => p.factory_id === currentId)?.name ?? currentId;
  const [signingOut, setSigningOut] = useState(false);
  // The factory's alert settings, for its admins, unless our staff switched them off (the website's FactoryAlertSettings).
  const factory = useFactory(canWriteFactoryDashboard(user) ? currentId : null).data;
  const factoryAlerts = factory ? (() => {
    const display = displayOf(factory);
    return pageOn(display, 'alerts') && isShown(display, 'alerts.mobile');
  })() : false;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <NotificationsCard />
      <RingRulesCard />

      {factoryAlerts ? (
        <Panel title={t('Alert settings')}>
          <Pressable
            testID="factory-alert-settings"
            accessibilityRole="link"
            onPress={() => router.push('/w/inbox/settings' as Href)}
            android_ripple={{ color: GRAY_100 }}
            style={styles.link}
          >
            <BellRing size={16} color={colors.muted} />
            <Text style={[text.sm, { flex: 1 }]}>{t('Alert settings')}</Text>
            <ChevronRight size={16} color={colors.slate300} />
          </Pressable>
        </Panel>
      ) : null}

      <Panel title={t('Language')}>
        <View style={{ marginTop: 12, alignItems: 'flex-start' }}>
          <LanguageToggle />
        </View>
      </Panel>

      <Panel title={t('Account')}>
        {user ? <Text style={[text.sm, { marginTop: 8 }]}>{t('Signed in as {name}', { name: user.email ?? user.username })}</Text> : null}
        {factoryName ? <Text style={[text.sm, styles.muted]}>{factoryName}</Text> : null}
        <Pressable accessibilityRole="link" onPress={() => router.push('/devices' as Href)} android_ripple={{ color: GRAY_100 }} style={styles.link}>
          <MonitorSmartphone size={16} color={colors.muted} />
          <Text style={[text.sm, { flex: 1 }]}>{t('Devices')}</Text>
          <ChevronRight size={16} color={colors.slate300} />
        </Pressable>
        <Text testID="app-build" style={[text.xs, styles.muted, { marginTop: 12 }]}>
          {`FloorBeat ${build.version}${build.update ? ` · ${build.update}${build.updatedAt ? `, ${f.dayMonth(build.updatedAt)}` : ''}` : ''}`}
        </Text>
        <Button
          variant="secondary"
          size="lg"
          style={{ marginTop: 12 }}
          icon={<LogOut size={16} color={colors.foreground} />}
          title={signingOut ? t('Signing out…') : t('Sign out')}
          disabled={signingOut}
          onPress={() => {
            setSigningOut(true);
            void signOut().finally(() => setSigningOut(false));
          }}
        />
      </Panel>

      <Panel title={t('Alerts not arriving?')}>
        <View style={{ marginTop: 8, gap: 6 }}>
          {[
            t('Keep the app on your Home Screen and notifications turned on.'),
            t('Do not swipe the app away from the recent apps list; let it stay.'),
            t('Battery saver can delay alerts: allow FloorBeat Alerts to run in the background.'),
          ].map((line) => (
            <View key={line} style={styles.bullet}>
              <Text style={[text.sm, styles.muted]}>•</Text>
              <Text style={[text.sm, styles.muted, { flex: 1 }]}>{line}</Text>
            </View>
          ))}
        </View>
        <Button
          variant="secondary"
          size="lg"
          style={{ marginTop: 16 }}
          icon={<BatteryCharging size={16} color={colors.foreground} />}
          title={t('Open battery settings')}
          onPress={openBatterySetup}
        />
      </Panel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 20, paddingBottom: 32 },
  muted: { color: colors.muted },
  link: {
    marginTop: 12, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden',
  },
  bullet: { flexDirection: 'row', gap: 8, paddingRight: 8 },
});
