'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Clock, Moon, Sun } from 'lucide-react';
import { useState } from 'react';

import { CallButton } from '@/components/attendance-app/call-button';
import { LoadProblem, MarkBadges } from '@/components/attendance-app/parts';
import { PresenceMarks } from '@/components/attendance-app/presence';
import { TodaySkeleton } from '@/components/attendance-app/skeletons';
import { useTeam } from '@/components/attendance-app/team-context';
import { DetailsLine, ShiftValue } from '@/components/attendance-app/worker-details';
import { WorkerFilters } from '@/components/attendance-app/worker-filters';
import { AppLink } from '@/components/ui/app-link';
import { LoadMore, ScrollTable, useShowMore } from '@/components/ui/load-more';
import { ListEmpty, ListGroup, SummaryCard, TONE_DOT } from '@/components/ui/simple';
import { TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { api } from '@/lib/api';
import {
  NO_FILTER, STATUS_ORDER, STATUS_TONE, TODAY_REFRESH_MS, attendanceKeys, countStatuses, departmentsOf, filterWorkers, firstStatus,
  hoursText, onAnotherDay, retryAttendance, rolesOf, shiftBySun, shiftMark, shiftsInUse, shiftsToday, statusCountTone, todayHeadline, validFilter,
  type AttendanceToday, type ShiftToday, type ShiftsToday, type TodayRow, type TodayStatus, type WorkerFilter,
} from '@/lib/attendance';
import { teamHref, workerHref } from '@/lib/attendance-app';
import { useAuth } from '@/lib/auth-context';
import { dayKeyToDate, formatDateTime, formatInt, formatTime, formatWeekdayDayMonth } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { humanMinutes } from '@/lib/plain-words';
import { telHref } from '@/lib/plants';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { useComputerScreen } from '@/lib/use-wide-screen';
import { cn } from '@/lib/utils';

/**
 * Attendance today, on a phone (the Team app's first tab). What matters first, the rest one tap away (the owner,
 * 2026-12-24: "dont show all data at once", "only show important data first"):
 *
 *  1. one sentence: "42 of 50 workers are in";
 *  2. each shift: how many of its workers were expected and how many signed in (the owner's client, 2026-12-23);
 *  3. the workers, one status at a time: who has not come is listed first (the ones to ring; the owner,
 *     2026-12-20: "phone call should be happening on click"), and the four counts are the buttons that show who is
 *     in, who has left and whose exit is missing. Filters keep one shift or one department (2026-12-24: "add filters
 *     to filter workers based on department/shift"); the counts follow them. A long list comes twenty at a time;
 *  4. what is still to set up (workers on no shift, with no finger), last: it is not today's news.
 *
 * Hours that are not known yet are a dash, never zero. A worker with no finger registered cannot punch, so they
 * are not counted as "not come". Asked for again every half minute; what is shown stays while the new figures come.
 *
 * On a computer (the owner, 2026-12-24: "make better ui similar to dashboard"): the sentence (with who is on leave)
 * and the shifts side by side on top, the workers below as a table across the page, what is to set up last. A phone
 * keeps the order above.
 */
export function TeamToday() {
  const { factoryId, base } = useTeam();
  const { t } = useT();
  // whose rows are listed: the person's pick, else the first that matters (lib/attendance.ts firstStatus)
  const [picked, setPicked] = useState<TodayStatus | null>(null);
  const [filter, setFilter] = useState<WorkerFilter>(NO_FILTER);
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
  const shifts = shiftsToday(data);
  const listed = data.counts.total > 0;
  const shiftsShown = shifts.kind === 'shifts';
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6" data-today-layout>
      {/* on a computer the top left (the whole top when there are no shifts); on a phone its two pieces keep their places (order) */}
      <div className={cn('contents lg:flex lg:flex-col lg:gap-5', !shiftsShown && 'lg:col-span-2')} data-today-top>
        <div className="order-1"><Headline today={data} /></div>
        <div className="order-4 empty:hidden"><OnLeaveLine count={data.on_leave ?? 0} href={teamHref(base, '/leaves')} /></div>
      </div>
      {shiftsShown && (
        <div className="order-2 min-w-0">
          <ListGroup title={t('Shifts')}>
            {shifts.shifts.map((shift) => <ShiftRow key={shift.shift_id} shift={shift} day={data.day} />)}
          </ListGroup>
        </div>
      )}
      {listed && (
        <div className="order-3 min-w-0 lg:col-span-2" data-today-main>
          <TodayWorkers today={data} picked={picked} onPick={setPicked} filter={filter} onFilter={setFilter} base={base} />
        </div>
      )}
      <div className="order-5 min-w-0 empty:hidden lg:col-span-2"><ToSetUp today={data} shifts={shifts} workersHref={teamHref(base, '/workers')} /></div>
    </div>
  );
}

