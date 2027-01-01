'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';

import { LoadProblem, failureWords } from '@/components/attendance-app/parts';
import { ListSkeleton } from '@/components/attendance-app/skeletons';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { ListEmpty, ListGroup, SummaryCard } from '@/components/ui/simple';
import { api } from '@/lib/api';
import {
  EVERYBODY, LEAVE_MAX_DAYS, LEAVE_NOTE_MAX, addDays, attendanceKeys, holidayToday, leaveBody, leaveDayCount, leaveFormOf, leaveFormProblem,
  leaveGroups, retryAttendance, type Leave, type LeaveForm, type Leaves,
} from '@/lib/attendance';
import { useAuth } from '@/lib/auth-context';
import { dayKeyToDate, formatDayMonth, formatFullDate, formatInt, formatWeekdayDayMonth } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { cn } from '@/lib/utils';
import { whoDid } from '@/lib/who';

/**
 * Leaves (the Team app's fifth tab; the owner, 2026-12-24: "add one more tab: Leaves, this can be accessed by
 * operator and admin, it helps in applying leaves, on that day no need to disturb any worker by sending whatsapp
 * alerts"). The factory's admins and operators put a worker on leave for a day or several, or everybody at once (a
 * holiday), and take a leave back. On a day of leave the worker gets no reminder to punch, no shift expects them,
 * and Attendance does not list them as "not come". Our staff read the same list; a worker with a sign-in does not
 * see who is on leave (the tab is not in their bar, and the server refuses them).
 *
 * What matters first: who is away today; then who is to be away; those over are folded under one line. On a computer
 * (the owner, 2026-12-24: "make better ui similar to dashboard") the two lists stand side by side.
 */
