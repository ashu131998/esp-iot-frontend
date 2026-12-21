/**
 * No network (as 3.0.1's offline screen, Offline.kt): said in all three languages at once, with a way to try again; the
 * screen tries by itself the moment the phone is back on a network, and meanwhile after 2, 4, 8, 16 s, then every 30 s.
 */
import NetInfo from '@react-native-community/netinfo';
import { WifiOff } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useT } from '~/lib/i18n';
import { colors, text } from '~/lib/theme';

import { Button, Text } from './ui';

const TITLES = ['You are offline', 'आप ऑफ़लाइन हैं', 'તમે ઑફલાઇન છો'];
const WAITS_S = [2, 4, 8, 16, 30];

export function Offline({ onRetry, detail }: { onRetry: () => void; detail?: string | null }) {
  const { t } = useT();
  const tries = useRef(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      const wait = WAITS_S[Math.min(tries.current, WAITS_S.length - 1)];
      timer = setTimeout(() => {
        tries.current += 1;
        onRetry();
        schedule();
      }, wait * 1000);
    };
    schedule();
    let first = true;
    const stop = NetInfo.addEventListener((net) => {
      if (first) {
        first = false;   // the listener's first call is the state as it is, not a change
        return;
      }
      if (net.isConnected && net.isInternetReachable !== false) onRetry();
    });
    return () => {
      if (timer) clearTimeout(timer);
      stop();
    };
  }, [onRetry]);
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <WifiOff size={40} color={colors.slate400} />
      <View style={{ gap: 2, alignItems: 'center' }}>
        {TITLES.map((title, i) => (
          <Text key={title} weight={i === 0 ? 'semibold' : 'regular'} style={i === 0 ? text.lg : [text.base, { color: colors.muted }]}>{title}</Text>
        ))}
      </View>
      <Text style={[text.sm, { color: colors.muted, textAlign: 'center' }]}>{t('FloorBeat will show once the phone is back on the network.')}</Text>
      <Button title={t('Try again')} onPress={onRetry} />
      <Text style={[text.xs, { color: colors.slate400, textAlign: 'center' }]}>{t('FloorBeat tries again by itself.')}</Text>
      {detail ? <Text style={[text.xs, { color: colors.slate400, textAlign: 'center' }]}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32, backgroundColor: colors.background },
});
