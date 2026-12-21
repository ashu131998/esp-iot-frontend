/**
 * Stop summary (the website's StopSummaryScreen; the owner, 2026-12-18: "create new tab, Stop summary, showing the
 * stops, also give filter for day"): one day's stops on a phone.
 *
 *   the day      Today, Yesterday, or a day picked from a list (one tap; no calendar on a phone)
 *   one sentence what needs doing first: a machine still stopped, stops waiting for a reason, or all in order
 *   four numbers how many stops, for how long in all, the longest, how many have no reason yet
 *   why          the stopped time by reason, the biggest first, each with its share
 *   where        the same by machine (when more than one machine stopped; the five biggest, the rest on "Show all")
 *   the stops    each: machine, from when to when, how long, its reason and who gave it; without one, the factory's
 *                admins give it here (pick, then Submit: it cannot be changed later)
 *
 * The rules are the website's (src/lib/stop-summary.ts). Today's figures are asked for again every half minute while
 * the screen shows. Changing the day keeps what is shown, dimmed, until the new day is here.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AlertsApiError } from '@/lib/alerts-app/api-error';
import { reasonWords } from '@/lib/alerts-app/view';
import { alertsQueryKeys } from '@/lib/alerts-query-keys';
import { dayKeyToDate } from '@/lib/format';
import type { Translator } from '@/lib/i18n/translate';
import { humanMinutes } from '@/lib/plain-words';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import {
  MACHINES_FIRST, STOPS_REFRESH_MS, STOPS_STEP, dayKeyAt, dayOfChoice, nextStopsLimit, shareOf, stopHeadline, stopSpan,
  stopSummaryAllKey, stopSummaryKey, type DayChoice, type StopRow, type StopSummary,
} from '@/lib/stop-summary';

import { Button, Text } from '~/components/ui';
import { alertsCalls } from '~/lib/alerts';
import { useFormat, useT } from '~/lib/i18n';
import { pickableDays } from '~/lib/stop-days';
import { colors, radius, text } from '~/lib/theme';

import { GiveReasonSheet } from './reason-choice';
import { Sheet } from './sheet';
import { Dot, GRAY_100, ListGroup, ListRow, NumberTile, NumberTiles, Panel, SummaryCard } from './simple';
import { StopSummarySkeleton } from './skeletons';

export function StopSummaryScreen({ factoryId, canWrite }: { factoryId: string; canWrite: boolean }) {
  const tr = useT();
  const { t } = tr;
  const f = useFormat();
  const focused = useIsFocused();
  const [choice, setChoice] = useState<DayChoice>({ kind: 'today' });
  // How many of the day's stops are listed: more on "Show more", back to the first step for another day.
  const [shown, setShown] = useState({ day: '', limit: STOPS_STEP });
  const today = dayKeyAt(new Date());
  const day = dayOfChoice(choice);
  const limit = shown.day === day ? shown.limit : STOPS_STEP;
  const [asking, setAsking] = useState<StopRow | null>(null);
  // "By machine": the few with the most stopped time, all of them on "Show all"
  const [allMachines, setAllMachines] = useState(false);

  const query = useQuery({
    queryKey: stopSummaryKey(factoryId, day, limit),
    queryFn: ({ signal }) => alertsCalls.stopSummary(factoryId, day, limit, signal),
    placeholderData: keepPreviousData,
    staleTime: JUST_FETCHED_MS,
    refetchInterval: day === today && focused ? STOPS_REFRESH_MS : false,
  });
  const data = query.data;
  // Another day (or more of this one) is on its way: what is shown stays, dimmed.
  const stale = query.isPlaceholderData;
  const more = data ? nextStopsLimit(data.reports.length, data.total, limit) : null;

  return (
    <View style={{ gap: 20 }}>
      <DayFilter choice={choice} day={day} today={today} onChoose={setChoice} />

      {!data && query.isPending ? <StopSummarySkeleton /> : null}
      {!data && query.isError ? (
        <Panel style={{ alignItems: 'center', paddingVertical: 32 }}>
          <Text weight="medium" style={[text.base, { textAlign: 'center' }]}>
            {query.error instanceof AlertsApiError && query.error.status === 403 ? query.error.message : t('Could not load the stops.')}
          </Text>
          <Button variant="secondary" title={t('Try again')} style={{ marginTop: 16 }} onPress={() => void query.refetch()} />
        </Panel>
      ) : null}

      {data ? (
        <View style={[{ gap: 20 }, stale && { opacity: 0.6 }]} accessibilityState={{ busy: stale }}>
          <Headline summary={data} tr={tr} />
          {data.stops > 0 ? <Figures summary={data} tr={tr} /> : null}

          {data.carried_over.length > 0 ? (
            <ListGroup title={t('Still stopped from earlier days')} count={data.carried_over_total}>
              {data.carried_over.map((stop) => (
                <StopItem key={stop.report_id} factoryId={factoryId} stop={stop} day={data.day} canWrite={canWrite} onAsk={setAsking} tr={tr} />
              ))}
            </ListGroup>
          ) : null}

          {data.stops > 0 ? (
            <ListGroup title={t('Why it stopped')} hint={t('of the stopped time')}>
              {data.reasons.map((reason) => {
                const share = shareOf(reason.minutes, data.stopped_minutes);
                return (
                  <ListRow
                    key={reason.code ?? 'none'}
                    tone={reason.code ? undefined : 'bad'}
                    title={reason.code ? reasonWords(reason.label ?? reason.code, t) : t('No reason given')}
                    detail={tr.tn(reason.stops, '{count} stop', '{count} stops')}
                    value={humanMinutes(reason.minutes, t)}
                    valueHint={share === null ? undefined : `${share}%`}
                  />
                );
              })}
            </ListGroup>
          ) : null}

          {data.machines.length > 1 ? (
            <ListGroup title={t('By machine')} hint={t('of the stopped time')}>
              {(allMachines ? data.machines : data.machines.slice(0, MACHINES_FIRST)).map((machine) => {
                const share = shareOf(machine.minutes, data.stopped_minutes);
                return (
                  <ListRow
                    key={machine.machine_id}
                    title={machine.machine_name}
                    detail={tr.tn(machine.stops, '{count} stop', '{count} stops')}
                    value={humanMinutes(machine.minutes, t)}
                    valueHint={share === null ? undefined : `${share}%`}
                  />
                );
              })}
              {!allMachines && data.machines.length > MACHINES_FIRST ? (
                <Pressable accessibilityRole="button" onPress={() => setAllMachines(true)} android_ripple={{ color: GRAY_100 }} style={styles.showAll}>
                  <Text weight="medium" style={[text.sm, { color: colors.primary }]}>{t('Show all {count} machines', { count: data.machines.length })}</Text>
                </Pressable>
              ) : null}
            </ListGroup>
          ) : null}

          {data.stops > 0 ? (
            <ListGroup title={t('Stops')} count={data.total} hint={f.weekdayDayMonth(dayKeyToDate(data.day))}>
              {data.reports.map((stop) => (
                <StopItem key={stop.report_id} factoryId={factoryId} stop={stop} day={data.day} canWrite={canWrite} onAsk={setAsking} tr={tr} />
              ))}
              {data.reports.length < data.total ? (
                <View style={styles.moreRow}>
                  <Text style={[text.xs, styles.muted, { flex: 1 }]}>{t('Showing {shown} of {total}', { shown: data.reports.length, total: data.total })}</Text>
                  {more !== null ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      title={query.isFetching ? t('Loading more…') : t('Show more')}
                      disabled={query.isFetching}
                      onPress={() => setShown({ day, limit: more })}
                    />
                  ) : null}
                </View>
              ) : null}
            </ListGroup>
          ) : null}
        </View>
      ) : null}

      {asking ? (
        <GiveReasonSheet
          factoryId={factoryId}
          stop={asking}
          when={`${f.dateTime(asking.down_since)} · ${humanMinutes(asking.minutes, t)}`}
          onClose={() => setAsking(null)}
        />
      ) : null}
    </View>
  );
}

/** Today | Yesterday | a day picked from a list: the one chosen is marked the moment it is tapped. */
function DayFilter({ choice, day, today, onChoose }: { choice: DayChoice; day: string; today: string; onChoose: (choice: DayChoice) => void }) {
  const { t } = useT();
  const f = useFormat();
  const [picking, setPicking] = useState(false);
  const picked = choice.kind === 'day';
  const days = useMemo(() => (picking ? pickableDays(today) : []), [picking, today]);
  const chip = (on: boolean) => [styles.chip, on && styles.chipOn];
  const chipText = (on: boolean) => [text.sm, { color: on ? colors.foreground : colors.muted }];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('Day')} style={styles.filter}>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: choice.kind === 'today' }} style={chip(choice.kind === 'today')} onPress={() => onChoose({ kind: 'today' })}>
        <Text weight="medium" style={chipText(choice.kind === 'today')} numberOfLines={1}>{t('Today')}</Text>
      </Pressable>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: choice.kind === 'yesterday' }} style={chip(choice.kind === 'yesterday')} onPress={() => onChoose({ kind: 'yesterday' })}>
        <Text weight="medium" style={chipText(choice.kind === 'yesterday')} numberOfLines={1}>{t('Yesterday')}</Text>
      </Pressable>
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: picked }} style={chip(picked)} onPress={() => setPicking(true)}>
        <CalendarDays size={16} color={picked ? colors.foreground : colors.muted} />
        <Text weight="medium" style={chipText(picked)} numberOfLines={1}>{picked ? f.dayMonth(dayKeyToDate(day)) : t('Pick a day')}</Text>
      </Pressable>
      {picking ? (
        <Sheet title={t('Pick a day')} onClose={() => setPicking(false)} scroll={false}>
          <FlatList
            data={days}
            keyExtractor={(d) => d}
            style={{ maxHeight: 460 }}
            getItemLayout={(_, index) => ({ length: 48, offset: 48 * index, index })}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: picked && item === day }}
                onPress={() => {
                  setPicking(false);
                  onChoose({ kind: 'day', day: item });
                }}
                style={[styles.dayOption, picked && item === day && styles.dayOptionOn]}
              >
                <Text weight={picked && item === day ? 'semibold' : 'regular'} style={text.base}>{f.weekdayDayMonth(dayKeyToDate(item))}</Text>
              </Pressable>
            )}
          />
        </Sheet>
      ) : null}
    </View>
  );
}

