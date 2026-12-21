/**
 * The Alerts app (the website's AlertsAppShell, on a phone): the slim top bar (back to the app's home screen, "Alerts",
 * the plant, the unread count) and the bottom tabs: Inbox, the Stop summary (the factory's admins), Settings. An alert's
 * own page is a page of the Inbox tab; the back button goes from any of them to the inbox, and from the inbox to the
 * home screen, also for an alert opened straight from a notification. Every tab switches at once: each screen draws
 * from what the phone holds (or its own skeleton) on the tap's frame.
 */
import { useRouter, type Href } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';

import { isMultiPlant, plantName } from '@/lib/plants';

import { AlertsTabBar, AlertsTopBar } from '~/components/alerts/frame';
import { useInbox, useInboxPlant, useStopsTab } from '~/lib/alerts';
import { usePlants } from '~/lib/queries';
import { colors } from '~/lib/theme';

export const unstable_settings = { anchor: 'index' };

export default function AlertsLayout() {
  const router = useRouter();
  const inbox = useInbox();
  // inside a plant's Alerts (a company's admin): that plant's count here; the app's bell keeps every plant's
  const unread = inbox.data?.unread_here ?? inbox.data?.unread ?? 0;
  const stops = useStopsTab();
  const plants = usePlants().data?.plants ?? [];
  const here = useInboxPlant();
  const plant = isMultiPlant(plants) && here ? plantName(plants, here) || null : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AlertsTopBar plant={plant} unread={unread} onHome={() => router.dismissTo('/' as Href)} />
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <AlertsTabBar {...props} showStops={stops.show} unread={unread} />}
        screenOptions={{ headerShown: false, lazy: true, freezeOnBlur: true, sceneStyle: { backgroundColor: colors.background } }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="stops" />
        <Tabs.Screen name="settings" />
        <Tabs.Screen name="alerts/[id]" />
      </Tabs>
    </View>
  );
}
