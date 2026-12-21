/**
 * The app's root: the saved data read back before the first frame (lib/query.ts), the language, and who is signed in.
 * Signed out, the only screen is the sign-in (with the language first, on a first start); signed in, the app.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { BootScreen } from '~/components/boot-screen';
import { adoptLanguage, adoptSession, canAdoptSession } from '~/lib/adopt';
import { postOpen } from '~/lib/api';
import { LocaleProvider } from '~/lib/i18n';
import { keepCacheSaved, queryClient, restoreCache } from '~/lib/query';
import { useSession } from '~/lib/session';
import { colors } from '~/lib/theme';

// Before the first frame: the last data each screen showed, and (after the update from 3.0.1) the old app's language.
restoreCache();
adoptLanguage();

/** Signed out, but the old app's web view was signed in: that session carries over (once, a few seconds at most). */
function useAdoptedSession(): boolean {
  const [adopting, setAdopting] = useState(canAdoptSession);
  useEffect(() => {
    if (!adopting) return undefined;
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        setAdopting(false);
      }
    };
    const timer = setTimeout(finish, 8000);
    void adoptSession(postOpen).finally(finish);
    return () => clearTimeout(timer);
  }, [adopting]);
  return adopting;
}

function Root() {
  const session = useSession();
  const adopting = useAdoptedSession();
  useEffect(() => keepCacheSaved(), []);
  if (adopting) return <BootScreen />;
  const signedIn = session.status === 'in';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <StatusBar style="dark" />
          <Root />
        </LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