/** The one sentence to read first (src/lib/stop-summary.ts stopHeadline). */
function Headline({ summary, tr }: { summary: StopSummary; tr: Translator }) {
  const { t, tn } = tr;
  const head = stopHeadline(summary);
  const totals = summary.stops > 0
    ? tn(summary.stops, '{count} stop, stopped for {time} in all', '{count} stops, stopped for {time} in all', { time: humanMinutes(summary.stopped_minutes, t) })
    : undefined;
  switch (head.kind) {
    case 'still_stopped':
      return <SummaryCard tone={head.tone} badge={head.count} title={tn(head.count, '{count} machine still stopped', '{count} machines still stopped')} subtitle={totals ?? t('No new stops today.')} />;
    case 'needs_reason':
      return <SummaryCard tone={head.tone} badge={head.count} title={tn(head.count, '{count} stop needs a reason', '{count} stops need a reason')} subtitle={totals} />;
    case 'all_explained':
      return <SummaryCard tone={head.tone} title={t('Every stop has its reason')} subtitle={totals} />;
    case 'not_recorded':
      return <SummaryCard tone={head.tone} title={t('No stops recorded on this day')} subtitle={t('Back then, stops were recorded only while alerts were on.')} />;
    default:
      return (
        <SummaryCard
          tone={head.tone}
          title={summary.today ? t('No stops today') : t('No stops on this day')}
          subtitle={summary.today ? t('A stop shows here as soon as a machine stops.') : t('No machine stop was recorded.')}
        />
      );
  }
}

