/**
 * One alert (the website's AlertDetail): what happened, where and when, and the answers it asks for; a camera's, its
 * picture and the camera live; marked read on opening. Drawn at once from the inbox's row or from the alert's push
 * (lib/alerts.ts useAlert), then checked with the server.
 *
 * Why a machine stopped is picked and then submitted (components/alerts/reason-choice.tsx): the reason is given once,
 * on any one of the stop's alerts, and cannot be changed after. The other questions (which configuration, who fixed
 * it) are answered with one tap.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { CheckCircle2, ChevronLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AlertsApiError, answeredAlready } from '@/lib/alerts-app/api-error';
import { ALERTS_QUERY_KEY, alertQueryKey, asksQuestion, cameraOf, optionsOf, severityTone, typeLabel } from '@/lib/alerts-app/model';
import type { AlertOption, MyAlert } from '@/lib/alerts-app/types';
import { alertWords, reasonWords } from '@/lib/alerts-app/view';
import { formatFullDateTime } from '@/lib/format';

import { AlertCameraCard } from '~/components/alerts/alert-camera';
import { ReasonChoice } from '~/components/alerts/reason-choice';
import { Dot, Panel } from '~/components/alerts/simple';
import { AlertSkeleton } from '~/components/alerts/skeletons';
import { Button, Text } from '~/components/ui';
import { alertsCalls, readSent, useAlert } from '~/lib/alerts';
import { useT } from '~/lib/i18n';
import { colors, text } from '~/lib/theme';

export default function AlertPage() {
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
  return <AlertDetail key={id} id={id} />;
}

function AlertDetail({ id }: { id: string }) {
  const tr = useT();
  const { t } = tr;
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useAlert(id);
  const alert = query.data;
  const backToInbox = () => router.navigate('/inbox' as Href);

  // Opening the alert reads it: once per alert, without waiting; a send that failed is forgotten, so opening the
  // alert again tries again.
  const { mutate: sendRead } = useMutation({
    mutationFn: () => alertsCalls.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY }),
    onError: () => { readSent.delete(id); },
  });
  useEffect(() => {
    if (alert && !alert.read_at && !readSent.has(alert.notification_id)) {
      readSent.add(alert.notification_id);
      sendRead();
    }
  }, [alert, sendRead]);

  const [answer, setAnswer] = useState<{ label: string; ack: string | null } | null>(null);
  const reply = useMutation({
    mutationFn: (option: AlertOption) => alertsCalls.reply(id, option.id),
    onSuccess: (result, option) => {
      setAnswer({ label: result.resolution || option.label, ack: result.message ?? null });
      void queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: alertQueryKey(id) });
    },
    onError: (error) => {
      // Answered first by someone else (on their own copy of the alert, or the dashboard): theirs is the answer.
      const given = answeredAlready(error);
      if (given) setAnswer({ label: given, ack: null });
      void queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: alertQueryKey(id) });
    },
  });

  if (query.isPending) return <AlertSkeleton />;
  if (!alert) {
    const gone = query.error instanceof AlertsApiError && query.error.status === 404;
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <BackLink label={t('Back to inbox')} onPress={backToInbox} />
        <Panel style={styles.center}>
          <Text weight="medium" style={[text.base, { textAlign: 'center' }]}>{gone ? t('This alert is not here any more.') : t('Something went wrong')}</Text>
          {!gone ? <Button variant="secondary" title={t('Try again')} style={{ marginTop: 16 }} onPress={() => void query.refetch()} /> : null}
        </Panel>
      </ScrollView>
    );
  }

  const options = optionsOf(alert);
  const answered = answer?.label ?? alert.resolution;
  const open = asksQuestion(alert) && !answer;
  const replyError = reply.error instanceof AlertsApiError ? reply.error : null;
  const words = alertWords(alert, tr);
  const isReason = alert.payload?.kind === 'downtime_reason';
  const camera = cameraOf(alert);

  return (
    <ScrollView contentContainerStyle={styles.page} testID="alert-detail">
      <BackLink label={t('Back to inbox')} onPress={backToInbox} />

      <Panel>
        <View style={styles.kind}>
          <Dot tone={severityTone(alert)} />
          <KindLabel alert={alert} />
        </View>
        <Text weight="semibold" style={[text.xl, { marginTop: 8 }]} accessibilityRole="header">{words.title}</Text>
        {alert.machine_name || alert.factory_name ? (
          <Text style={[text.sm, styles.muted, { marginTop: 4 }]}>{[alert.machine_name, alert.factory_name].filter(Boolean).join(' · ')}</Text>
        ) : null}
        <Text style={[text.sm, styles.muted, { marginTop: 2 }]}>{formatFullDateTime(alert.created_at, 'en')}</Text>
        <Text style={styles.body} selectable>{words.body ?? alert.message}</Text>
      </Panel>

      {camera ? <AlertCameraCard alertId={alert.notification_id} camera={camera} /> : null}

      {open || answered ? (
        <Panel title={t('Your answer')}>
          {open && !words.body && alert.payload?.prompt ? (
            <Text style={[text.sm, styles.muted, { marginTop: 4 }]}>{String(alert.payload.prompt)}</Text>
          ) : null}
          {open && isReason ? (
            <View style={{ marginTop: 12 }}>
              <ReasonChoice options={options} pending={reply.isPending} onSubmit={(option) => reply.mutate(option)} />
            </View>
          ) : open ? (
            <View style={{ marginTop: 12, gap: 8 }}>
              {options.map((option) => (
                <Button
                  key={option.id}
                  variant="secondary"
                  size="lg"
                  style={styles.option}
                  textStyle={{ textAlign: 'left', flex: 1 }}
                  title={option.label}
                  disabled={reply.isPending}
                  onPress={() => reply.mutate(option)}
                />
              ))}
            </View>
          ) : (
            <View style={styles.answered}>
              <CheckCircle2 size={20} color={colors.emerald700} />
              <Text style={[text.base, { color: colors.emerald700, flex: 1 }]}>
                {t('Answered: {answer}', { answer: isReason && answered ? reasonWords(answered, t) : answered })}
              </Text>
            </View>
          )}
          {answer?.ack ? <Text style={[text.sm, styles.muted, { marginTop: 8 }]}>{answer.ack}</Text> : null}
          {reply.isPending && !isReason ? <Text style={[text.sm, styles.muted, { marginTop: 8 }]}>{t('Sending…')}</Text> : null}
          {reply.isError ? (
            <Text accessibilityRole="alert" style={[text.sm, { marginTop: 8, color: replyError?.status === 409 ? colors.muted : colors.red600 }]}>
              {replyError?.status === 409
                ? (isReason ? t('Someone already gave the reason. It cannot be changed.') : t('Someone already answered this one.'))
                : t('Could not send your answer. Try again.')}
            </Text>
          ) : null}
        </Panel>
      ) : null}
    </ScrollView>
  );
}

/** What kind of alert it is, in the person's language. */
function KindLabel({ alert }: { alert: Pick<MyAlert, 'type'> }) {
  const { t } = useT();
  const label = (() => {
    switch (typeLabel(alert.type)) {
      case 'Machine stopped': return t('Machine stopped');
      case 'Machine running again': return t('Machine running again');
      case 'Shift reminder': return t('Shift reminder');
      case 'Camera': return t('Camera');
      case 'Test alert': return t('Test alert');
      default: return t('Alert');
    }
  })();
  return <Text weight="medium" style={[text.xs, styles.muted, styles.caps]}>{label}</Text>;
}

function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8} style={styles.back}>
      <ChevronLeft size={16} color={colors.muted} />
      <Text style={[text.sm, styles.muted]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 16, paddingBottom: 32 },
  muted: { color: colors.muted },
  caps: { textTransform: 'uppercase', letterSpacing: 0.6 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { marginTop: 16, fontSize: 15, lineHeight: 24 },
  center: { alignItems: 'center', paddingVertical: 32 },
  option: { justifyContent: 'flex-start', minHeight: 48 },
  answered: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
});
