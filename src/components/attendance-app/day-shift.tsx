'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { ShiftPicker, ShiftValue } from '@/components/attendance-app/worker-details';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import {
  addDays, attendanceKeys, dayPickOf, dayShiftChanges, ownShiftOn, shiftDayAllowed, shiftMark, shiftOfDay,
  type DayPick, type ShiftDayRange, type TeamShift, type TeamWorker,
} from '@/lib/attendance';
import { dayKeyToDate, formatDayMonth, formatWeekdayDayMonth } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

/**
 * A worker's shift for one day (the owner, 2026-12-24: "operator will change the shift of a day anytime they
 * want"). The factory's admins put a worker on another shift, or on none, for today, tomorrow or any day to come,
 * without touching their usual shift (that one is with their details). The day's shift decides which shift expects
 * them that day and when their reminder to punch goes; taking it back puts them on their usual shift again.
 *
 * Today is the server's (the day after the first day it lets be set: lib/attendance.ts ShiftDayRange), not this
 * phone's clock: a phone set to another date must not move a worker on the wrong day.
 */

/** Today as the server has it: the range starts yesterday. */
const todayOf = (range: ShiftDayRange) => addDays(range.from, 1);

/** A day as a row says it: "Today · Thu, 24 Dec", "Tomorrow · Fri, 25 Dec", else "Sat, 26 Dec". The date is always there. */
function useDayWords(today: string) {
  const { t, locale } = useT();
  return (day: string) => {
    const date = formatWeekdayDayMonth(dayKeyToDate(day), locale);
    const pick = dayPickOf(day, today);
    return pick === 'today' ? `${t('Today')} · ${date}` : pick === 'tomorrow' ? `${t('Tomorrow')} · ${date}` : date;
  };
}

/**
 * In a worker's sheet: the days they have a shift of their own, each opening to be changed or taken back, and the
 * way to set another. Nothing where the factory has no shifts, or the server does not take a day's shift yet.
 */
