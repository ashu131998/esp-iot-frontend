/**
 * A camera alert (the website's AlertCameraCard; the owner, 2026-11-21: "in the camera alert i want image as well as
 * check camera within the app"): the picture sent with the alert, and the camera live on a tap, without leaving the
 * app. The live view runs only while it is open (it uses the factory's internet) and stays at the camera's own rate
 * (2 frames a second: reliability over smoothness). Its stream is an MJPEG, which only a web view plays, so it plays in
 * a small one; the back button closes it first.
 */
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { Play, Video } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import WebView from 'react-native-webview';

import type { AlertCamera } from '@/lib/alerts-app/model';
import { liveRefusal } from '@/lib/live';

import { Button, Text } from '~/components/ui';
import { alertPictureUri, alertsCalls } from '~/lib/alerts';
import { streamPage } from '~/lib/live-page';
import { useT } from '~/lib/i18n';
import { session } from '~/lib/session';
import { colors, radius, text } from '~/lib/theme';

import { Panel } from './simple';

export function AlertCameraCard({ alertId, camera }: { alertId: string; camera: AlertCamera }) {
  const { t } = useT();
  const [watching, setWatching] = useState(false);
  // The back button closes the live view first (as the website's holdBack in the 3.0.1 app).
  useFocusEffect(
    useCallback(() => {
      if (!watching) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setWatching(false);
        return true;
      });
      return () => sub.remove();
    }, [watching]),
  );
  return (
    <View style={{ gap: 12 }}>
      {camera.picture ? <AlertPicture alertId={alertId} /> : null}
      {watching ? (
        <Panel style={{ padding: 16 }}>
          <View style={styles.liveHead}>
            <Text weight="semibold" style={text.sm}>{t('Live view')}</Text>
            <Button size="sm" variant="ghost" title={t('Close')} onPress={() => setWatching(false)} />
          </View>
          <AlertLive alertId={alertId} />
        </Panel>
      ) : (
        <Button size="lg" style={{ minHeight: 48 }} icon={<Video size={20} color="#fff" />} title={t('Check camera')} onPress={() => setWatching(true)} />
      )}
    </View>
  );
}

