'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';

import { GiveReasonSheet } from '@/components/alerts/reason-choice';
import { Button } from '@/components/ui/button';
import { ListGroup, ListRow, NumberTile, NumberTiles, SummaryCard, TONE_DOT } from '@/components/ui/simple';
import { Skeleton } from '@/components/ui/skeleton';
import { reasonWords } from '@/lib/alerts-app/view';
import { alertsQueryKeys } from '@/lib/alerts-queries';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { dayKeyToDate, formatDateTime, formatDayMonth, formatInt, formatTime, formatWeekdayDayMonth } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/locale';
import type { Translator } from '@/lib/i18n/translate';
import { humanMinutes } from '@/lib/plain-words';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import {
  MACHINES_FIRST, STOPS_REFRESH_MS, STOPS_STEP, choiceForDay, dayKeyAt, dayOfChoice, nextStopsLimit, shareOf, stopHeadline, stopSpan,
  stopSummaryAllKey, stopSummaryKey, type DayChoice, type StopRow, type StopSummary,
} from '@/lib/stop-summary';
import { cn } from '@/lib/utils';
import { whoDid } from '@/lib/who';

/**
 * Stop summary (the owner, 2026-12-18: "create new tab, Stop summary, showing the stops, also give filter for
 * day ... you have freedom, design stop summary page and what to show there"): one day's stops on a phone.
 *
 *   the day      Today, Yesterday, or any day from the calendar
 *   one sentence what needs doing first: a machine still stopped, stops waiting for a reason, or all in order
 *   four numbers how many stops, for how long in all, the longest, how many have no reason yet
 *   why          the stopped time by reason, the biggest first, each with its share
 *   where        the same by machine (when more than one machine stopped; the five biggest, the rest on "Show all")
 *   the stops    each one: machine, from when to when, how long, its reason and who gave it; without one, the
 *                factory's admins give it here (pick, then Submit: it cannot be changed later)
 *
 * A stop belongs to the day it began on, with its whole length (lib/stop-summary.ts); today also lists the stops
 * still going from earlier days. Today's figures are asked for again every half minute. Changing the day keeps
 * what is shown, dimmed, until the new day is here (never a blank page in between).
 */