/** The day in four numbers. */
function Figures({ summary, tr }: { summary: StopSummary; tr: Translator }) {
  const { t } = tr;
  const f = useFormat();
  return (
    <NumberTiles>
      <NumberTile label={t('Stops')} value={f.int(summary.stops)} />
      <NumberTile label={t('Stopped for')} value={humanMinutes(summary.stopped_minutes, t)} />
      <NumberTile
        label={t('Longest stop')}
        value={summary.longest ? humanMinutes(summary.longest.minutes, t) : '—'}
        hint={summary.longest?.machine_name ?? undefined}
      />
      <NumberTile label={t('No reason yet')} value={f.int(summary.without_reason)} tone={summary.without_reason > 0 ? 'bad' : 'good'} />
    </NumberTiles>
  );
}

/**
 * One stop: the machine and how long, from when to when, whether it is running again, its reason and who gave it
 * (without one: "Give reason" for the factory's admins), and whether someone confirmed it fixed.
 */
function StopItem({ factoryId, stop, day, canWrite, onAsk, tr }: {
  factoryId: string;
  stop: StopRow;
  day: string;
  canWrite: boolean;
  onAsk: (stop: StopRow) => void;
  tr: Translator;
}) {
  const { t } = tr;
  const f = useFormat();
  const queryClient = useQueryClient();
  const span = stopSpan(stop, day);
  const start = span.startsOtherDay ? f.dateTime(stop.down_since) : f.time(stop.down_since);
  const end = stop.resolved_at ? (span.endsOtherDay ? f.dateTime(stop.resolved_at) : f.time(stop.resolved_at)) : null;
  const when = end ? t('{from} to {to}', { from: start, to: end }) : t('Since {time}', { time: start });
  // "Fixed": someone confirms the stop was dealt with (phones send the same from the back-up alert).
  const fix = useMutation({
    mutationFn: () => alertsCalls.setDowntimeFixed(factoryId, stop.report_id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: stopSummaryAllKey(factoryId) });
      void queryClient.invalidateQueries({ queryKey: alertsQueryKeys.downtimeReports(factoryId) });
      void queryClient.invalidateQueries({ queryKey: alertsQueryKeys.stopFollowUpAll(factoryId) });
    },
  });
  const fixedLine = stop.fixed_at ? (stop.fixed_by_name ? t('Fixed by {name}', { name: stop.fixed_by_name }) : t('Fixed')) : null;

  return (
    <View style={styles.stop}>
      <Dot tone={span.going ? 'bad' : 'good'} style={{ marginTop: 8 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.stopHead}>
          <Text weight="medium" style={[text.base, { flex: 1 }]} numberOfLines={2}>{stop.machine_name ?? stop.machine_id}</Text>
          <Text weight="semibold" style={[text.base, styles.figure]}>{humanMinutes(stop.minutes, t)}</Text>
        </View>
        <Text style={[text.sm, styles.muted]}>
          {when}
          {'  '}
          <Text weight={span.going ? 'medium' : 'regular'} style={[text.sm, span.going ? { color: colors.red600 } : styles.muted]}>
            {span.going ? t('Still down') : t('Back up')}
          </Text>
        </Text>
        {stop.reason_label ? (
          <Text style={[text.sm, { marginTop: 4 }]}>
            {reasonWords(stop.reason_label, t)}
            {stop.reported_by_name ? <Text style={[text.sm, styles.muted]}> · {stop.reported_by_name}</Text> : null}
            {fixedLine ? <Text style={[text.sm, styles.muted]}> · {fixedLine}</Text> : null}
          </Text>
        ) : (
          <Text weight="medium" style={[text.sm, { marginTop: 4, color: colors.amber700 }]}>{t('No reason given')}</Text>
        )}
        {canWrite && (!stop.reason_label || !stop.fixed_at) ? (
          <View style={styles.stopActions}>
            {!stop.reason_label ? (
              <Button size="sm" variant="secondary" title={t('Give reason')} onPress={() => onAsk(stop)} />
            ) : null}
            {stop.reason_label && !stop.fixed_at ? (
              <Button size="sm" variant="secondary" title={t('Mark fixed')} loading={fix.isPending} onPress={() => fix.mutate()} />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  figure: { fontVariant: ['tabular-nums'] },
  filter: { flexDirection: 'row', gap: 4, borderRadius: radius.xl, backgroundColor: colors.slate100, padding: 4 },
  chip: { flex: 1, minWidth: 0, height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.lg, paddingHorizontal: 8 },
  chipOn: { backgroundColor: colors.card, borderWidth: 1, borderColor: '#e5e7eb', elevation: 1 },
  dayOption: { height: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.lg },
  dayOptionOn: { backgroundColor: colors.blue50 },
  showAll: { height: 48, alignItems: 'center', justifyContent: 'center' },
  moreRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  stop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  stopHead: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  stopActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