/** The picture sent with the alert, behind the session (the access token goes with the request); a plain line when missing. */
function AlertPicture({ alertId }: { alertId: string }) {
  const { t } = useT();
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'shown' | 'missing'>('loading');
  useEffect(() => {
    let live = true;
    session.accessToken()
      .then((value) => {
        if (!live) return;
        if (value) setToken(value);
        else setState('missing');
      })
      .catch(() => {
        if (live) setState('missing');
      });
    return () => {
      live = false;
    };
  }, []);
  const source = useMemo(
    () => (token ? { uri: alertPictureUri(alertId), headers: { Authorization: `Bearer ${token}` }, cacheKey: `alert-picture-${alertId}` } : null),
    [alertId, token],
  );
  if (state === 'missing') {
    return (
      <Panel style={{ paddingVertical: 16 }}>
        <Text style={[text.sm, { color: colors.muted }]}>{t('The picture of this alert is not available.')}</Text>
      </Panel>
    );
  }
  return (
    <View style={styles.picture}>
      {source ? (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
          accessibilityLabel={t("The camera's picture of this alert")}
          onLoad={() => setState('shown')}
          onError={() => setState('missing')}
        />
      ) : null}
      {state === 'loading' ? (
        <View style={styles.pictureNote} pointerEvents="none">
          <Text style={[text.sm, { color: 'rgba(255,255,255,0.8)' }]}>{t('Loading the picture…')}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The camera live: started once each session (a fresh link each time), its frames counted while it plays. */
function AlertLive({ alertId }: { alertId: string }) {
  const { t } = useT();
  const [run, setRun] = useState(0);
  const start = useQuery({
    queryKey: ['me-alert-live', alertId, run],
    queryFn: () => alertsCalls.startLive(alertId),
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
    meta: { persist: false },
  });
  const status = useQuery({
    queryKey: ['me-alert-live-status', alertId],
    queryFn: ({ signal }) => alertsCalls.liveStatus(alertId, signal),
    enabled: start.isSuccess,
    refetchInterval: 3_000,
    meta: { persist: false },
  });

  if (start.isPending) {
    return (
      <View style={{ gap: 12 }}>
        <View style={styles.stream}>
          <Text style={[text.sm, { color: 'rgba(255,255,255,0.8)' }]}>{t('Starting the camera…')}</Text>
        </View>
        <View style={{ height: 20 }} />
        <Text style={[text.xs, { color: colors.muted }]}>{t("It streams only while this is open, so the factory's internet is not used up.")}</Text>
      </View>
    );
  }
  if (start.isError) {
    const why = liveRefusal(start.error);
    return (
      <View style={styles.refusal} accessibilityRole="alert">
        <Text style={[text.sm, { color: '#92400e' }]}>
          {why === 'update-firmware'
            ? t('Update the camera to firmware 2.9.5 for the live view.')
            : why === 'offline' ? t('The camera is offline: the live view works once it is back.') : start.error.message}
        </Text>
      </View>
    );
  }
  return (
    <LiveStream
      key={run}
      src={start.data.stream}
      sessionS={start.data.session_s}
      fps={status.data?.fps ?? 0}
      onAgain={() => setRun(run + 1)}
    />
  );
}

function LiveStream({ src, sessionS, fps, onAgain }: { src: string; sessionS: number; fps: number; onAgain: () => void }) {
  const { t } = useT();
  const [seen, setSeen] = useState(false);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setEnded(true), sessionS * 1000);
    return () => clearTimeout(timer);
  }, [sessionS]);
  const flowing = fps > 0;
  const page = useMemo(() => ({ html: streamPage(src), baseUrl: src }), [src]);

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.streamBox}>
        {ended ? (
          <View style={styles.stream}>
            <Text style={[text.sm, { color: 'rgba(255,255,255,0.9)', textAlign: 'center' }]}>
              {t("Paused after {count} minutes to save the factory's internet.", { count: Math.round(sessionS / 60) })}
            </Text>
            <Button size="sm" icon={<Play size={16} color="#fff" />} title={t('Keep watching')} onPress={onAgain} style={{ marginTop: 12 }} />
          </View>
        ) : (
          <>
            <WebView
              source={page}
              originWhitelist={['*']}
              style={styles.web}
              scrollEnabled={false}
              overScrollMode="never"
              javaScriptEnabled
              domStorageEnabled={false}
              cacheEnabled={false}
              onMessage={() => setSeen(true)}
              accessibilityLabel={t('Live view')}
            />
            {!seen && !flowing ? (
              <View style={[StyleSheet.absoluteFill, styles.stream]} pointerEvents="none">
                <Text style={[text.sm, { color: 'rgba(255,255,255,0.8)' }]}>{t('Waiting for the camera…')}</Text>
              </View>
            ) : null}
          </>
        )}
      </View>
      {!ended ? (
        <View style={styles.statusRow}>
          {flowing ? (
            <>
              <View style={styles.liveDot} />
              <Text style={text.sm}>{t('Live · {fps} a second', { fps: String(fps) })}</Text>
            </>
          ) : (
            <Text style={[text.sm, { color: colors.muted }]}>{t('Waiting for the camera…')}</Text>
          )}
        </View>
      ) : null}
      <Text style={[text.xs, { color: colors.muted }]}>{t("It streams only while this is open, so the factory's internet is not used up.")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  liveHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  picture: {
    width: '100%', aspectRatio: 4 / 3, backgroundColor: '#000', borderRadius: radius.xxl, overflow: 'hidden',
    borderWidth: 1, borderColor: '#f3f4f6',
  },
  pictureNote: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  streamBox: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#000', borderRadius: radius.xl, overflow: 'hidden' },
  stream: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#000', borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', padding: 16 },
  web: { flex: 1, backgroundColor: '#000' },
  refusal: { backgroundColor: colors.amber50, borderRadius: radius.md, padding: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.red600 },
});
