'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { api } from '@/lib/api';
import {
  HALF_SHIFT, attendanceKeys, checkEveryHours, checkEveryPicked, checkEveryValue, onAnotherDay, presenceCloses, presenceSummary,
  type PresencePunch, type TeamWorker,
} from '@/lib/attendance';
import { formatDateTime, formatInt, formatTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { humanMinutes } from '@/lib/plain-words';
import { cn } from '@/lib/utils';

/**
 * Presence punches in the Team app (the owner, 2026-12-24: "owner wants multiple punces within shifts to determine
 * if employees are present"). A worker who is in is asked every few hours of their shift to touch the terminal,
 * and stays in. Here: what a list shows of them (made, missed, due now), and the one thing a factory sets, per
 * worker: how often ("punch alert in: every 1 hour, every 2 hour, ... every (shift duration/2) hour").
 *
 * A missed one is shown, never counted ("only shown that employee was not present at that time"): no hours and no
 * count on these screens changes with it. One made late or missed has a penalty (the owner, 2026-12-28), written
 * beside the hours. Whether a factory has presence punches at all is our staff's to switch on; where it has none,
 * nothing here is drawn.
 */

const CHIP = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums';
/** More missed ones than this in a row are counted instead of listed: a row stays one line on a phone. */
const MISSED_LISTED = 2;

/** A time of `day` as a row writes it; one of another day (a night shift after midnight) carries its date. */
function useTimeOf(day: string) {
  const { locale } = useT();
  return (iso: string) => (onAnotherDay(iso, day) ? formatDateTime(iso, locale) : formatTime(iso, locale));
}

/** What presence punches made late or missed cost: "2 h 50 m penalty". Nothing when there is none. */
export function PenaltyMark({ minutes, running = false }: { minutes: number | null | undefined; running?: boolean }) {
  const { t } = useT();
  if (!minutes || minutes <= 0) return null;
  const time = humanMinutes(minutes, t);
  return (
    <span className={cn(CHIP, 'bg-amber-50 text-amber-800')} data-penalty={minutes}>
      {running ? t('{time} penalty so far', { time }) : t('{time} penalty', { time })}
    </span>
  );
}

/**
 * A row's presence punches in short: a tick with how many were made, a cross with the time of each one missed
 * (their count when there are many), "Punch due" while one is open, and what those late or missed cost in all
 * (`penalty`, in minutes; left out where a column says it). Nothing when there is nothing to say.
 */
export function PresenceMarks({ checks, day, penalty, className }: {
  checks: readonly PresencePunch[] | undefined;
  day: string;
  penalty?: number;
  className?: string;
}) {
  const { t, tn, locale } = useT();
  const at = useTimeOf(day);
  const summary = presenceSummary(checks);
  if (!summary) return null;
  const { made, missed, open } = summary;
  return (
    <span className={cn('flex flex-wrap items-center gap-1', className)} data-presence>
      {made > 0 && (
        <span className={cn(CHIP, 'bg-emerald-50 text-emerald-700')} data-presence-made={made} aria-label={tn(made, 'Present {count} time', 'Present {count} times')}>
          <Check className="h-3 w-3" aria-hidden="true" />
          {formatInt(made, locale)}
        </span>
      )}
      {missed.length > MISSED_LISTED ? (
        <span className={cn(CHIP, 'bg-red-50 text-red-700')} data-presence-missed={missed.length} aria-label={tn(missed.length, 'Not present {count} time', 'Not present {count} times')}>
          <X className="h-3 w-3" aria-hidden="true" />
          {formatInt(missed.length, locale)}
        </span>
      ) : missed.map((one) => (
        <span key={one.due_at} className={cn(CHIP, 'bg-red-50 text-red-700')} data-presence-missed={one.due_at} aria-label={t('Not present at {time}', { time: at(one.due_at) })}>
          <X className="h-3 w-3" aria-hidden="true" />
          {at(one.due_at)}
        </span>
      ))}
      {open && <span className={cn(CHIP, 'bg-amber-50 text-amber-800')} data-presence-open>{t('Punch due')}</span>}
      <PenaltyMark minutes={penalty} />
    </span>
  );
}

/**
 * A day's presence punches in full, for the day's sheet: each with when it was due, what became of it and, late or
 * missed, its penalty. `minutes`: how long one stays open (for "until"), where the factory still has them.
 * `onPresent`: for those who can say that the worker was present all the same, which takes the penalty away.
 */
export function PresenceList({ checks, day, minutes, onPresent }: {
  checks: readonly PresencePunch[] | undefined;
  day: string;
  minutes?: number;
  onPresent?: (check: PresencePunch) => void;
}) {
  const { t } = useT();
  const at = useTimeOf(day);
  if (!checks || checks.length === 0) return null;
  const costly = checks.some((one) => (one.penalty_min ?? 0) > 0);
  return (
    <div data-presence-list>
      <p className="mb-2 text-sm font-semibold text-foreground">{t('Presence punches')}</p>
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
        {checks.map((one) => (
          <li key={one.due_at} className="px-3 py-2.5 text-sm" data-presence-row={one.state}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="tabular-nums text-foreground">{at(one.due_at)}</span>
              {one.state === 'made' && (
                <span className="text-right font-medium text-emerald-700">
                  {t('Present at {time}', { time: at(one.at ?? one.due_at) })}
                  {one.uncertain && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">{t('Time not certain')}</span>}
                  {/* missed at the gate, and an admin said they were present all the same (To fix) */}
                  {one.by_hand && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600" data-by-hand>{t('By hand')}</span>}
                </span>
              )}
              {one.state === 'missed' && <span className="text-right font-medium text-red-600">{t('Not present')}</span>}
              {one.state === 'open' && (
                <span className="text-right font-medium text-amber-800">
                  {minutes && minutes > 0 ? t('Punch due until {time}', { time: at(presenceCloses(one, minutes)) }) : t('Punch due')}
                </span>
              )}
            </div>
            {(one.penalty_min ?? 0) > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2">
                <PenaltyMark minutes={one.penalty_min} running={one.running} />
                {onPresent && (
                  <Button type="button" variant="ghost" size="sm" className="h-8 border" onClick={() => onPresent(one)} data-was-present={one.due_at}>{t('Was present')}</Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {costly
          ? t('A penalty runs from when the punch was due until the worker touches the terminal again. It is only shown: the hours do not change.')
          : t('Shown only: a presence punch that was missed does not change the hours.')}
      </p>
    </div>
  );
}

/**
 * In a worker's sheet, for the factory's admins and its operator: how often the worker is asked. Every whole hour
 * their shift allows, then half their shift, which is what everybody starts on. A pick is saved at once.
 */
export function PunchAlertField({ worker }: { worker: TeamWorker }) {
  const { factoryId } = useTeam();
  const { t, tn } = useT();
  const queryClient = useQueryClient();
  const [value, setValue] = useState(() => checkEveryValue(worker));
  const save = useMutation({
    mutationFn: (picked: string) => api.attendanceSetCheckEvery(factoryId, worker.worker_id, checkEveryPicked(picked)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attendanceKeys.workers(factoryId) }),
    // what was not saved is not shown as chosen
    onError: () => setValue(checkEveryValue(worker)),
  });
  const every = (hours: number) => tn(hours, 'Every {count} hour', 'Every {count} hours');
  // a shift under six hours: half of it is under three hours, so none is asked there (the owner: "punch will be minimum 3 hour")
  if (worker.check_choices?.asked === false) {
    return (
      <div data-punch-alert="none">
        <p className="mb-2 text-sm font-semibold text-foreground">{t('Punch alert')}</p>
        <p className="text-sm text-muted">{t('None on a shift under 6 hours: punch alerts are at least 3 hours apart.')}</p>
      </div>
    );
  }
  const half = worker.check_choices?.half_minutes ?? null;
  const halfWords = half === null
    ? t('Every half shift')
    : t('{every} (half the shift)', { every: half % 60 === 0 ? every(half / 60) : t('Every {time}', { time: humanMinutes(half, t) }) });
  return (
    <div data-punch-alert>
      <p className="mb-2 text-sm font-semibold text-foreground">{t('Punch alert')}</p>
      <Select
        aria-label={t('Punch alert')}
        className="h-11"
        value={value}
        disabled={save.isPending}
        onChange={(e) => {
          setValue(e.target.value);
          save.mutate(e.target.value);
        }}
      >
        {checkEveryHours(worker.check_choices).map((hours) => <option key={hours} value={String(hours)}>{every(hours)}</option>)}
        <option value={HALF_SHIFT}>{halfWords}</option>
      </Select>
      <p className="mt-2 text-xs text-muted">
        {t('While they are in, the worker is asked this often to touch the terminal, to show they are present. One they miss or make late has a penalty, shown beside their hours; the hours do not change.')}
      </p>
      {save.isSuccess && !save.isPending && <p className="mt-1 text-xs font-medium text-emerald-700" role="status" data-punch-alert-saved>{t('Saved')}</p>}
      {save.isError && <p className="mt-1 text-sm text-red-600" role="alert">{failureWords(save.error, t('Could not save it. Try again.'))}</p>}
    </div>
  );
}