export function DayShiftBlock({ worker, shifts, range, onOpen }: {
  worker: TeamWorker;
  shifts: readonly TeamShift[] | undefined;
  range: ShiftDayRange | undefined;
  /** Open the sheet: on one of the listed days, or (null) to set a new one. */
  onOpen: (day: string | null) => void;
}) {
  const { t } = useT();
  const words = useDayWords(range ? todayOf(range) : '');
  if (!range || !shifts || shifts.length === 0) return null;
  const days = (worker.shift_days ?? []).filter((one) => shiftDayAllowed(one.day, range));
  return (
    <div data-day-shifts>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-foreground">{t('Shift for one day')}</p>
        <Button type="button" variant="secondary" size="sm" className="h-9" data-day-shift-new onClick={() => onOpen(null)}>{t('Change')}</Button>
      </div>
      {days.length === 0 ? (
        <p className="text-sm text-muted">{t('On their usual shift every day.')}</p>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
          {days.map((one) => {
            const mark = shiftMark(shifts, one.shift_id);
            return (
              <li key={one.day}>
                <button
                  type="button"
                  data-shift-day={one.day}
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-gray-50 active:bg-gray-100"
                  onClick={() => onOpen(one.day)}
                >
                  <span className="min-w-0 break-words text-foreground">{words(one.day)}</span>
                  <span className="flex shrink-0 items-center gap-2 font-medium text-foreground">
                    {mark ? <ShiftValue mark={mark} /> : t('No shift')}
                    <ChevronRight className="h-4 w-4 text-gray-300" aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Set a worker's shift for one day: the day (today, tomorrow, or another one from the calendar), then the shift or
 * "No shift". Opens on the shift they are on that day already; a day that has a shift of its own can be put back
 * on their usual shift. Saving is offered only when it would change something.
 */
export function DayShiftSheet({ worker, shifts, range, day: first, onClose }: {
  worker: TeamWorker;
  shifts: readonly TeamShift[];
  range: ShiftDayRange;
  /** The day it opens on; null: today. */
  day: string | null;
  onClose: () => void;
}) {
  const { factoryId } = useTeam();
  const { t, locale } = useT();
  const queryClient = useQueryClient();
  const today = todayOf(range);
  const start = first ?? today;
  const [day, setDay] = useState(start);
  const [pick, setPick] = useState<DayPick>(() => dayPickOf(start, today));
  const [shiftId, setShiftId] = useState(() => shiftOfDay(worker, start));
  const words = useDayWords(today);
  const done = () => {
    // Today counts each shift's workers for the day: every screen of the app reads again
    void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
    onClose();
  };
  const save = useMutation({
    mutationFn: () => api.attendanceSetDayShift(factoryId, worker.worker_id, day, shiftId || null),
    onSuccess: done,
  });
  const back = useMutation({
    mutationFn: () => api.attendanceClearDayShift(factoryId, worker.worker_id, day),
    onSuccess: done,
  });
  /** Another day: the shift shown is the one they are on that day. */
  const goTo = (next: string, as: DayPick) => {
    setPick(as);
    setDay(next);
    setShiftId(shiftOfDay(worker, next));
  };
  const allowed = shiftDayAllowed(day, range);
  const own = allowed ? ownShiftOn(worker, day) : undefined;
  const busy = save.isPending || back.isPending;
  const failed = save.isError ? save.error : back.isError ? back.error : null;
  const choice = (on: boolean) => cn(
    'inline-flex h-11 items-center rounded-lg border px-3 text-sm font-medium transition-colors',
    on ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
  );
  return (
    <Sheet title={t('Shift of {name} for one day', { name: worker.name })} onClose={onClose}>
      <div className="space-y-4">
        <Field label={t('Day')}>
          <div role="group" aria-label={t('Day')} className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={pick === 'today'} data-day-pick="today" className={choice(pick === 'today')} onClick={() => goTo(today, 'today')}>{t('Today')}</button>
            <button type="button" aria-pressed={pick === 'tomorrow'} data-day-pick="tomorrow" className={choice(pick === 'tomorrow')} onClick={() => goTo(addDays(today, 1), 'tomorrow')}>{t('Tomorrow')}</button>
            <button type="button" aria-pressed={pick === 'other'} data-day-pick="other" className={choice(pick === 'other')} onClick={() => goTo(day, 'other')}>{t('Another day')}</button>
          </div>
          {pick === 'other' && (
            <div className="pt-2">
              <Input
                type="date"
                aria-label={t('Another day')}
                min={range.from}
                max={range.to}
                value={day}
                onChange={(e) => goTo(e.target.value, 'other')}
              />
            </div>
          )}
          <p className="pt-2 text-sm text-muted" data-day-chosen={allowed ? day : ''}>
            {allowed
              ? words(day)
              : t('Choose a day from {from} to {to}.', { from: formatDayMonth(dayKeyToDate(range.from), locale), to: formatDayMonth(dayKeyToDate(range.to), locale) })}
          </p>
        </Field>
        <Field label={t('Shift')}>
          <ShiftPicker shifts={shifts} value={shiftId} onChange={setShiftId} />
        </Field>
        <p className="text-xs text-muted">{t('For that day only. Their usual shift does not change.')}</p>
        {failed && <p className="text-sm text-red-600" role="alert">{failureWords(failed, t('Could not save it. Try again.'))}</p>}
        <div className="flex gap-2">
          <Button type="button" className="h-12 flex-1 text-base" disabled={!allowed || busy || !dayShiftChanges(worker, day, shiftId)} onClick={() => save.mutate()}>
            {save.isPending ? t('Saving…') : t('Save')}
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
        </div>
        {own && (
          <Button type="button" variant="ghost" className="h-12 w-full border text-base" data-day-shift-back disabled={busy} onClick={() => back.mutate()}>
            {back.isPending ? t('Saving…') : t('Back to their usual shift')}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
