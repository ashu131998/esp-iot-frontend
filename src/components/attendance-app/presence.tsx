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
  attendanceKeys, checkTimesValue, clockList, madeLateBy, onAnotherDay, presenceCloses, presenceSummary, timesWord, type PresencePunch, type TeamWorker,
} from '@/lib/attendance';
import { formatDateTime, formatInt, formatTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { humanMinutes } from '@/lib/plain-words';
import { cn } from '@/lib/utils';
import { whoDid } from '@/lib/who';

/**
 * Presence punches in the Team app (the owner, 2026-12-24: "owner wants multiple punces within shifts to determine
 * if employees are present"). A worker who is in is asked a few times in their shift to touch the terminal, and stays
 * in. Here: what a list shows of them (made, missed, due now), and the one thing a factory sets, per worker: how many
 * in a shift (the owner, 2026-12-29: "once", "twice", "thrice", etc "till 8").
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

/** What a day, or one presence punch, costs: "2 h 50 m penalty". Nothing when there is none. */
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
 * (their count when there are many), "Punch due" while one is open, and what the day costs in all, coming late too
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
  if (!summary && !penalty) return null;
  const { made, missed, open } = summary ?? { made: 0, missed: [], open: null };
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
 * missed, its penalty; or that it was taken away, and by whom. `minutes`: how long one stays open (for "until"), where
 * the factory still has them. `onDecide`: for those who can say that the worker was present all the same, which takes the
 * penalty away (true), or put it back (false).
 */
export function PresenceList({ checks, day, minutes, onDecide }: {
  checks: readonly PresencePunch[] | undefined;
  day: string;
  minutes?: number;
  onDecide?: (check: PresencePunch, present: boolean) => void;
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
                {onDecide && (
                  <Button type="button" variant="ghost" size="sm" className="h-8 border" onClick={() => onDecide(one, true)} data-was-present={one.due_at}>{t('Was present')}</Button>
                )}
              </div>
            )}
            {one.removed && one.removed.minutes > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2" data-removed={one.removed.minutes}>
                <span className="text-xs text-muted"><Removed one={one} /></span>
                {onDecide && (
                  <Button type="button" variant="ghost" size="sm" className="h-8 border" onClick={() => onDecide(one, false)} data-put-back={one.due_at}>{t('Put the penalty back')}</Button>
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

/** "43 m late, penalty removed by Admin"; of one missed at the gate, "3 h penalty removed by Admin". */
function Removed({ one }: { one: PresencePunch }) {
  const { t } = useT();
  const name = whoDid(one.removed?.by, t) ?? t('Admin');
  const late = madeLateBy(one);
  return late === null
    ? t('{time} penalty removed by {name}', { time: humanMinutes(one.removed?.minutes ?? 0, t), name })
    : t('{time} late, penalty removed by {name}', { time: humanMinutes(late, t), name });
}

/**
 * On a worker's Manage tab, for the factory's admins and its operator: how many presence punches a shift the worker is
 * asked for, once to eight times, and when that is (the owner, 2026-12-29: "time of it should be calculated by us, like
 * in 12 hour shift, if once is selected then after 6 hour, if twice is selected then every 4 hour"). The choice means
 * the same for everybody; the times follow from the length of the worker's own shift, or of their own working hours in
 * it. A pick is saved at once.
 */
export function PunchAlertField({ worker }: { worker: TeamWorker }) {
  const { factoryId } = useTeam();
  const { t, tn, locale } = useT();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<number | null>(null);   // until the list says it too
  const save = useMutation({
    mutationFn: (times: number) => api.attendanceSetCheckTimes(factoryId, worker.worker_id, times),
    // the list says it from then on, also when somebody else changes it later
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: attendanceKeys.workers(factoryId) });
      setPicked(null);
    },
    // what was not saved is not shown as chosen
    onError: () => setPicked(null),
  });
  const choices = worker.check_choices?.times;
  if (!choices) return null;   // a server from before the counts
  const title = <p className="mb-2 text-sm font-semibold text-foreground">{t('Presence punches in a shift')}</p>;
  const kept = checkTimesValue(worker);
  if (kept === null) {
    return (
      <div data-punch-alert="none">
        {title}
        <p className="text-sm text-muted">{t('This shift is too short for a presence punch.')}</p>
      </div>
    );
  }
  const value = picked ?? kept;
  const chosen = choices.find((c) => c.times === value) ?? choices[choices.length - 1];
  // what the terminals ask of them until they are updated: by the count that is saved, so not while another is on its way
  const now = value === kept ? worker.check_choices?.now : undefined;
  return (
    <div data-punch-alert={value}>
      {title}
      <Select
        aria-label={t('Presence punches in a shift')}
        className="h-11"
        value={String(value)}
        disabled={save.isPending}
        onChange={(e) => {
          const times = Number(e.target.value);
          setPicked(times);
          save.mutate(times);
        }}
      >
        {choices.map((c) => <option key={c.times} value={String(c.times)}>{timesWord(c.times, t, tn)}</option>)}
      </Select>
      <p className="mt-2 text-sm font-medium text-foreground" data-punch-times>
        {chosen.at.length > 0 ? t('At {times}', { times: clockList(chosen.at, locale) }) : t('The times follow the shift they come in on.')}
      </p>
      {!chosen.ready && (
        <p className="mt-1 text-xs text-amber-800" data-punch-waiting>
          {t('This starts once the terminal is updated to 2.11.5.')}
          {now && ` ${now.times === 0
            ? t('Until then none is asked.')
            : now.at.length > 0
              ? t('Until then: {count}, at {times}.', { count: timesWord(now.times, t, tn), times: clockList(now.at, locale) })
              : t('Until then: {count}.', { count: timesWord(now.times, t, tn) })}`}
        </p>
      )}
      <p className="mt-2 text-xs text-muted">
        {t('While they are in, the worker is asked this many times a shift to touch the terminal, to show they are present. One they miss or make late has a penalty, shown beside their hours; the hours do not change.')}
      </p>
      {save.isSuccess && !save.isPending && <p className="mt-1 text-xs font-medium text-emerald-700" role="status" data-punch-alert-saved>{t('Saved')}</p>}
      {save.isError && <p className="mt-1 text-sm text-red-600" role="alert">{failureWords(save.error, t('Could not save it. Try again.'))}</p>}
    </div>
  );
}
