/**
 * A page of the website in the app's web view (every page the app does not draw itself yet: lib/links.ts). Signed in
 * with the web view's own session (lib/web-session.ts: a hand-off the first time), with 3.0.1's bridge for the page
 * (lib/web-bridge.ts), the back button asking the page first, links to the app's own pages opened by the app, other
 * sites, phone numbers and emails opened outside, and the offline screen when the network fails. A skeleton covers
 * the screen from the tap until the page has drawn.
 */
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { BackHandler, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebViewBase, { type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { isLocale } from '@/lib/i18n/locale';

import FloorBeatNative from '../../modules/floorbeat-native';
import { APP_URL, APP_VERSION } from '~/lib/config';
import { useT } from '~/lib/i18n';
import { isNativePage, pageOfLink, pathOnly } from '~/lib/links';
import { askNotifications, notificationsState } from '~/lib/notifications';
import { NATIVE_PAGES, bridgeScript, deliverScript } from '~/lib/web-bridge';
import { mark } from '~/lib/perf';
import { handoffUrl, webSignedIn } from '~/lib/web-session';
import { colors } from '~/lib/theme';

import { Offline } from './offline';
import { PageSkeleton } from './page-skeleton';

/** The mark the website reads to know it is inside the app (src/lib/alerts-app/native.ts nativeAppVersion). */
const UA_MARK = `FloorBeatAlerts/${APP_VERSION} (Android)`;
/** How long the page has to answer the back button before the app goes back itself. */
const BACK_WAIT_MS = 400;

/** What the app calls on the web view (react-native-webview's own methods). */
type WebViewHandle = { injectJavaScript(script: string): void; goBack(): void };
/** The web view with its ref typed (the package types it as a function component without one). */
const WebView = WebViewBase as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

type Phase = { kind: 'opening' } | { kind: 'page'; uri: string } | { kind: 'offline'; detail: string | null };

/**
 * `webOnly`: the page is one the app draws itself, opened here as the website's on purpose (app/(app)/w): it, and only
 * it, is not handed back to the app.
 */
export function WebPage({ path, webOnly = false }: { path: string; webOnly?: boolean }) {
  const router = useRouter();
  const { setLocale } = useT();
  const view = useRef<WebViewHandle>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'opening' });
  const [drawn, setDrawn] = useState(false);
  const canGoBack = useRef(false);
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handoffs = useRef(0);
  const own = useMemo(() => pathOnly(path), [path]);
  const script = useMemo(
    () => bridgeScript(webOnly ? { ...NATIVE_PAGES, allow: [own] } : NATIVE_PAGES),
    [webOnly, own],
  );

  /** Opens the page: straight when the web view is signed in, else through a hand-off. */
  const open = useCallback(async (forceHandoff = false) => {
    setDrawn(false);
    try {
      if (!forceHandoff && webSignedIn()) {
        setPhase({ kind: 'page', uri: `${APP_URL}${path}` });
        return;
      }
      handoffs.current += 1;
      setPhase({ kind: 'page', uri: await handoffUrl(path) });
    } catch (err) {
      setPhase({ kind: 'offline', detail: err instanceof Error ? err.message : null });
    }
  }, [path]);

  useLayoutEffect(() => mark('web skeleton committed'), []);
  useEffect(() => {
    if (drawn) mark('web page drawn');
  }, [drawn]);

  // The page is opened once the screen is up (its skeleton is already drawn).
  useEffect(() => {
    void open();
  }, [open]);

  const goOutOfPage = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/' as Href);
  }, [router]);

  // The back button: the page first (an open sheet or menu closes), then the page's own history, then the app.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (phase.kind !== 'page' || !drawn) {
          goOutOfPage();
          return true;
        }
        view.current?.injectJavaScript('window.__floorbeatBack && window.__floorbeatBack(); true;');
        if (backTimer.current) clearTimeout(backTimer.current);
        backTimer.current = setTimeout(() => {
          backTimer.current = null;
          if (canGoBack.current) view.current?.goBack();
          else goOutOfPage();
        }, BACK_WAIT_MS);
        return true;
      });
      return () => sub.remove();
    }, [phase.kind, drawn, goOutOfPage]),
  );

  const reply = useCallback((id: unknown, result: unknown) => {
    view.current?.injectJavaScript(deliverScript({ id, result }));
  }, []);

  /** The page's bridge calls (3.0.1's Bridge.kt calls, answered the same way). */
  const answer = useCallback(async (m: { id?: unknown; call?: unknown; locale?: unknown }) => {
    const id = m.id;
    try {
      switch (m.call) {
        case 'hello':
          return reply(id, FloorBeatNative.hello());
        case 'notifications':
          return reply(id, { state: notificationsState() });
        case 'askNotifications':
          return reply(id, { state: await askNotifications() });
        case 'openNotificationSettings':
          return reply(id, { ok: FloorBeatNative.openNotificationSettings() });
        case 'installation':
          return reply(id, { fid: await FloorBeatNative.installation() });
        case 'setLanguage':
          if (isLocale(m.locale)) setLocale(m.locale);
          return reply(id, { ok: true });
        case 'openBatterySettings':
          return reply(id, { ok: FloorBeatNative.openBatterySettings() });
        case 'openAutostartSettings':
          return reply(id, { ok: FloorBeatNative.openAutostartSettings() });
        default:
          return reply(id, { error: 'unknown call' });
      }
    } catch {
      return reply(id, null);
    }
  }, [reply, setLocale]);

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    let m: { type?: string; path?: string; replace?: boolean; handled?: boolean } & Record<string, unknown>;
    try {
      m = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'bridge') void answer(m as { id?: unknown; call?: unknown; locale?: unknown });
    else if (m.type === 'navigate' && typeof m.path === 'string') {
      if (m.replace) router.replace(m.path as Href);
      else router.push(m.path as Href);
    } else if (m.type === 'back') {
      if (m.handled && backTimer.current) {
        clearTimeout(backTimer.current);
        backTimer.current = null;
      }
    } else if (m.type === 'ready') setDrawn(true);
    else if (m.type === 'signed-out' && handoffs.current < 2) void open(true);
  }, [answer, open, router]);

  /** Where a link goes: one of the app's own drawn pages → the app; the website → here; anything else → outside. */
  const onShouldStart = useCallback((req: ShouldStartLoadRequest) => {
    const url = req.url;
    if (url.startsWith('about:') || url.startsWith('data:') || url.startsWith('blob:')) return true;
    if (url === APP_URL || url.startsWith(`${APP_URL}/`)) {
      const page = pageOfLink(url);
      if (page && isNativePage(page) && !(webOnly && pathOnly(page) === own)) {
        router.push(page as Href);
        return false;
      }
      return true;
    }
    void Linking.openURL(url).catch(() => undefined);
    return false;
  }, [router, webOnly, own]);

  const onNavigation = useCallback((nav: WebViewNavigation) => {
    canGoBack.current = nav.canGoBack;
  }, []);

  // The page says when it is ready (lib/web-bridge.ts); should it never say (an error page), the skeleton goes 7 s
  // after the page loaded.
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onLoadEnd = useCallback(() => {
    if (fallback.current) clearTimeout(fallback.current);
    fallback.current = setTimeout(() => setDrawn(true), 7000);
  }, []);
  useEffect(() => () => {
    if (fallback.current) clearTimeout(fallback.current);
  }, []);

  const source = useMemo(() => (phase.kind === 'page' ? { uri: phase.uri } : null), [phase]);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      {phase.kind === 'offline' ? (
        <Offline onRetry={() => void open()} detail={phase.detail} />
      ) : (
        <View style={styles.screen}>
          {source ? (
            <WebView
              ref={view}
              source={source}
              style={styles.web}
              applicationNameForUserAgent={UA_MARK}
              injectedJavaScriptBeforeContentLoaded={script}
              onMessage={onMessage}
              onShouldStartLoadWithRequest={onShouldStart}
              onNavigationStateChange={onNavigation}
              onLoadEnd={onLoadEnd}
              onError={(e) => setPhase({ kind: 'offline', detail: e.nativeEvent.description ?? null })}
              setSupportMultipleWindows={false}
              mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
              allowsBackForwardNavigationGestures={false}
              overScrollMode="never"
              textZoom={100}
              domStorageEnabled
              cacheEnabled
              allowFileAccess={false}
              webviewDebuggingEnabled={__DEV__}
            />
          ) : null}
          {!drawn ? <PageSkeleton /> : null}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  web: { flex: 1, backgroundColor: colors.background },
});
