/**
 * The signed-in app: its screens, and what runs while it is open: this phone's push registered for the person (every
 * start, at most once an hour, and whenever Firebase announces a new id: lib/push.ts), and an alert pushed while the app is open refreshing
 * the alerts at once.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import FloorBeatNative from '../../../modules/floorbeat-native';
import { WebWarmup } from '~/components/web-warmup';
import { useT } from '~/lib/i18n';
import { INSTANT_PARAM } from '~/lib/links';
import { onFidAnnounced, registerPush } from '~/lib/push';
import { warmFormatters } from '~/lib/warm-up';
import { colors } from '~/lib/theme';

export const unstable_settings = { anchor: 'index' };

/** Whether a page was opened in place: the parameter on it, or on the page inside it (a nested app's first page). */
function openedInPlace(params: unknown): boolean {
  const p = params as { [INSTANT_PARAM]?: string; params?: { [INSTANT_PARAM]?: string } } | undefined;
  return Boolean(p?.[INSTANT_PARAM] ?? p?.params?.[INSTANT_PARAM]);
}

export default function AppLayout() {
  const queryClient = useQueryClient();
  const { locale } = useT();
  // Once the first screen is up: the formatters every screen uses, built ahead (lib/warm-up.ts).
  useEffect(() => {
    const timer = setTimeout(() => warmFormatters(locale), 400);
    return () => clearTimeout(timer);
  }, [locale]);
  useEffect(() => {
    void registerPush();
    const push = FloorBeatNative.addListener('onPush', () => {
      void queryClient.invalidateQueries({ queryKey: ['me-alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['me-alert'] });
    });
    const fid = FloorBeatNative.addListener('onInstallation', (event) => onFidAnnounced(event.value));
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') void registerPush();
    });
    return () => {
      push.remove();
      fid.remove();
      app.remove();
    };
  }, [queryClient]);
  return (
    <>
      <Stack
        screenOptions={({ route }) => ({
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          // A page opened in place (a plant's app, under its own skeleton already: components/plants.tsx) does not slide.
          animation: openedInPlace(route.params) ? 'none' : 'slide_from_right',
        })}
      />
      <WebWarmup />
    </>
  );
}
