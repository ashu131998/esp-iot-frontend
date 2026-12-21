/**
 * The web view made ready before anyone needs it: a few seconds after the app is up, an invisible web view signs the
 * website in (the hand-off, when it has no session yet) and opens a connection to it, then goes. The first website page
 * then opens without starting the browser engine, a hand-off or a new connection (measured on stage 2026-12-21: about
 * 5.3 s for the first Dashboard open on a cold app, 3–3.9 s once warm). Once per app run; never when offline.
 */
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import WebViewBase, { type WebViewProps } from 'react-native-webview';

import { APP_URL, APP_VERSION } from '~/lib/config';
import { handoffUrl, webSignedIn } from '~/lib/web-session';

const WebView = WebViewBase as unknown as ComponentType<WebViewProps>;
const AFTER_MS = 2500;
/** A small page of the website that needs a session: it keeps the web view's session fresh too. */
const PING = '/api/auth/me';

let warmed = false;

export function WebWarmup() {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    if (warmed) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const net = await NetInfo.fetch().catch(() => null);
        if (cancelled || net?.isConnected === false) return;
        warmed = true;
        try {
          const next = webSignedIn() ? `${APP_URL}${PING}` : await handoffUrl(PING);
          if (!cancelled) setUri(next);
        } catch {
          warmed = false;   // tried again at the next start
        }
      })();
    }, AFTER_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  if (!uri) return null;
  return (
    <View style={styles.hidden} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <WebView
        source={{ uri }}
        applicationNameForUserAgent={`FloorBeatAlerts/${APP_VERSION} (Android)`}
        onLoadEnd={() => setUri(null)}
        onError={() => setUri(null)}
        setSupportMultipleWindows={false}
        javaScriptEnabled={false}
        cacheEnabled
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 },
});