const SHIFT_STATE_LOOK: Record<ShiftToday['state'], string> = {
  now: 'bg-emerald-50 text-emerald-700',
  starting: 'bg-sky-50 text-sky-700',
  ended: 'bg-slate-100 text-slate-600',
};

/**
 * One shift: a sun for a day shift and a moon for a night shift (the owner, 2026-12-24; lib/attendance.ts
 * shiftBySun), its name, whether it runs now, and the two figures; a third, "Extra", only when somebody came for it
 * who was not planned on it (a worker who changed shifts). This list is the one place a shift is called by
 * its name: everywhere else it is its sun or moon alone. Its hours are not repeated here every day; only what is
 * not plain is said: when a shift about to start begins, and the day and hours of one that began on another day
 * (last night's, still listed in the morning).
 */
function ShiftRow({ shift, day }: { shift: ShiftToday; day: string }) {
  const { t, locale } = useT();
  const byDay = shiftBySun(shift);
  const state = shift.state === 'now' ? t('Now') : shift.state === 'starting' ? t('Starting soon') : t('Ended');
  const when = shift.state === 'starting'
    ? t('Starts at {time}', { time: formatTime(shift.start_at, locale) })
    : onAnotherDay(shift.start_at, day)
      ? t('{from} to {to}', { from: formatDateTime(shift.start_at, locale), to: formatTime(shift.end_at, locale) })
      : null;
  return (
    <div className="flex items-start gap-3 px-4 py-3.5" data-shift={shift.shift_id} data-shift-state={shift.state}>
      <span
        className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', byDay ? 'bg-amber-50 text-amber-500' : 'bg-indigo-50 text-indigo-500')}
        data-shift-icon={byDay ? 'sun' : 'moon'}
        aria-hidden="true"
      >
        {byDay ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-foreground">
          <span className="min-w-0 break-words">{t(shift.name)}</span>
          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', SHIFT_STATE_LOOK[shift.state])}>{state}</span>
        </p>
        {when && <p className="text-sm text-muted" data-shift-when>{when}</p>}
        <p className="mt-1.5 flex flex-wrap gap-1.5 text-sm font-medium text-foreground">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 tabular-nums" data-figure="expected">{t('Expected: {count}', { count: formatInt(shift.expected, locale) })}</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 tabular-nums" data-figure="signed-in">{t('Signed in: {count}', { count: formatInt(shift.signed_in, locale) })}</span>
          {(shift.extra ?? 0) > 0 && (
            <span className="rounded-md bg-sky-50 px-2 py-0.5 tabular-nums text-sky-700" data-figure="extra">{t('Extra: {count}', { count: formatInt(shift.extra ?? 0, locale) })}</span>
          )}
        </p>
      </div>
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

/**
 * The workers of today, one status at a time: the four counts are buttons (the one shown is ringed), the filters
 * keep a shift or a department, and the list is of the status shown. The counts are of what the filters keep, so
 * "Cutting" alone reads as "3 in, 1 not come".
 */
export function TodayWorkers({ today, picked, onPick, filter, onFilter, base }: {
  today: AttendanceToday;
  picked: TodayStatus | null;
  onPick: (status: TodayStatus) => void;
  filter: WorkerFilter;
  onFilter: (filter: WorkerFilter) => void;
  base: string;
}) {
  const { t, locale } = useT();
  const shifts = shiftsInUse(today.shifts, today.workers);
  const departments = departmentsOf(today.workers);
  const roles = rolesOf(today.workers);
  const applied = validFilter(filter, shifts, departments, roles);
  const kept = filterWorkers(today.workers, applied);
  const counts = countStatuses(kept);
  const status = picked ?? firstStatus(counts);
  const rows = kept.filter((row) => row.status === status);
  const listKey = `${status}|${applied.shift}|${applied.department}|${applied.role}`;
  const more = useShowMore(rows.length, listKey);
  const computer = useComputerScreen();
  const label: Record<TodayStatus, string> = { not_come: t('Not come'), in: t('In now'), left: t('Left'), exit_missing: t('Exit missing') };
  const nobody: Record<TodayStatus, string> = {
    not_come: t('Everybody has come.'), in: t('Nobody is in now.'), left: t('Nobody has left yet.'), exit_missing: t('No exit is missing.'),
  };
  return (
    <section className="space-y-3" data-workers-today>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className="text-sm font-semibold text-foreground">
          {t('Workers')}
          <span className="font-normal text-muted"> · {formatInt(counts.total, locale)}</span>
        </h3>
        <span className="text-xs text-muted">{formatWeekdayDayMonth(dayKeyToDate(today.day), locale)}</span>
      </div>
      <div role="group" aria-label={t('Workers')} className="grid grid-cols-4 gap-2">
        {STATUS_ORDER.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={one === status}
            data-status-pick={one}
            className={cn(
              'min-w-0 rounded-2xl bg-white px-1.5 py-3 text-center shadow-sm transition-shadow',
              one === status ? 'ring-2 ring-primary' : 'ring-1 ring-gray-100 hover:ring-gray-300',
            )}
            onClick={() => onPick(one)}
          >
            <span className="block text-xl font-bold tabular-nums tracking-tight text-foreground sm:text-2xl">{formatInt(counts[one], locale)}</span>
            <span className="mt-0.5 flex items-center justify-center gap-1 text-[11px] font-medium leading-tight text-muted sm:text-sm">
              <span className={cn('h-2 w-2 shrink-0 rounded-full', TONE_DOT[statusCountTone(one, counts[one])])} aria-hidden="true" />
              <span className="min-w-0 break-words">{label[one]}</span>
            </span>
          </button>
        ))}
      </div>
      <WorkerFilters shifts={shifts} departments={departments} roles={roles} filter={applied} onChange={onFilter} />
      <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-100" data-status-list={status}>
        {rows.length === 0
          ? <ListEmpty>{nobody[status]}</ListEmpty>
          : computer
            ? <TodayTable rows={rows.slice(0, more.shown)} status={status} day={today.day} shifts={today.shifts} base={base} listKey={listKey} />
            : rows.slice(0, more.shown).map((row) => (
              <WorkerToday key={row.worker_id} row={row} day={today.day} shifts={today.shifts} href={workerHref(base, row.worker_id)} />
            ))}
        <LoadMore shown={more.shown} total={rows.length} hasMore={more.hasMore} onMore={more.more} />
      </div>
    </section>
  );
}

/**
 * Who is on leave today, in one quiet line: they are not among "not come" (the owner, 2026-12-24: on a day of leave
 * nobody is to be disturbed), so this is where they are accounted for. It leads to Leaves for those who have that
 * tab (the factory's admins and operators, our staff); for a worker it is a plain line.
 */
function OnLeaveLine({ count, href }: { count: number; href: string }) {
  const { tn } = useT();
  const { canWriteFactory, isInternalStaff } = useAuth();
  if (count <= 0) return null;
  const words = tn(count, '{count} worker is on leave today', '{count} workers are on leave today');
  if (!canWriteFactory && !isInternalStaff) {
    return <p className={cn(QUIET_LINK, 'hover:bg-white')} data-on-leave={count}>{words}</p>;
  }
  return (
    <AppLink href={href} className={QUIET_LINK} data-on-leave={count}>
      <span>{words}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </AppLink>
  );
}

/** A quiet line that leads to Workers: something there is still to set up. */
const QUIET_LINK = 'flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm text-muted shadow-sm ring-1 ring-gray-100 hover:bg-gray-50';

/**
 * What is still to set up, each a quiet line that leads to Workers, at the end of the page (it is not today's
 * news): workers on no shift (while nobody is on one, where shifts are given), workers with no finger registered.
 */
function ToSetUp({ today, shifts, workersHref }: { today: AttendanceToday; shifts: ShiftsToday; workersHref: string }) {
  const { t, tn } = useT();
  const arrow = <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />;
  const noShift = shifts.kind === 'shifts' ? shifts.noShift : 0;
  if (shifts.kind !== 'nobody_on_a_shift' && noShift === 0 && today.unregistered === 0) return null;
  return (
    <div className="space-y-2" data-to-set-up>
      {shifts.kind === 'nobody_on_a_shift' && (
        <AppLink href={workersHref} className={QUIET_LINK} data-shifts="none">
          <span>
            <span className="block font-medium text-foreground">{t('No worker is on a shift yet')}</span>
            {t('Give each worker a shift under Workers. Each shift then shows how many were expected and how many signed in.')}
          </span>
          {arrow}
        </AppLink>
      )}
      {noShift > 0 && (
        <AppLink href={workersHref} className={QUIET_LINK} data-shifts="some-on-none">
          <span>{tn(noShift, '{count} worker is on no shift', '{count} workers are on no shift')}</span>
          {arrow}
        </AppLink>
      )}
      {today.unregistered > 0 && (
        <AppLink href={workersHref} className={QUIET_LINK} data-unregistered>
          <span>{tn(today.unregistered, '{count} worker has no finger registered', '{count} workers have no finger registered')}</span>
          {arrow}
        </AppLink>
      )}
    </div>
  );
}

/**
 * Today's workers on a computer, as the dashboard's lists are there: a table of the status shown (the owner,
 * 2026-12-24: "make better ui similar to dashboard"). Their name (it opens their month), shift, department, entry,
 * exit, hours, what the day is marked with, and a button that calls them. Who has not come has no entry, exit or
 * hours: those columns are left out for them.
 */
function TodayTable({ rows, status, day, shifts, base, listKey }: {
  rows: readonly TodayRow[];
  status: TodayStatus;
  day: string;
  shifts: AttendanceToday['shifts'];
  base: string;
  listKey: string;
}) {
  const { t, locale } = useT();
  // a night shift's entry was yesterday: its date is written with its time
  const at = (iso: string) => (onAnotherDay(iso, day) ? formatDateTime(iso, locale) : formatTime(iso, locale));
  const timed = status !== 'not_come';
  const none = <span className="text-muted">—</span>;
  return (
    <ScrollTable rowCount={rows.length} resetKey={listKey}>
      <THead>
        <tr>
          <TH className="pl-4 sm:pl-5">{t('Worker')}</TH>
          <TH>{t('Shift')}</TH>
          <TH>{t('Department')}</TH>
          {timed && <TH>{t('Entry')}</TH>}
          {timed && <TH>{t('Exit')}</TH>}
          {timed && <TH className="text-right">{t('Hours')}</TH>}
          <TH>{t('Notes')}</TH>
          <TH className="pr-4 sm:pr-5"><span className="sr-only">{t('Call')}</span></TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((row) => {
          const mark = shiftMark(shifts, row.shift_id);
          const marks = row.status === 'exit_missing' ? row.marks.filter((m) => m !== 'exit_missing') : row.marks;
          return (
            <TR key={row.worker_id} data-status={row.status} data-today-table-row={row.worker_id}>
              <TD className="pl-4 sm:pl-5">
                <div className="flex items-center gap-3">
                  <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[STATUS_TONE[row.status]])} aria-hidden="true" />
                  <div className="min-w-0">
                    <AppLink href={workerHref(base, row.worker_id)} className="font-medium text-foreground hover:text-primary hover:underline">{row.name}</AppLink>
                    {row.employee_code && <span className="ml-2 whitespace-nowrap text-xs text-muted">{row.employee_code}</span>}
                  </div>
                </div>
              </TD>
              <TD>{mark ? <ShiftValue mark={mark} /> : none}</TD>
              <TD className="break-words">{row.department || none}</TD>
              {timed && <TD className="whitespace-nowrap tabular-nums">{row.in_at ? at(row.in_at) : none}</TD>}
              {timed && (
                <TD className="whitespace-nowrap tabular-nums">
                  {row.out_at ? at(row.out_at) : row.status === 'exit_missing' ? <span className="font-medium text-red-600">{t('Exit missing')}</span> : none}
                </TD>
              )}
              {timed && <TD className="whitespace-nowrap text-right font-semibold tabular-nums text-foreground">{hoursText(row.minutes, t)}</TD>}
              <TD>
                {marks.length === 0 && !row.checks?.length && !lateOf(row) ? none : (
                  <div className="flex flex-wrap items-center gap-1">
                    <LateMark minutes={lateOf(row)} />
                    <MarkBadges marks={marks} />
                    <PresenceMarks checks={row.checks} day={day} />
                  </div>
                )}
              </TD>
              <TD className="pr-4 sm:pr-5"><CallButton phone={row.phone} name={row.name} className="h-8 w-8" /></TD>
            </TR>
          );
        })}
      </TBody>
    </ScrollTable>
  );
}

