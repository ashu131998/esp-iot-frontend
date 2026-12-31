'use client';

import { CalendarDays, Clock } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import {
  choiceForMonth, monthKeyAt, monthName, shiftMonth, type DayMark, type MonthChoice,
} from '@/lib/attendance';
import { useT } from '@/lib/i18n/context';
import { humanMinutes } from '@/lib/plain-words';
import { cn } from '@/lib/utils';

/** The pieces the Team app's screens share: a day's marks, how late, the month filter, a page that could not load. */

/** How late they came for their shift, in whole minutes (a row of today, a worker's day); null: on time, early, not come, not known. */
export function lateOf(row: { late_min?: number | null }): number | null {
  return typeof row.late_min === 'number' && row.late_min >= 1 ? row.late_min : null;
}

/**
 * How late they came for their shift (the owner, 2026-12-25: "here in notes, tell how much time person was delayed
 * for their entry punch", then for a worker's days: "here also i want how much late i was"), amber beside the day's
 * other marks: "1 h 57 m late".
 */
export function LateMark({ minutes, className }: { minutes: number | null; className?: string }) {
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

const MARK_LOOK: Record<DayMark, string> = {
  in: 'bg-emerald-50 text-emerald-700',
  exit_missing: 'bg-red-50 text-red-700',
  entry_missing: 'bg-red-50 text-red-700',
  by_hand: 'bg-sky-50 text-sky-700',
  time_uncertain: 'bg-amber-50 text-amber-800',
};

/**
 * What a day (or a worker's row of today) is marked with, as small badges: still inside, an exit or an entry
 * missing, an entry or exit added or changed by hand, a punch stamped while the terminal's clock was not confirmed.
 */
export function MarkBadges({ marks, className }: { marks: readonly DayMark[]; className?: string }) {
  const { t } = useT();
  if (marks.length === 0) return null;
  const word = (mark: DayMark) => {
    switch (mark) {
      case 'in':
        return t('In now');
      case 'exit_missing':
        return t('Exit missing');
      case 'entry_missing':
        return t('Entry missing');
      case 'by_hand':
        return t('By hand');
      default:
        return t('Time not certain');
    }
  };
  return (
    <span className={cn('flex flex-wrap gap-1', className)}>
      {marks.map((mark) => (
        <span key={mark} data-mark={mark} className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium', MARK_LOOK[mark])}>{word(mark)}</span>
      ))}
    </span>
  );
}

/** How many months back the month list goes. */
const MONTHS_BACK = 24;

/**
 * This month | Last month | any month of the last two years: the one chosen is marked the moment it is tapped.
 * The third is the phone's own list (a select over the whole button), which every browser has.
 */
export function MonthFilter({ choice, month, onChoose, now = new Date() }: {
  choice: MonthChoice;
  month: string;
  onChoose: (choice: MonthChoice) => void;
  now?: Date;
}) {
  const { t, locale } = useT();
  const chip = (on: boolean) => cn(
    'flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium transition-colors',
    on ? 'bg-white text-foreground shadow-sm ring-1 ring-gray-200' : 'text-muted hover:text-foreground',
  );
  const picked = choice.kind === 'month';
  const current = monthKeyAt(now);
  const months = Array.from({ length: MONTHS_BACK }, (_, i) => shiftMonth(current, -i));
  if (!months.includes(month)) months.push(month);
  return (
    <div role="group" aria-label={t('Month')} className="flex w-full gap-1 rounded-xl bg-slate-100 p-1 lg:max-w-xl">
      <button type="button" aria-pressed={choice.kind === 'this'} className={chip(choice.kind === 'this')} onClick={() => onChoose({ kind: 'this' })}>
        {t('This month')}
      </button>
      <button type="button" aria-pressed={choice.kind === 'last'} className={chip(choice.kind === 'last')} onClick={() => onChoose({ kind: 'last' })}>
        {t('Last month')}
      </button>
      <label className={cn(chip(picked), 'relative flex-[1.35] cursor-pointer')} aria-current={picked ? 'date' : undefined}>
        <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{picked ? monthName(month, locale) : t('Pick a month')}</span>
        <select
          aria-label={t('Pick a month')}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          value={month}
          onChange={(e) => {
            const next = choiceForMonth(e.target.value, now);
            if (next) onChoose(next);
          }}
        >
          {months.map((m) => <option key={m} value={m}>{monthName(m, locale)}</option>)}
        </select>
      </label>
    </div>
  );
}

/**
 * A page that could not load: the server's own words when it refused (a subscription that ended), that the app is
 * not on for the factory when it is not, else `words`; with a way to try again.
 */
export function LoadProblem({ error, words, onRetry }: { error: unknown; words: string; onRetry: () => void }) {
  const { t } = useT();
  const refused = error instanceof ApiError ? error.status : null;
  return (
    <div className="rounded-2xl bg-white px-5 py-8 text-center shadow-sm ring-1 ring-gray-100" role="alert">
      <p className="font-medium text-foreground">
        {refused === 403 ? (error as ApiError).message : refused === 404 ? t('The Team app is not switched on for this factory.') : words}
      </p>
      {refused !== 404 && <Button variant="secondary" className="mt-4" onClick={onRetry}>{t('Try again')}</Button>}
    </div>
  );
}

/** What went wrong with something the person just did: the server's own words when it said any, else `words`. */
export function failureWords(error: unknown, words: string): string {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 && error.message ? error.message : words;
}