export function TeamLeaves() {
  const { factoryId } = useTeam();
  const { t, tn, locale } = useT();
  const { canWriteFactory, isInternalStaff } = useAuth();
  const allowed = canWriteFactory || isInternalStaff;
  const [open, setOpen] = useState<{ kind: 'add' } | { kind: 'leave'; leaveId: number } | null>(null);
  const [overOpen, setOverOpen] = useState(false);
  const query = useQuery({
    queryKey: attendanceKeys.leaves(factoryId),
    queryFn: ({ signal }) => api.attendanceLeaves(factoryId, { signal }),
    enabled: allowed,
    staleTime: JUST_FETCHED_MS,
    refetchOnWindowFocus: true,
    retry: retryAttendance,
  });
  if (!allowed) {
    return <SummaryCard tone="idle" title={t('Leaves are for admins and operators')} subtitle={t('Ask an admin of your factory about your leave.')} />;
  }
  const data = query.data;
  if (!data) {
    return query.isError
      ? <LoadProblem error={query.error} words={t('Could not load the leaves.')} onRetry={() => query.refetch()} />
      : <ListSkeleton />;
  }
  const groups = leaveGroups(data.leaves);
  const holiday = holidayToday(data.leaves);
  const away = groups.now.filter((l) => !l.everybody).length;
  const shown = open?.kind === 'leave' ? data.leaves.find((l) => l.leave_id === open.leaveId) ?? null : null;
  const row = (leave: Leave) => <LeaveRow key={leave.leave_id} leave={leave} today={data.today} onOpen={() => setOpen({ kind: 'leave', leaveId: leave.leave_id })} />;
  return (
    <div className="space-y-5">
      <SummaryCard
        tone={holiday || away > 0 ? 'warn' : 'good'}
        // nobody away: a tick, not a nought in a circle
        badge={holiday || away === 0 ? undefined : away}
        title={holiday
          ? t('Holiday today: everybody is on leave')
          : away > 0 ? tn(away, '{count} worker is on leave today', '{count} workers are on leave today') : t('Nobody is on leave today')}
        subtitle={t('Nobody on leave is sent a reminder, or listed as not come.')}
      />

      {canWriteFactory && (
        <Button type="button" className="h-12 w-full text-base lg:w-auto lg:px-6" data-leave-add onClick={() => setOpen({ kind: 'add' })}>
          <Plus className="mr-1.5 h-5 w-5" aria-hidden="true" />
          {t('Add a leave')}
        </Button>
      )}

      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0" data-leave-lists>
        <ListGroup title={t('On leave now')} count={groups.now.length}>
          {groups.now.length === 0 ? <ListEmpty>{t('Nobody is on leave today.')}</ListEmpty> : groups.now.map(row)}
        </ListGroup>

        <ListGroup title={t('Coming')} count={groups.coming.length}>
          {groups.coming.length === 0 ? <ListEmpty>{t('No leave is coming up.')}</ListEmpty> : groups.coming.map(row)}
        </ListGroup>
      </div>

      {groups.over.length > 0 && (
        <section className="space-y-2" data-leaves-over>
          <button
            type="button"
            aria-expanded={overOpen}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left text-sm text-muted shadow-sm ring-1 ring-gray-100 hover:bg-gray-50"
            onClick={() => setOverOpen(!overOpen)}
          >
            <span>{t('Over, in the last month')}<span> · {formatInt(groups.over.length, locale)}</span></span>
            <ChevronDown className={cn('h-4 w-4 shrink-0 text-gray-300 transition-transform', overOpen && 'rotate-180')} aria-hidden="true" />
          </button>
          {overOpen && (
            <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-100">{groups.over.map(row)}</div>
          )}
        </section>
      )}

      {open?.kind === 'add' && <AddLeaveSheet data={data} onClose={() => setOpen(null)} />}
      {open?.kind === 'leave' && shown && <LeaveSheet leave={shown} today={data.today} canWrite={canWriteFactory} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** A leave's days in words, always with the date: "Thu, 24 Dec", or "Thu, 24 Dec to Sat, 26 Dec". */
function useLeaveDays() {
  const { t, locale } = useT();
  return (from: string, to: string) => {
    const first = formatWeekdayDayMonth(dayKeyToDate(from), locale);
    return from === to ? first : t('{from} to {to}', { from: first, to: formatWeekdayDayMonth(dayKeyToDate(to), locale) });
  };
}

/** Whose leave it is: the worker's name, or "Everybody (holiday)"; a worker no longer on the list is said so. */
function useLeaveWho() {
  const { t } = useT();
  return (leave: Pick<Leave, 'everybody' | 'name'>) => (leave.everybody ? t('Everybody (holiday)') : leave.name ?? t('A worker no longer listed'));
}

/** One leave in a list: whose, which days and how many, and why; it opens to its sheet. */
function LeaveRow({ leave, today, onOpen }: { leave: Leave; today: string; onOpen: () => void }) {
  const { t, tn } = useT();
  const days = useLeaveDays();
  const who = useLeaveWho();
  return (
    <button
      type="button"
      data-leave={leave.leave_id}
      data-leave-state={leave.state}
      className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 active:bg-gray-100"
      onClick={onOpen}
    >
      <div className="min-w-0 flex-1">
        <p className="break-words font-medium text-foreground">
          {who(leave)}
          {leave.employee_code && <span className="ml-2 text-sm font-normal text-muted">{leave.employee_code}</span>}
        </p>
        <p className="break-words text-sm text-muted" data-leave-days>
          {days(leave.from_day, leave.to_day)}
          {leave.days > 1 && <span> · {tn(leave.days, '{count} day', '{count} days')}</span>}
          {leave.state === 'now' && leave.to_day === today && leave.days > 1 && <span> · {t('last day')}</span>}
        </p>
        {leave.note && <p className="break-words text-sm text-muted" data-leave-note>{leave.note}</p>}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </button>
  );
}

/**
 * A new leave: who (a worker by name, or everybody for a holiday), the days (today or tomorrow by one tap, or other
 * days from a calendar), and why, if anybody wants to say. Saved only when it can stand: somebody chosen, days that
 * are dates in order, within what the server takes.
 */
export function AddLeaveSheet({ data, onClose }: { data: Leaves; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t, tn, locale } = useT();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<LeaveForm>(() => leaveFormOf(data.today));
  const [pick, setPick] = useState<'today' | 'tomorrow' | 'other'>('today');
  const dayWords = useLeaveDays();
  const add = useMutation({
    mutationFn: () => api.attendanceAddLeave(factoryId, leaveBody(form)),
    onSuccess: () => {
      // Attendance counts who is away: every screen of the app reads again
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
      onClose();
    },
  });
  const tomorrow = addDays(data.today, 1);
  const problem = leaveFormProblem(form, data.days);
  const count = leaveDayCount(form.from, form.to);
  const choice = (on: boolean) => cn(
    'inline-flex h-11 items-center rounded-lg border px-3 text-sm font-medium transition-colors',
    on ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
  );
  const oneDay = (day: string, as: 'today' | 'tomorrow') => {
    setPick(as);
    setForm({ ...form, from: day, to: day });
  };
  const said: Record<Exclude<typeof problem, null | 'who'>, string> = {
    days: t('Choose the first and the last day, the last not before the first.'),
    range: t('Choose days from {from} to {to}.', { from: formatFullDate(dayKeyToDate(data.days.from), locale), to: formatFullDate(dayKeyToDate(data.days.to), locale) }),
    long: t('One leave can be at most {count} days long.', { count: formatInt(LEAVE_MAX_DAYS, locale) }),
  };
  return (
    <Sheet title={t('Add a leave')} onClose={onClose}>
      <div className="space-y-4">
        <Field label={t('Who')}>
          <Select aria-label={t('Who')} value={form.who} onChange={(e) => setForm({ ...form, who: e.target.value })}>
            <option value="" disabled>{t('Choose a worker')}</option>
            {data.workers.map((w) => (
              <option key={w.worker_id} value={w.worker_id}>{w.employee_code ? `${w.name} (${w.employee_code})` : w.name}</option>
            ))}
            <option value={EVERYBODY}>{t('Everybody (holiday)')}</option>
          </Select>
        </Field>
        <Field label={t('Days')}>
          <div role="group" aria-label={t('Days')} className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={pick === 'today'} data-leave-pick="today" className={choice(pick === 'today')} onClick={() => oneDay(data.today, 'today')}>{t('Today')}</button>
            <button type="button" aria-pressed={pick === 'tomorrow'} data-leave-pick="tomorrow" className={choice(pick === 'tomorrow')} onClick={() => oneDay(tomorrow, 'tomorrow')}>{t('Tomorrow')}</button>
            <button type="button" aria-pressed={pick === 'other'} data-leave-pick="other" className={choice(pick === 'other')} onClick={() => setPick('other')}>{t('Other days')}</button>
          </div>
          {pick === 'other' && (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <label className="block text-xs text-muted">
                {t('First day')}
                <Input type="date" aria-label={t('First day')} min={data.days.from} max={data.days.to} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value, to: form.to < e.target.value ? e.target.value : form.to })} />
              </label>
              <label className="block text-xs text-muted">
                {t('Last day')}
                <Input type="date" aria-label={t('Last day')} min={form.from || data.days.from} max={data.days.to} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
              </label>
            </div>
          )}
          <p className="pt-2 text-sm text-muted" data-leave-chosen={count > 0 ? `${form.from}/${form.to}` : ''}>
            {count > 0
              ? <>{dayWords(form.from, form.to)}{count > 1 && <span> · {tn(count, '{count} day', '{count} days')}</span>}</>
              : said.days}
          </p>
        </Field>
        <Field label={t('Why (optional)')}>
          <Input aria-label={t('Why (optional)')} maxLength={LEAVE_NOTE_MAX} placeholder={t('For example: fever, a wedding')} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </Field>
        <p className="text-xs text-muted">{t('On these days they get no reminder to punch, and are not listed as not come.')}</p>
        {problem !== null && problem !== 'who' && problem !== 'days' && <p className="text-sm text-amber-700" data-leave-problem={problem}>{said[problem]}</p>}
        {add.isError && <p className="text-sm text-red-600" role="alert">{failureWords(add.error, t('Could not save it. Try again.'))}</p>}
        <div className="flex gap-2">
          <Button type="button" className="h-12 flex-1 text-base" disabled={problem !== null || add.isPending} onClick={() => add.mutate()}>
            {add.isPending ? t('Saving…') : t('Save')}
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
        </div>
      </div>
    </Sheet>
  );
}

