/**
 * The inbox (the website's AlertsInbox): how many are new, the open questions first (each with its day), then every
 * alert by day. A fast scrolling list; pull down to refresh; asked for again every 20 seconds while it shows. Drawn at
 * once from the saved list (the home screen's bell shares it); its own skeleton only on a first start.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { useRouter, type Href } from 'expo-router';
import { BellOff } from 'lucide-react-native';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ALERTS_QUERY_KEY, dayKeyOf, dayLabel, factoriesIn } from '@/lib/alerts-app/model';
import { dayKeyToDate } from '@/lib/format';

import { AlertRow } from '~/components/alerts/alert-row';
import { PushPrompt } from '~/components/alerts/notifications';
import { GroupRow, ListHeading, Panel, SummaryCard } from '~/components/alerts/simple';
import { InboxSkeleton } from '~/components/alerts/skeletons';
import { Button, Text } from '~/components/ui';
import { alertsCalls, useInbox, useInboxPlant } from '~/lib/alerts';
import { useFormat, useT } from '~/lib/i18n';
import { inboxRows, type InboxRow } from '~/lib/inbox-rows';
import { notificationsState } from '~/lib/notifications';
import { mark } from '~/lib/perf';
import { colors, text } from '~/lib/theme';

export default function Inbox() {
  useLayoutEffect(() => mark('inbox committed'), []);
  const { t, tn } = useT();
  const f = useFormat();
  const router = useRouter();
  const queryClient = useQueryClient();
  const plant = useInboxPlant();
  const alerts = useInbox();
  const [refreshing, setRefreshing] = useState(false);
  const readAll = useMutation({
    mutationFn: () => alertsCalls.markAllRead(plant),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY }),
  });
  const items = alerts.data?.items;
  const loaded = items !== undefined;
  useLayoutEffect(() => {
    if (loaded) mark('inbox data');
  }, [loaded]);
  const rows = useMemo(() => (items ? inboxRows(items) : []), [items]);
  const many = useMemo(() => (items ? factoriesIn(items) > 1 : false), [items]);
  const open = useCallback((id: string) => router.push(`/inbox/alerts/${encodeURIComponent(id)}` as Href), [router]);

  /** A day by its name: Today, Yesterday, else its date ("7 Dec"). */
  const dayWords = useCallback((key: string) => {
    const label = dayLabel(key, new Date());
    return label === 'Today' ? t('Today') : label === 'Yesterday' ? t('Yesterday') : f.dayMonth(dayKeyToDate(key));
  }, [t, f]);

  const renderItem = useCallback(({ item, index }: { item: InboxRow; index: number }) => {
    if (item.kind === 'heading') {
      return (
        <View style={{ paddingTop: index === 0 ? 0 : 20 }}>
          <ListHeading title={item.group === 'answer' ? t('Needs your answer') : dayWords(item.day ?? '')} count={item.count} />
        </View>
      );
    }
    return (
      <GroupRow first={item.first} last={item.last}>
        <AlertRow alert={item.alert} many={many} day={item.day ? dayWords(dayKeyOf(item.alert.created_at)) : null} onOpen={open} />
      </GroupRow>
    );
  }, [t, dayWords, many, open]);

  if (alerts.isPending) return <InboxSkeleton />;
  if (!alerts.data) {
    return (
      <View style={styles.page}>
        <Panel style={styles.center}>
          <Text weight="medium" style={[text.base, { textAlign: 'center' }]}>{t('Could not load your alerts.')}</Text>
          <Button variant="secondary" title={t('Try again')} style={{ marginTop: 16 }} onPress={() => void alerts.refetch()} />
        </Panel>
      </View>
    );
  }

  const unread = alerts.data.unread_here ?? alerts.data.unread;
  const pushOn = notificationsState() === 'on';
  const header = (
    <View style={styles.header}>
      <PushPrompt />
      {unread > 0 ? (
        <SummaryCard tone="bad" badge={unread} title={tn(unread, '{count} new alert', '{count} new alerts')} subtitle={t('Tap an alert to read it.')} />
      ) : (
        <SummaryCard tone="good" title={t('All caught up')} subtitle={pushOn ? t('New alerts show here and ring your phone.') : t('New alerts show here.')} />
      )}
      {unread > 0 ? (
        <View style={styles.readAll}>
          <Button size="sm" variant="ghost" title={t('Mark all as read')} disabled={readAll.isPending} onPress={() => readAll.mutate()} />
        </View>
      ) : null}
      {rows.length === 0 ? (
        <Panel style={styles.center}>
          <BellOff size={32} color="#d1d5db" />
          <Text weight="medium" style={[text.base, { marginTop: 12 }]}>{t('No alerts yet')}</Text>
          <Text style={[text.sm, { color: colors.muted, textAlign: 'center', marginTop: 4 }]}>{t('When a machine stops or a shift starts, you will see it here.')}</Text>
        </Panel>
      ) : null}
    </View>
  );

  return (
    <FlashList
      data={rows}
      renderItem={renderItem}
      keyExtractor={(row) => row.key}
      getItemType={(row) => row.kind}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void alerts.refetch().finally(() => setRefreshing(false));
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16 },
  list: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
  header: { gap: 20, marginBottom: 20 },
  readAll: { marginTop: -12, alignItems: 'flex-end' },
  center: { alignItems: 'center', paddingVertical: 32 },
});