export function StopSummaryScreen({ factoryId }: { factoryId: string }) {
  const tr = useT();
  const { t, locale } = tr;
  const { canWriteFactory } = useAuth();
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
    queryFn: ({ signal }) => api.stopSummary(factoryId, { day, limit }, { signal }),
    placeholderData: keepPreviousData,
    staleTime: JUST_FETCHED_MS,
    refetchInterval: day === today ? STOPS_REFRESH_MS : false,
    refetchOnWindowFocus: true,
  });
  const data = query.data;
  // Another day (or more of this one) is on its way: what is shown stays, dimmed.
  const stale = query.isPlaceholderData;
  const more = data ? nextStopsLimit(data.reports.length, data.total, limit) : null;

  return (
    <div className="space-y-5">
      <DayFilter choice={choice} day={day} today={today} locale={locale} onChoose={setChoice} />

      {!data && query.isPending && <StopSummarySkeleton />}
      {!data && query.isError && (
        <div className="rounded-2xl bg-white px-5 py-8 text-center shadow-sm ring-1 ring-gray-100">
          <p className="font-medium text-foreground">
            {query.error instanceof ApiError && query.error.status === 403 ? query.error.message : t('Could not load the stops.')}
          </p>
          <Button variant="secondary" className="mt-4" onClick={() => query.refetch()}>{t('Try again')}</Button>
        </div>
      )}

      {data && (
        <div className={cn('space-y-5 transition-opacity', stale && 'opacity-60')} aria-busy={stale}>
          <Headline summary={data} tr={tr} />
          {data.stops > 0 && <Figures summary={data} tr={tr} />}

          {data.carried_over.length > 0 && (
            <ListGroup title={t('Still stopped from earlier days')} count={data.carried_over_total}>
              {data.carried_over.map((stop) => (
                <StopItem key={stop.report_id} factoryId={factoryId} stop={stop} day={data.day} canWrite={canWriteFactory} onAsk={setAsking} tr={tr} />
              ))}
            </ListGroup>
          )}

          {data.stops > 0 && (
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
          )}

          {data.machines.length > 1 && (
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
              {!allMachines && data.machines.length > MACHINES_FIRST && (
                <button type="button" className="flex h-12 w-full items-center justify-center text-sm font-medium text-primary hover:bg-gray-50" onClick={() => setAllMachines(true)}>
                  {t('Show all {count} machines', { count: data.machines.length })}
                </button>
              )}
            </ListGroup>
          )}

          {data.stops > 0 && (
            <ListGroup title={t('Stops')} count={data.total} hint={formatWeekdayDayMonth(dayKeyToDate(data.day), locale)}>
              {data.reports.map((stop) => (
                <StopItem key={stop.report_id} factoryId={factoryId} stop={stop} day={data.day} canWrite={canWriteFactory} onAsk={setAsking} tr={tr} />
              ))}
              {data.reports.length < data.total && (
                <div className="flex h-12 items-center justify-between gap-3 px-4 text-xs text-muted">
                  <span>{t('Showing {shown} of {total}', { shown: data.reports.length, total: data.total })}</span>
                  {more !== null && (
                    <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs" disabled={query.isFetching} onClick={() => setShown({ day, limit: more })}>
                      {query.isFetching ? t('Loading more…') : t('Show more')}
                    </Button>
                  )}
                </div>
              )}
            </ListGroup>
          )}
        </div>
      )}

      {asking && (
        <GiveReasonSheet
          factoryId={factoryId}
          stop={asking}
          when={`${formatDateTime(asking.down_since, locale)} · ${humanMinutes(asking.minutes, t)}`}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}

/** Today | Yesterday | a day from the calendar: the one chosen is marked the moment it is tapped. */
function DayFilter({ choice, day, today, locale, onChoose }: {
  choice: DayChoice;
  day: string;
  today: string;
  locale: Locale;
  onChoose: (choice: DayChoice) => void;
}) {
  const { t } = useT();
  const chip = (on: boolean) => cn(
    'flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium transition-colors',
    on ? 'bg-white text-foreground shadow-sm ring-1 ring-gray-200' : 'text-muted hover:text-foreground',
  );
  const picked = choice.kind === 'day';
  return (
    <div role="group" aria-label={t('Day')} className="flex w-full gap-1 rounded-xl bg-slate-100 p-1">
      <button type="button" aria-pressed={choice.kind === 'today'} className={chip(choice.kind === 'today')} onClick={() => onChoose({ kind: 'today' })}>
        {t('Today')}
      </button>
      <button type="button" aria-pressed={choice.kind === 'yesterday'} className={chip(choice.kind === 'yesterday')} onClick={() => onChoose({ kind: 'yesterday' })}>
        {t('Yesterday')}
      </button>
      {/* The phone's own calendar, over the whole button; no day after today. */}
      <label className={cn(chip(picked), 'relative flex-[1.35] cursor-pointer')} aria-current={picked ? 'date' : undefined}>
        <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{picked ? formatDayMonth(dayKeyToDate(day), locale) : t('Pick a day')}</span>
        <input
          type="date"
          aria-label={t('Pick a day')}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          max={today}
          value={day}
          onClick={(e) => {
            // a computer's browser opens its calendar only from the small icon: open it from anywhere on the button
            try { e.currentTarget.showPicker?.(); } catch { /* not allowed here: the field still takes a typed date */ }
          }}
          onChange={(e) => {
            const next = choiceForDay(e.target.value);
            if (next) onChoose(next);
          }}
        />
      </label>
    </div>
  );
}

/** The one sentence to read first (lib/stop-summary.ts stopHeadline). */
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
  const { t, locale } = tr;
  return (
    <NumberTiles>
      <NumberTile label={t('Stops')} value={formatInt(summary.stops, locale)} />
      <NumberTile label={t('Stopped for')} value={humanMinutes(summary.stopped_minutes, t)} />
      <NumberTile
        label={t('Longest stop')}
        value={summary.longest ? humanMinutes(summary.longest.minutes, t) : '—'}
        hint={summary.longest?.machine_name ?? undefined}
      />
      <NumberTile
        label={t('No reason yet')}
        value={formatInt(summary.without_reason, locale)}
        tone={summary.without_reason > 0 ? 'bad' : 'good'}
      />
    </NumberTiles>
  );
}

/**
 * One stop: the machine and how long, from when to when, whether it is running again, its reason and who gave it
 * (a stop without one: "Give reason" for the factory's admins), and whether someone confirmed it fixed.
 */
function StopItem({ factoryId, stop, day, canWrite, onAsk, tr }: {
  factoryId: string;
  stop: StopRow;
  day: string;
  canWrite: boolean;
  onAsk: (stop: StopRow) => void;
  tr: Translator;
}) {
  const { t, locale } = tr;
  const queryClient = useQueryClient();
  const span = stopSpan(stop, day);
  const start = span.startsOtherDay ? formatDateTime(stop.down_since, locale) : formatTime(stop.down_since, locale);
  const end = stop.resolved_at ? (span.endsOtherDay ? formatDateTime(stop.resolved_at, locale) : formatTime(stop.resolved_at, locale)) : null;
  const when = end ? t('{from} to {to}', { from: start, to: end }) : t('Since {time}', { time: start });
  // "Fixed": someone confirms the stop was dealt with (phones send the same from the back-up alert).
  const fix = useMutation({
    mutationFn: () => api.setDowntimeFixed(factoryId, stop.report_id, true),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: stopSummaryAllKey(factoryId) });
      void queryClient.invalidateQueries({ queryKey: alertsQueryKeys.downtimeReports(factoryId) });
      void queryClient.invalidateQueries({ queryKey: alertsQueryKeys.stopFollowUpAll(factoryId) });
    },
  });
  const [giver, fixer] = [whoDid(stop.reported_by_name, t), whoDid(stop.fixed_by_name, t)];
  const fixedLine = stop.fixed_at ? (fixer ? t('Fixed by {name}', { name: fixer }) : t('Fixed')) : null;

  return (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <span className={cn('mt-2 h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[span.going ? 'bad' : 'good'])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-medium text-foreground">{stop.machine_name ?? stop.machine_id}</span>
          <span className="shrink-0 text-base font-semibold tabular-nums text-foreground">{humanMinutes(stop.minutes, t)}</span>
        </p>
        <p className="text-sm text-muted">
          {when}
          <span className={cn('ml-2', span.going && 'font-medium text-red-600')}>{span.going ? t('Still down') : t('Back up')}</span>
        </p>
        {stop.reason_label ? (
          <p className="mt-1 text-sm text-foreground">
            {reasonWords(stop.reason_label, t)}
            {giver && <span className="text-muted"> · {giver}</span>}
            {fixedLine && <span className="text-muted"> · {fixedLine}</span>}
          </p>
        ) : (
          <p className="mt-1 text-sm font-medium text-amber-700">{t('No reason given')}</p>
        )}
        {canWrite && (!stop.reason_label || !stop.fixed_at) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {!stop.reason_label && (
              <Button type="button" variant="secondary" size="sm" className="h-9" onClick={() => onAsk(stop)}>{t('Give reason')}</Button>
            )}
            {stop.reason_label && !stop.fixed_at && (
              <Button type="button" variant="ghost" size="sm" className="h-9 border" disabled={fix.isPending} onClick={() => fix.mutate()}>{t('Mark fixed')}</Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** The page while its first day loads, in the shape of what follows. */
export function StopSummarySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <Skeleton className="h-20 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    </div>
  );
}