/**
 * One leave: whose, the days, why, who put it down and when; and, for the factory's admins and operators, the way
 * to take it back (kept on record; from then on it counts for nothing, and the days can be given again).
 */
export function LeaveSheet({ leave, today, canWrite, onClose }: { leave: Leave; today: string; canWrite: boolean; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t, tn, locale } = useT();
  const queryClient = useQueryClient();
  const days = useLeaveDays();
  const who = useLeaveWho();
  const takeBack = useMutation({
    mutationFn: () => api.attendanceCancelLeave(factoryId, leave.leave_id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
      onClose();
    },
  });
  const detail = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-foreground">{value}</dd>
    </div>
  );
  const state = leave.state === 'now' ? t('On leave now') : leave.state === 'coming' ? t('Coming') : t('Over');
  return (
    <Sheet title={t('Leave of {name}', { name: who(leave) })} onClose={onClose}>
      <div className="space-y-4" data-leave-sheet={leave.leave_id}>
        <dl className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
          {detail(t('Days'), <>{days(leave.from_day, leave.to_day)}{leave.days > 1 && <span className="font-normal text-muted"> · {tn(leave.days, '{count} day', '{count} days')}</span>}</>)}
          {detail(t('Status'), state)}
          {leave.note && detail(t('Why'), leave.note)}
          {leave.made_at && detail(t('Put down by'), `${whoDid(leave.made_by, t) ?? t('Admin')} · ${formatDayMonth(leave.made_at, locale)}`)}
        </dl>
        {canWrite && (
          <>
            <p className="text-xs text-muted">
              {leave.to_day < today
                ? t('This leave is over. Taken back, it is no longer listed.')
                : t('Taken back, they are expected and reminded again on these days.')}
            </p>
            {takeBack.isError && <p className="text-sm text-red-600" role="alert">{failureWords(takeBack.error, t('Could not save it. Try again.'))}</p>}
            <Button type="button" variant="ghost" className="h-12 w-full border text-base text-red-600" data-leave-back disabled={takeBack.isPending} onClick={() => takeBack.mutate()}>
              {takeBack.isPending ? t('Saving…') : t('Take this leave back')}
            </Button>
          </>
        )}
        <Button type="button" variant="ghost" className="h-12 w-full" onClick={onClose}>{t('Close')}</Button>
      </div>
    </Sheet>
  );
}
