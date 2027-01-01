'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { AddEntrySheet, ChangeTimeSheet, CheckReviewSheet, ReasonSheet } from '@/components/attendance-app/correction-sheets';
import { LateMark, LoadProblem, MarkBadges, MonthFilter, lateOf } from '@/components/attendance-app/parts';
import { PresenceList, PresenceMarks } from '@/components/attendance-app/presence';
import { MonthSkeleton } from '@/components/attendance-app/skeletons';
import { CallButton } from '@/components/attendance-app/call-button';
import { useTeam } from '@/components/attendance-app/team-context';
import { DetailsLine } from '@/components/attendance-app/worker-details';
import { WorkerManagePanel } from '@/components/attendance-app/workers';
import { AppLink } from '@/components/ui/app-link';
import { Button } from '@/components/ui/button';
import { ScrollTable } from '@/components/ui/load-more';
import { Sheet } from '@/components/ui/sheet';
import { ListEmpty, ListGroup, NumberTile, NumberTiles } from '@/components/ui/simple';
import { TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { api } from '@/lib/api';
import {
  attendanceKeys, choiceForMonth, defaultDayIn, hasPenalties, hoursText, madeLateBy, monthName, monthOfChoice, onAnotherDay, penaltyParts, penaltyText,
  retryAttendance, totalHoursText, type DayRow, type MonthChoice, type PresencePunch, type PunchEvent, type Stay,
} from '@/lib/attendance';
import { teamHref } from '@/lib/attendance-app';
import { useAuth } from '@/lib/auth-context';
import { dayKeyToDate, formatDateTime, formatFullDate, formatInt, formatTime, formatWeekdayDayMonth } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { useComputerScreen } from '@/lib/use-wide-screen';
import { cn } from '@/lib/utils';
import { whoDid } from '@/lib/who';

type Open =
  | { kind: 'day'; day: string }
  | { kind: 'add'; day: string; dir: 'in' | 'out'; stay?: Stay }
  | { kind: 'change'; event: PunchEvent }
  | { kind: 'turn'; event: PunchEvent; day: string }
  | { kind: 'cancel'; event: PunchEvent; day: string }
  | { kind: 'decide'; check: PresencePunch; present: boolean }
  | null;

/**
 * One worker's month (the Team app): This month or Last month by one tap (or any month), the totals (days present,
 * hours), then one row per day with its entry, exit, hours and marks. A day opens to its stays, each entry and exit
 * with where it came from; the factory's admins add an entry or exit, change the time of one, count a punch as the
 * other direction, or cancel one there, always with a reason. Hours that are not known are a dash, and are left out of
 * the total. The penalty, of coming late and of presence punches made late or missed, stands beside the hours, never in
 * them (the owner, 2026-12-28 and 2026-12-31).
 *
 * For the factory's admins and its operator a second tab, Manage, has everything about the worker in place: their
 * details, a day's shift, their punch alert, their fingers (the owner, 2026-12-24: "i want manage tab in worker
 * profile itself, as easy as possible"). ?tab=manage opens on it.
 *
 * On a computer (the owner, 2026-12-24: "make better ui similar to dashboard") the days are a table, and the Manage
 * tab is in two columns.
 */
export function WorkerMonth({ workerId }: { workerId: string }) {
  const { factoryId, base } = useTeam();
  const { t, locale } = useT();
  const { canWriteFactory } = useAuth();
  const params = useSearchParams();
  const computer = useComputerScreen();
  const asked = params?.get('month') ?? null;
  const [choice, setChoice] = useState<MonthChoice>(() => choiceForMonth(asked) ?? { kind: 'this' });
  const [tab, setTab] = useState<'attendance' | 'manage'>(() => (params?.get('tab') === 'manage' ? 'manage' : 'attendance'));
  const managing = canWriteFactory && tab === 'manage';
  const [open, setOpen] = useState<Open>(null);
  const month = monthOfChoice(choice);
  const query = useQuery({
    queryKey: attendanceKeys.workerDays(factoryId, workerId, month),
    queryFn: ({ signal }) => api.attendanceWorkerDays(factoryId, workerId, month, { signal }),
    placeholderData: keepPreviousData,
    staleTime: JUST_FETCHED_MS,
    refetchOnWindowFocus: true,
    retry: retryAttendance,
  });
  const data = query.data;
  const stale = query.isPlaceholderData;
  const back = (
    <AppLink href={teamHref(base, '/workers')} className="inline-flex items-center gap-1 text-sm font-medium text-primary">
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      {t('Workers')}
    </AppLink>
  );
  if (!data) {
    return (
      <div className="space-y-5">
        {back}
        {query.isError
          ? <LoadProblem error={query.error} words={t('Could not load this worker\'s attendance.')} onRetry={() => query.refetch()} />
          : <MonthSkeleton />}
      </div>
    );
  }
  const worker = data.worker;
  const days = [...data.days].reverse();   // newest first: today is at the top
  const shown = open?.kind === 'day' ? data.days.find((d) => d.day === open.day) ?? null : null;
  return (
    <div className="space-y-5">
      <div>
        {back}
        <div className="mt-2 flex items-center gap-3">
          <h2 className="min-w-0 flex-1 truncate text-xl font-semibold text-foreground">
            {worker.name}
            {worker.employee_code && <span className="ml-2 text-sm font-normal text-muted">{worker.employee_code}</span>}
          </h2>
          <CallButton phone={worker.phone} name={worker.name} />
        </div>
        <DetailsLine worker={{ role: worker.role ?? null, department: worker.department, shift_id: worker.shift_id }} shifts={data.shifts} className="mt-0.5 text-sm" />
        {worker.status !== 'active' && <p className="text-sm text-muted">{t('Left the factory')}</p>}
      </div>

      {canWriteFactory && <WorkerTabs tab={tab} onTab={setTab} />}
      {managing ? <WorkerManagePanel workerId={workerId} /> : (
      <>
      <MonthFilter choice={choice} month={month} onChoose={setChoice} />

      <div className={cn('space-y-5 transition-opacity', stale && 'opacity-60')} aria-busy={stale}>
        <NumberTiles>
          <NumberTile label={t('Days present')} value={formatInt(data.totals.days_present, locale)} />
          <NumberTile label={t('Hours')} value={totalHoursText(data.totals, t)} />
          {data.totals.incomplete_days > 0 && (
            <NumberTile label={t('Days not complete')} value={formatInt(data.totals.incomplete_days, locale)} tone="bad" hint={t('Left out of the hours')} />
          )}
          {(data.totals.penalty_min ?? 0) > 0 && (
            <NumberTile label={t('Penalty')} value={penaltyText(data.totals.penalty_min, t)} tone="warn" hint={t('Not taken from the hours')} />
          )}
        </NumberTiles>

        {canWriteFactory && (
          <Button type="button" variant="secondary" className="h-11 w-full lg:w-auto lg:px-5" onClick={() => setOpen({ kind: 'add', day: defaultDayIn(data.month), dir: 'in' })}>
            {t('Add an entry or exit')}
          </Button>
        )}

        <ListGroup title={monthName(data.month, locale)} count={days.length}>
          {days.length === 0
            ? <ListEmpty>{t('No entry or exit in this month.')}</ListEmpty>
            : computer
              ? <DayTable days={days} month={data.month} penalties={hasPenalties(data)} onOpen={(day) => setOpen({ kind: 'day', day })} />
              : days.map((d) => <DayButton key={d.day} day={d} onOpen={() => setOpen({ kind: 'day', day: d.day })} />)}
        </ListGroup>
      </div>
      </>
      )}

      {open?.kind === 'day' && shown && (
        <DaySheet
          day={shown}
          name={worker.name}
          presenceMinutes={data.checks?.minutes}
          canWrite={canWriteFactory}
          onAdd={(dir, stay) => setOpen({ kind: 'add', day: shown.day, dir, stay })}
          onChange={(event) => setOpen({ kind: 'change', event })}
          onTurn={(event) => setOpen({ kind: 'turn', event, day: shown.day })}
          onCancel={(event) => setOpen({ kind: 'cancel', event, day: shown.day })}
          onDecide={(check, present) => setOpen({ kind: 'decide', check, present })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'add' && (
        <AddEntrySheet worker={{ worker_id: worker.worker_id, name: worker.name }} day={open.day} dir={open.dir} stay={open.stay} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'change' && (
        <ChangeTimeSheet worker={{ worker_id: worker.worker_id, name: worker.name }} event={open.event} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'turn' && open.event.punch_id !== null && (
        <TurnSheet event={open.event} name={worker.name} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'cancel' && <CancelSheet event={open.event} name={worker.name} onClose={() => setOpen(null)} />}
      {open?.kind === 'decide' && (
        <CheckReviewSheet
          item={{ worker_id: worker.worker_id, name: worker.name, due_at: open.check.due_at, late: madeLateBy(open.check) !== null, penalty_min: open.check.penalty_min ?? open.check.removed?.minutes }}
          present={open.present}
          listed={false}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

/** Attendance | Manage: two tabs under the worker's name, for those who can change things. */
function WorkerTabs({ tab, onTab }: { tab: 'attendance' | 'manage'; onTab: (tab: 'attendance' | 'manage') => void }) {
  const { t } = useT();
  const chip = (on: boolean) => cn(
    'flex h-10 min-w-0 flex-1 items-center justify-center rounded-lg px-2 text-sm font-medium transition-colors',
    on ? 'bg-white text-foreground shadow-sm ring-1 ring-gray-200' : 'text-muted hover:text-foreground',
  );
  return (
    <div role="tablist" aria-label={t('Worker')} className="flex w-full gap-1 rounded-xl bg-slate-100 p-1 lg:max-w-sm" data-worker-tabs>
      <button type="button" role="tab" aria-selected={tab === 'attendance'} data-worker-tab="attendance" className={chip(tab === 'attendance')} onClick={() => onTab('attendance')}>
        {t('Attendance')}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'manage'} data-worker-tab="manage" className={chip(tab === 'manage')} onClick={() => onTab('manage')}>
        {t('Manage')}
      </button>
    </div>
  );
}

/** An entry's or exit's time, with its date when it is on another day than the row's (a night shift's exit). */
function useTimeOn(day: string): (iso: string) => string {
  const { locale } = useT();
  return (iso) => (onAnotherDay(iso, day) ? formatDateTime(iso, locale) : formatTime(iso, locale));
}

/** A day's row: the date, its first entry and last exit, how late they came, its hours, its marks. Opens the day. */
function DayButton({ day, onOpen }: { day: DayRow; onOpen: () => void }) {
  const { t, locale } = useT();
  const at = useTimeOn(day.day);
  const line = day.in_at && day.out_at
    ? t('{from} to {to}', { from: at(day.in_at), to: at(day.out_at) })
    : day.in_at
      ? t('In at {time}', { time: at(day.in_at) })
      : day.out_at
        ? t('Out at {time}', { time: at(day.out_at) })
        : '—';
  return (
    <button type="button" className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-gray-50 active:bg-gray-100" onClick={onOpen} data-day={day.day}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground">{formatWeekdayDayMonth(dayKeyToDate(day.day), locale)}</p>
        <p className="truncate text-sm text-muted">{line}</p>
        <LateMark minutes={lateOf(day)} className="mt-1" />
        <MarkBadges marks={day.marks} className="mt-1" />
        <PresenceMarks checks={day.checks} day={day.day} penalty={day.penalty_min} className="mt-1" />
      </div>
      <span className="shrink-0 text-base font-semibold tabular-nums text-foreground">{hoursText(day.minutes, t)}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </button>
  );
}

/**
 * The month's days on a computer, as the dashboard's lists are there: a table, newest first, a day a line with its
 * first entry, last exit, hours and marks, and where the factory has penalties (hasPenalties) the day's in a column of
 * its own. A line opens the day, as a row does on a phone.
 */
function DayTable({ days, month, penalties, onOpen }: { days: readonly DayRow[]; month: string; penalties: boolean; onOpen: (day: string) => void }) {
  const { t } = useT();
  return (
    <ScrollTable rowCount={days.length} resetKey={month}>
      <THead>
        <tr>
          <TH className="pl-4 sm:pl-5">{t('Day')}</TH>
          <TH>{t('Entry')}</TH>
          <TH>{t('Exit')}</TH>
          <TH className="text-right">{t('Hours')}</TH>
          {penalties && <TH className="text-right">{t('Penalty')}</TH>}
          <TH>{t('Notes')}</TH>
          <TH className="w-10 pr-4 sm:pr-5" />
        </tr>
      </THead>
      <TBody>
        {days.map((d) => <DayLine key={d.day} day={d} penalties={penalties} onOpen={() => onOpen(d.day)} />)}
      </TBody>
    </ScrollTable>
  );
}

/** One day of the table: its date (a button, for keyboards), entry, exit, hours, penalty, how late and its marks. The whole line opens it. */
function DayLine({ day, penalties, onOpen }: { day: DayRow; penalties: boolean; onOpen: () => void }) {
  const { t, locale } = useT();
  const at = useTimeOn(day.day);
  const none = <span className="text-muted">—</span>;
  return (
    <TR className="cursor-pointer" onClick={onOpen} data-day={day.day}>
      <TD className="pl-4 sm:pl-5">
        <button
          type="button"
          className="whitespace-nowrap font-medium text-foreground hover:text-primary hover:underline"
          onClick={(e) => { e.stopPropagation(); onOpen(); }}
        >
          {formatWeekdayDayMonth(dayKeyToDate(day.day), locale)}
        </button>
      </TD>
      <TD className="whitespace-nowrap tabular-nums">{day.in_at ? at(day.in_at) : none}</TD>
      <TD className="whitespace-nowrap tabular-nums">{day.out_at ? at(day.out_at) : none}</TD>
      <TD className="whitespace-nowrap text-right font-semibold tabular-nums text-foreground">{hoursText(day.minutes, t)}</TD>
      {penalties && <PenaltyCell minutes={day.penalty_min} />}
      <TD>
        {day.marks.length === 0 && !day.checks?.length && !lateOf(day) ? none : (
          <div className="flex flex-wrap items-center gap-1">
            <LateMark minutes={lateOf(day)} />
            <MarkBadges marks={day.marks} />
            <PresenceMarks checks={day.checks} day={day.day} />
          </div>
        )}
      </TD>
      <TD className="pr-4 sm:pr-5"><ChevronRight className="h-4 w-4 text-gray-300" aria-hidden="true" /></TD>
    </TR>
  );
}

/** A penalty in a table's own column: amber, or a dash for none. */
export function PenaltyCell({ minutes, className }: { minutes: number | undefined; className?: string }) {
  const { t } = useT();
  return (
    <TD className={cn('whitespace-nowrap text-right tabular-nums', className)}>
      <span className={(minutes ?? 0) > 0 ? 'font-medium text-amber-800' : 'text-muted'} data-penalty-cell={minutes ?? 0}>{penaltyText(minutes, t)}</span>
    </TD>
  );
}

/** One entry or exit in a day's sheet: which, when, where it came from, and what an admin can do with it. */
function EventLine({ event, day, canWrite, onChange, onTurn, onCancel }: {
  event: PunchEvent;
  day: string;
  canWrite: boolean;
  onChange: (event: PunchEvent) => void;
  onTurn: (event: PunchEvent) => void;
  onCancel: (event: PunchEvent) => void;
}) {
  const { t } = useT();
  const at = useTimeOn(day);
  const why = event.reason ? t('{name}: {reason}', { name: whoDid(event.by, t) ?? t('Admin'), reason: event.reason }) : null;
  return (
    <div className="px-3 py-2.5" data-event={event.dir}>
      <p className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-foreground">{event.dir === 'in' ? t('Entry') : t('Exit')}</span>
        <span className="tabular-nums text-foreground">{at(event.at)}</span>
      </p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span data-was={event.was}>
          {event.was
            ? t('Changed by hand, was {time}', { time: at(event.was) })
            : event.by_hand ? t('By hand') : event.changed ? t('From the terminal, changed by hand') : t('From the terminal')}
        </span>
        {event.uncertain && <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">{t('Time not certain')}</span>}
      </p>
      {why && <p className="mt-0.5 text-xs text-muted">{why}</p>}
      {canWrite && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="ghost" size="sm" className="h-8 border" onClick={() => onChange(event)}>{t('Change the time')}</Button>
          {event.punch_id !== null && (
            <Button type="button" variant="ghost" size="sm" className="h-8 border" onClick={() => onTurn(event)}>
              {event.dir === 'in' ? t('Count as an exit') : t('Count as an entry')}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" className="h-8 border text-red-600" onClick={() => onCancel(event)}>
            {t('Do not count')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** A stay's own line: whole (its hours), still inside, or what is missing. */
function StayState({ stay }: { stay: Stay }) {
  const { t } = useT();
  if (stay.state === 'complete') return <>{hoursText(stay.minutes, t)}</>;
  if (stay.state === 'open') return <span className="text-emerald-700">{t('In now')}</span>;
  return <span className="text-red-600">{stay.state === 'exit_missing' ? t('Exit missing') : t('Entry missing')}</span>;
}

/** A day opened: its stays, each with its entry and exit; what is missing can be added by an admin. */
export function DaySheet({ day, name, presenceMinutes, canWrite, onAdd, onChange, onTurn, onCancel, onDecide, onClose }: {
  day: DayRow;
  name: string;
  /** How long a presence punch stays open at this factory; none where it has none. */
  presenceMinutes?: number;
  canWrite: boolean;
  /** `stay`: the one it is missing from; none: anything of the day. */
  onAdd: (dir: 'in' | 'out', stay?: Stay) => void;
  onChange: (event: PunchEvent) => void;
  onTurn: (event: PunchEvent) => void;
  onCancel: (event: PunchEvent) => void;
  /** They were present at a presence punch made late or missed: its penalty is taken away (true), or put back (false). */
  onDecide: (check: PresencePunch, present: boolean) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const parts = penaltyParts(day);
  return (
    <Sheet title={`${name} · ${formatFullDate(dayKeyToDate(day.day), locale)}`} onClose={onClose}>
      <div className="space-y-4">
        {day.stays.map((stay, i) => (
          <div key={`${stay.in?.at ?? ''}-${stay.out?.at ?? ''}-${i}`} className="overflow-hidden rounded-xl border" data-stay={stay.state}>
            <p className="flex items-center justify-between gap-3 bg-slate-50 px-3 py-2 text-sm font-semibold text-foreground">
              <span>{t('Stay {n}', { n: i + 1 })}</span>
              <span className="tabular-nums"><StayState stay={stay} /></span>
            </p>
            <div className="divide-y divide-gray-100">
              {stay.in && <EventLine event={stay.in} day={day.day} canWrite={canWrite} onChange={onChange} onTurn={onTurn} onCancel={onCancel} />}
              {stay.out && <EventLine event={stay.out} day={day.day} canWrite={canWrite} onChange={onChange} onTurn={onTurn} onCancel={onCancel} />}
              {canWrite && stay.state === 'exit_missing' && (
                <div className="px-3 py-2.5">
                  <Button type="button" size="sm" className="h-9" onClick={() => onAdd('out', stay)}>{t('Add the exit')}</Button>
                </div>
              )}
              {canWrite && stay.state === 'entry_missing' && (
                <div className="px-3 py-2.5">
                  <Button type="button" size="sm" className="h-9" onClick={() => onAdd('in', stay)}>{t('Add the entry')}</Button>
                </div>
              )}
            </div>
          </div>
        ))}
        <p className="flex items-center justify-between gap-3 px-1 text-sm">
          <span className="text-muted">{t('Hours on this day')}</span>
          <span className="text-base font-semibold tabular-nums text-foreground">{hoursText(day.minutes, t)}</span>
        </p>
        {(day.penalty_min ?? 0) > 0 && (
          <div className="space-y-1 px-1 text-sm" data-day-penalty={day.penalty_min}>
            <p className="flex items-center justify-between gap-3">
              <span className="text-muted">{t('Penalty on this day')}</span>
              <span className="text-base font-semibold tabular-nums text-amber-800">{penaltyText(day.penalty_min, t)}</span>
            </p>
            {parts && <PenaltyPart name={t('Came late')} minutes={parts.late} />}
            {parts && parts.presence > 0 && <PenaltyPart name={t('Presence punches')} minutes={parts.presence} />}
          </div>
        )}
        <PresenceList checks={day.checks} day={day.day} minutes={presenceMinutes} onDecide={canWrite ? onDecide : undefined} />
        <div className="flex gap-2">
          {canWrite && <Button type="button" variant="secondary" className="h-11 flex-1" onClick={() => onAdd('in')}>{t('Add an entry or exit')}</Button>}
          <Button type="button" variant="ghost" className="h-11 border" onClick={onClose}>{t('Close')}</Button>
        </div>
      </div>
    </Sheet>
  );
}

/** What a day's penalty is made of, a line each. */
function PenaltyPart({ name, minutes }: { name: string; minutes: number }) {
  const { t } = useT();
  return (
    <p className="flex items-center justify-between gap-3 pl-3 text-xs text-muted" data-penalty-part={minutes}>
      <span>{name}</span>
      <span className="tabular-nums">{penaltyText(minutes, t)}</span>
    </p>
  );
}

/** A punch counted as the other direction: an entry the terminal took for an exit, or the other way round. */
function TurnSheet({ event, name, onClose }: { event: PunchEvent; name: string; onClose: () => void }) {
  const { t, locale } = useT();
  const to: 'in' | 'out' = event.dir === 'in' ? 'out' : 'in';
  const when = formatDateTime(event.at, locale);
  return (
    <ReasonSheet
      title={to === 'out' ? t('Count as an exit') : t('Count as an entry')}
      what={to === 'out'
        ? t('{name}\'s punch at {time} will count as an exit. The punch itself is kept as the terminal recorded it.', { name, time: when })
        : t('{name}\'s punch at {time} will count as an entry. The punch itself is kept as the terminal recorded it.', { name, time: when })}
      label={t('Save')}
      body={(reason) => ({ kind: 'direction', punch_id: event.punch_id as number, dir: to, reason })}
      onClose={onClose}
    />
  );
}

/** An entry or exit that should not count: a terminal's punch (kept, readable) or one by hand (the one it changed counts again). */
export function CancelSheet({ event, name, onClose }: { event: PunchEvent; name: string; onClose: () => void }) {
  const { t, locale } = useT();
  const when = formatDateTime(event.at, locale);
  return (
    <ReasonSheet
      title={t('Do not count')}
      what={event.was
        ? t('{name}\'s change to {time} will no longer count: the time before it counts again.', { name, time: when })
        : event.by_hand
        ? t('{name}\'s entry by hand at {time} will no longer count.', { name, time: when })
        : t('{name}\'s punch at {time} will no longer count. It is kept as the terminal recorded it.', { name, time: when })}
      label={t('Do not count')}
      danger
      body={(reason) => (event.punch_id !== null
        ? { kind: 'cancel', punch_id: event.punch_id, reason }
        : { kind: 'cancel', ref_id: event.correction_id as number, reason })}
      onClose={onClose}
    />
  );
}
