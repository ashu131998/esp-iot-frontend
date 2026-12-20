'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';

import { CallButton } from '@/components/attendance-app/call-button';
import { LoadProblem, MarkBadges } from '@/components/attendance-app/parts';
import { TodaySkeleton } from '@/components/attendance-app/skeletons';
import { useTeam } from '@/components/attendance-app/team-context';
import { AppLink } from '@/components/ui/app-link';
import { ListEmpty, ListGroup, NumberTile, NumberTiles, SummaryCard, TONE_DOT } from '@/components/ui/simple';
import { api } from '@/lib/api';
import {
  STATUS_TONE, TODAY_REFRESH_MS, attendanceKeys, hoursText, onAnotherDay, retryAttendance, todayHeadline, type AttendanceToday,
  type TodayRow,
} from '@/lib/attendance';
import { teamHref, workerHref } from '@/lib/attendance-app';
import { dayKeyToDate, formatDateTime, formatInt, formatTime, formatWeekdayDayMonth } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { telHref } from '@/lib/plants';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { cn } from '@/lib/utils';

/**
 * Attendance today, on a phone (the Team app's first tab): one sentence first ("42 of 50 workers are in"), the
 * four counts (in now, left, not come, exit missing), then each worker with their entry and exit, today's hours
 * and a button that calls them (the owner, 2026-12-20: "phone call should be happening on click"). Hours that are not known yet are a dash, never zero. A worker with no finger registered cannot punch,
 * so they are not counted as "not come": the line under the counts says how many there are. Asked for again every
 * half minute; what is shown stays while the new figures come.
 */
export function TeamToday() {
  const { factoryId, base } = useTeam();
  const { t, tn, locale } = useT();
  const query = useQuery({
    queryKey: attendanceKeys.today(factoryId),
    queryFn: ({ signal }) => api.attendanceToday(factoryId, { signal }),
    placeholderData: keepPreviousData,
    staleTime: JUST_FETCHED_MS,
    refetchInterval: TODAY_REFRESH_MS,
    refetchOnWindowFocus: true,
    retry: retryAttendance,
  });
  const data = query.data;
  if (!data) {
    return query.isError
      ? <LoadProblem error={query.error} words={t('Could not load the attendance.')} onRetry={() => query.refetch()} />
      : <TodaySkeleton />;
  }
  const { counts } = data;
  return (
    <div className="space-y-5">
      <Headline today={data} />
      {counts.total > 0 && (
        <NumberTiles>
          <NumberTile label={t('In now')} value={formatInt(counts.in, locale)} tone="good" />
          <NumberTile label={t('Left')} value={formatInt(counts.left, locale)} tone="idle" />
          <NumberTile label={t('Not come')} value={formatInt(counts.not_come, locale)} tone={counts.not_come > 0 ? 'warn' : 'idle'} />
          <NumberTile label={t('Exit missing')} value={formatInt(counts.exit_missing, locale)} tone={counts.exit_missing > 0 ? 'bad' : 'idle'} />
        </NumberTiles>
      )}
      {data.unregistered > 0 && (
        <AppLink href={teamHref(base, '/workers')} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm text-muted shadow-sm ring-1 ring-gray-100 hover:bg-gray-50">
          <span>{tn(data.unregistered, '{count} worker has no finger registered', '{count} workers have no finger registered')}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
        </AppLink>
      )}
      {counts.total > 0 && (
        <ListGroup title={t('Workers')} count={counts.total} hint={formatWeekdayDayMonth(dayKeyToDate(data.day), locale)}>
          {data.workers.length === 0
            ? <ListEmpty>{t('Nobody to show yet.')}</ListEmpty>
            : data.workers.map((row) => <WorkerToday key={row.worker_id} row={row} day={data.day} href={workerHref(base, row.worker_id)} />)}
        </ListGroup>
      )}
    </div>
  );
}

/** The one sentence to read first (lib/attendance.ts todayHeadline). */
function Headline({ today }: { today: AttendanceToday }) {
  const { t, tn } = useT();
  const head = todayHeadline(today);
  if (head.kind === 'no_terminal') {
    return <SummaryCard tone={head.tone} title={t('No terminal yet')} subtitle={t('Attendance shows here once FloorBeat has set up the fingerprint terminal at your gate.')} />;
  }
  if (head.kind === 'nobody_registered') {
    return <SummaryCard tone={head.tone} title={t('No worker has a finger registered yet')} subtitle={t('Register each worker\'s finger under Workers. Their entries and exits show here from then on.')} />;
  }
  const { counts } = today;
  const rest = counts.exit_missing > 0
    ? tn(counts.exit_missing, '{count} exit is missing', '{count} exits are missing')
    : counts.not_come > 0
      ? tn(counts.not_come, '{count} has not come', '{count} have not come')
      : undefined;
  return (
    <SummaryCard
      tone={head.tone}
      badge={head.in}
      title={tn(head.total, '{in} of {count} worker is in', '{in} of {count} workers are in', { in: head.in })}
      subtitle={rest}
    />
  );
}

/** A worker's row of today: their name, what they did and when, today's hours, what the day is marked with; a button calls them. */
function WorkerToday({ row, day, href }: { row: TodayRow; day: string; href: string }) {
  const { t, locale } = useT();
  // a night shift's entry was yesterday: its date is written with its time
  const at = (iso: string) => (onAnotherDay(iso, day) ? formatDateTime(iso, locale) : formatTime(iso, locale));
  let line: string;
  if (row.status === 'in') line = row.in_at ? t('In since {time}', { time: at(row.in_at) }) : t('In now');
  else if (row.status === 'not_come') line = t('Not come');
  else if (row.status === 'exit_missing') line = row.in_at ? t('In at {time}, no exit', { time: at(row.in_at) }) : t('Exit missing');
  else if (row.in_at && row.out_at) line = t('{from} to {to}', { from: at(row.in_at), to: at(row.out_at) });
  else line = row.out_at ? t('Left at {time}', { time: at(row.out_at) }) : t('Left');
  const phoned = Boolean(telHref(row.phone));
  return (
    <div className={cn('flex items-center', phoned && 'pr-3')}>
      <AppLink href={href} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 active:bg-gray-100" data-status={row.status}>
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[STATUS_TONE[row.status]])} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-foreground">{row.name}</p>
          <p className={cn('truncate text-sm', row.status === 'exit_missing' ? 'font-medium text-red-600' : 'text-muted')}>{line}</p>
          <MarkBadges marks={row.status === 'exit_missing' ? row.marks.filter((m) => m !== 'exit_missing') : row.marks} className="mt-1" />
        </div>
        <span className="shrink-0 text-base font-semibold tabular-nums text-foreground">{hoursText(row.minutes, t)}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
      </AppLink>
      <CallButton phone={row.phone} name={row.name} />
    </div>
  );
}