/** How late they came for their shift, in whole minutes; null: on time, early, not come, or not known. */
function lateOf(row: TodayRow): number | null {
  return typeof row.late_min === 'number' && row.late_min >= 1 ? row.late_min : null;
}

/**
 * How late they came for their shift (the owner, 2026-12-25: "here in notes, tell how much time person was delayed
 * for their entry punch"), amber beside the day's other marks: "1 h 57 m late".
 */
function LateMark({ minutes, className }: { minutes: number | null; className?: string }) {
  const { t } = useT();
  if (minutes === null) return null;
  return (
    <span
      className={cn('inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-amber-800', className)}
      data-late={minutes}
    >
      <Clock className="h-3 w-3" aria-hidden="true" />
      {t('{time} late', { time: humanMinutes(minutes, t) })}
    </span>
  );
}

/**
 * A worker's row of today: their name, what they did and when, their shift (its sun or moon) and department,
 * today's hours, what the day is marked with; a button calls them. Who has not come has nothing to say of when,
 * and no hours: their row is the name, the shift and department, and the call.
 */
function WorkerToday({ row, day, shifts, href }: { row: TodayRow; day: string; shifts: AttendanceToday['shifts']; href: string }) {
  const { t, locale } = useT();
  // a night shift's entry was yesterday: its date is written with its time
  const at = (iso: string) => (onAnotherDay(iso, day) ? formatDateTime(iso, locale) : formatTime(iso, locale));
  let line: string | null;
  if (row.status === 'in') line = row.in_at ? t('In since {time}', { time: at(row.in_at) }) : t('In now');
  else if (row.status === 'not_come') line = null;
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
          {line && <p className={cn('truncate text-sm', row.status === 'exit_missing' ? 'font-medium text-red-600' : 'text-muted')}>{line}</p>}
          <DetailsLine worker={row} shifts={shifts} today />
          <LateMark minutes={lateOf(row)} className="mt-1" />
          <MarkBadges marks={row.status === 'exit_missing' ? row.marks.filter((m) => m !== 'exit_missing') : row.marks} className="mt-1" />
          {/* their presence punches today: made, not present (red), due now. Shown only: the hours beside are entries and exits */}
          <PresenceMarks checks={row.checks} day={day} className="mt-1" />
        </div>
        {row.status !== 'not_come' && <span className="shrink-0 text-base font-semibold tabular-nums text-foreground">{hoursText(row.minutes, t)}</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
      </AppLink>
      <CallButton phone={row.phone} name={row.name} />
    </div>
  );
}
