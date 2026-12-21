/**
 * The Alerts app's frame on a phone (the website's AppFrame, phone part): a slim bar on top with the way back to the
 * app's home screen, "Alerts", the plant's name (a company's admin inside one plant) and the unread count; and the
 * app's pages as big tabs at the bottom: Inbox (a red dot while something is unread), the Stop summary (the factory's
 * admins) and Settings.
 */
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { BellRing, ClipboardList, LayoutGrid, Settings as SettingsIcon, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '~/components/ui';
import { useT } from '~/lib/i18n';
import { colors, radius, text } from '~/lib/theme';

export function AlertsTopBar({ plant, unread, onHome }: { plant: string | null; unread: number; onHome: () => void }) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.top, { paddingTop: insets.top }]}>
      <View style={styles.topRow}>
        <Pressable
          testID="alerts-home"
          accessibilityRole="button"
          accessibilityLabel={t('Home')}
          onPress={onHome}
          android_ripple={{ color: colors.slate100, borderless: true }}
          style={styles.home}
        >
          <LayoutGrid size={20} color={colors.foreground} />
        </Pressable>
        <Text weight="semibold" style={text.base}>{t('Alerts')}</Text>
        <View style={styles.topEnd}>
          {plant ? <Text style={[text.sm, styles.plant]} numberOfLines={1}>{plant}</Text> : null}
          {unread > 0 ? (
            <View style={styles.count} accessibilityLabel={t('{count} unread', { count: unread })}>
              <Text weight="semibold" style={[text.xs, { color: '#fff' }]}>{unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

type Tab = { route: string; label: string; Icon: LucideIcon; active: boolean; dot?: boolean };

/** The Alerts app's pages as its bottom bar names them: the alert's own page counts as the Inbox. */
export type AlertsTabName = 'index' | 'stops' | 'settings';

/**
 * The bottom bar as it looks: the app's pages as big tabs. `onOpen` absent: the bar is only drawn (the cover while a
 * plant is opened, components/alerts/skeletons.tsx: the same bar the Alerts screen then has, so nothing moves).
 */
export function AlertsTabs({ current, showStops, unread, onOpen }: {
  current: AlertsTabName;
  showStops: boolean;
  unread: number;
  onOpen?: (route: AlertsTabName) => void;
}) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const tabs: Array<Tab & { route: AlertsTabName }> = [
    { route: 'index', label: t('Inbox'), Icon: BellRing, active: current === 'index', dot: unread > 0 },
    ...(showStops ? [{ route: 'stops' as const, label: t('Stop summary'), Icon: ClipboardList, active: current === 'stops' }] : []),
    { route: 'settings', label: t('Settings'), Icon: SettingsIcon, active: current === 'settings' },
  ];
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('Main pages')} style={[styles.bar, { paddingBottom: insets.bottom }]}>
      {tabs.map(({ route, label, Icon, active, dot }) => (
        <Pressable
          key={route}
          testID={`alerts-tab-${route}`}
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
          accessibilityLabel={label}
          disabled={!onOpen}
          onPress={() => onOpen?.(route)}
          android_ripple={{ color: colors.slate100, borderless: true }}
          style={styles.tab}
        >
          <View>
            <Icon size={20} color={active ? colors.primary : colors.muted} />
            {dot ? <View style={styles.dot} /> : null}
          </View>
          <Text weight="medium" style={[styles.label, { color: active ? colors.primary : colors.muted }]} numberOfLines={1}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The bottom bar of the Alerts' tab navigator (its tabBar): the alert's own page counts as the Inbox. */
export function AlertsTabBar({ state, navigateToTab, showStops, unread }: BottomTabBarProps & { showStops: boolean; unread: number }) {
  const name = state.routes[state.index]?.name;
  const onAlert = name === 'alerts/[id]';
  const current: AlertsTabName = name === 'stops' ? 'stops' : name === 'settings' ? 'settings' : 'index';
  return (
    <AlertsTabs
      current={current}
      showStops={showStops}
      unread={unread}
      onOpen={(route) => {
        if (route === current && !onAlert) return;
        const target = state.routes.find((r) => r.name === route);
        if (target) navigateToTab(target.key);
      }}
    />
  );
}

const styles = StyleSheet.create({
  top: { backgroundColor: 'rgba(255,255,255,0.97)', borderBottomWidth: 1, borderBottomColor: colors.border },
  topRow: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  home: { marginLeft: -8, width: 40, height: 40, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center' },
  topEnd: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  plant: { color: colors.muted, flexShrink: 1 },
  count: { backgroundColor: colors.red500, borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 2 },
  bar: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.97)', borderTopWidth: 1, borderTopColor: colors.border },
  tab: { flex: 1, minWidth: 0, height: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 11, lineHeight: 14, paddingHorizontal: 4 },
  dot: {
    position: 'absolute', right: -6, top: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.red500,
    borderWidth: 2, borderColor: '#fff',
  },
});
