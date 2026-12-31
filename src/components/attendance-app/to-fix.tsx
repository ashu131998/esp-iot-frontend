'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { AddEntrySheet, AssignPunchSheet, CheckReviewSheet, ReasonSheet } from '@/components/attendance-app/correction-sheets';
import { LoadProblem } from '@/components/attendance-app/parts';
import { PenaltyMark } from '@/components/attendance-app/presence';
import { RegisterFingerSheet, type RegisterFor } from '@/components/attendance-app/register-finger';
import { ListSkeleton } from '@/components/attendance-app/skeletons';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { ListGroup, SummaryCard } from '@/components/ui/simple';
import { api } from '@/lib/api';
import {
  TO_FIX_REFRESH_MS, attendanceKeys, fingerNumber, retryAttendance, type CheckMissed, type EntryMissing, type ExitMissing, type LostFinger,
  type StayRef, type ToFix, type UnknownPunch,
} from '@/lib/attendance';
import { useAuth } from '@/lib/auth-context';
import { dayKeyToDate, formatDateTime, formatFullDate, formatWeekdayDayMonth } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { cn } from '@/lib/utils';

type Open =
  | { kind: 'add'; worker: { worker_id: string; name: string }; stay: StayRef; dir: 'in' | 'out' }
  | { kind: 'assign'; punch: UnknownPunch }
  | { kind: 'drop'; punch: UnknownPunch }
  | { kind: 'register'; worker: RegisterFor }
  | { kind: 'check'; item: CheckMissed; present: boolean }
  | null;

/**
 * What an admin has to put right (the Team app's third tab), since the first of last month:
 *   entries with no exit, and exits with no entry   Complete: add what is missing (or change what is there), with a reason
 *   punches from fingers nobody owned               Assign to a worker, or say it does not count
 *   fingers the terminal no longer holds            Register again
 *   presence punches the terminal recorded missed   Was present (made, by hand), or Not present (stays missed)
 *     (the owner, 2026-12-25: "in this include presence-punch also"; they never change the hours)
 * Each is done in a sheet. Nothing here is ever hidden by time: a forgotten exit stays until someone completes it.
 * Everyone else of the factory reads the same lists without the buttons.
 *
 * On a computer (the owner, 2026-12-24: "make better ui similar to dashboard") the lists stand side by side, each
 * line's button at its right.
 */
export function TeamToFix() {
  const { factoryId } = useTeam();
  const { t, locale } = useT();
  const { canWriteFactory } = useAuth();
  const [open, setOpen] = useState<Open>(null);
  const query = useQuery({
    queryKey: attendanceKeys.toFix(factoryId),
    queryFn: ({ signal }) => api.attendanceToFix(factoryId, { signal }),
    staleTime: JUST_FETCHED_MS,
    refetchInterval: TO_FIX_REFRESH_MS,
    refetchOnWindowFocus: true,
    retry: retryAttendance,
  });
  // who has given their consent already: a finger registered again asks for none
  const workers = useQuery({
    queryKey: attendanceKeys.workers(factoryId),
    queryFn: ({ signal }) => api.attendanceWorkers(factoryId, { signal }),
    enabled: canWriteFactory && (query.data?.fingers_lost.length ?? 0) > 0,
    staleTime: JUST_FETCHED_MS,
    retry: retryAttendance,
  });
  const data = query.data;
  if (!data) {
    return query.isError
      ? <LoadProblem error={query.error} words={t('Could not load what is to fix.')} onRetry={() => query.refetch()} />
      : <ListSkeleton />;
  }
  if (data.total === 0) {
    return <SummaryCard tone="good" title={t('Nothing to fix')} subtitle={t('Every entry has its exit, and every punch its worker.')} />;
  }
  const registerAgain = (f: LostFinger) => {
    const known = workers.data?.workers.find((w) => w.worker_id === f.worker_id);
    // they registered before, so their consent is on record: nothing to ask again
    setOpen({ kind: 'register', worker: known ?? { worker_id: f.worker_id, name: f.name, consent: { at: f.lost_at ?? '', by: null } } });
  };
  const checks = data.checks_missed ?? [];
  const lists = [data.exits_missing.length + data.entries_missing.length, checks.length, data.unknown_punches.length, data.fingers_lost.length].filter((n) => n > 0).length;
  return (
    <div className="space-y-5">
      <Headline fix={data} />

      <div className={cn('space-y-5', lists > 1 && 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0')} data-fix-lists={lists}>
        {data.exits_missing.length + data.entries_missing.length > 0 && (
          <ListGroup title={t('Missing exits and entries')} count={data.exits_missing.length + data.entries_missing.length}>
            {data.exits_missing.map((x) => (
              <Missing key={`out-${x.worker_id}-${x.in.at}`} item={x} canWrite={canWriteFactory} onComplete={() => setOpen({ kind: 'add', worker: x, stay: { day: x.day, in: x.in, out: null }, dir: 'out' })} />
            ))}
            {data.entries_missing.map((x) => (
              <Missing key={`in-${x.worker_id}-${x.out.at}`} item={x} canWrite={canWriteFactory} onComplete={() => setOpen({ kind: 'add', worker: x, stay: { day: x.day, in: null, out: x.out }, dir: 'in' })} />
            ))}
          </ListGroup>
        )}

        {checks.length > 0 && (
          <ListGroup title={t('Presence punches missed')} count={checks.length}>
            {checks.map((c) => (
              <div key={`${c.worker_id}-${c.due_at}`} className={LINE} data-check-missed={c.due_at}>
                <div className="min-w-0 lg:flex-1">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-medium text-foreground">{c.name}</span>
                    <span className="shrink-0 text-sm text-muted">{formatWeekdayDayMonth(dayKeyToDate(c.day), locale)}</span>
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-red-600">
                    {t('Not present at {time}', { time: formatDateTime(c.due_at, locale) })}
                    <PenaltyMark minutes={c.penalty_min} running={c.running} />
                  </p>
                </div>
                {canWriteFactory && (
                  <div className="mt-2 flex flex-wrap gap-2 lg:mt-0 lg:shrink-0">
                    <Button type="button" size="sm" className="h-9" onClick={() => setOpen({ kind: 'check', item: c, present: true })}>{t('Was present')}</Button>
                    <Button type="button" variant="ghost" size="sm" className="h-9 border" onClick={() => setOpen({ kind: 'check', item: c, present: false })}>{t('Not present')}</Button>
                  </div>
                )}
              </div>
            ))}
          </ListGroup>
        )}

        {data.unknown_punches.length > 0 && (
          <ListGroup title={t('Punches from unknown fingers')} count={data.unknown_punches.length}>
            {data.unknown_punches.map((p) => (
              <div key={p.punch_id} className={LINE} data-punch={p.punch_id}>
                <div className="min-w-0 lg:flex-1">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="font-medium text-foreground">{formatDateTime(p.at, locale)}</span>
                    <span className="shrink-0 text-sm text-muted">{p.dir === 'in' ? t('Entry') : t('Exit')}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {t('A finger no worker owned then (place {place} on the terminal).', { place: Math.floor(p.finger / 2) + 1 })}
                    {p.uncertain && <span className="ml-1 text-amber-700">{t('Time not certain')}</span>}
                  </p>
                </div>
                {canWriteFactory && (
                  <div className="mt-2 flex flex-wrap gap-2 lg:mt-0 lg:shrink-0">
                    <Button type="button" size="sm" className="h-9" onClick={() => setOpen({ kind: 'assign', punch: p })}>{t('Assign to a worker')}</Button>
                    <Button type="button" variant="ghost" size="sm" className="h-9 border text-red-600" onClick={() => setOpen({ kind: 'drop', punch: p })}>{t('Do not count')}</Button>
                  </div>
                )}
              </div>
            ))}
          </ListGroup>
        )}

        {data.fingers_lost.length > 0 && (
          <ListGroup title={t('Fingers to register again')} count={data.fingers_lost.length}>
            {data.fingers_lost.map((f) => (
              <div key={`${f.worker_id}-${f.finger}`} className={LINE} data-lost={f.finger}>
                <div className="min-w-0 lg:flex-1">
                  <p className="font-medium text-foreground">{f.name}</p>
                  <p className="text-sm text-muted">
                    {f.lost_at
                      ? t('Finger {n} is no longer on the terminal (since {date}).', { n: fingerNumber(f.finger), date: formatFullDate(f.lost_at, locale) })
                      : t('Finger {n} is no longer on the terminal.', { n: fingerNumber(f.finger) })}
                  </p>
                </div>
                {canWriteFactory && (
                  <Button type="button" size="sm" className="mt-2 h-9 lg:mt-0 lg:shrink-0" onClick={() => registerAgain(f)}>{t('Register again')}</Button>
                )}
              </div>
            ))}
          </ListGroup>
        )}
      </div>

      {open?.kind === 'add' && <AddEntrySheet worker={open.worker} day={open.stay.day} dir={open.dir} stay={open.stay} onClose={() => setOpen(null)} />}
      {open?.kind === 'assign' && (
        <AssignPunchSheet
          punchId={open.punch.punch_id}
          when={open.punch.dir === 'in'
            ? t('An entry at {time}.', { time: formatDateTime(open.punch.at, locale) })
            : t('An exit at {time}.', { time: formatDateTime(open.punch.at, locale) })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'drop' && (
        <ReasonSheet
          title={t('Do not count')}
          what={t('The punch at {time} will no longer count. It is kept as the terminal recorded it.', { time: formatDateTime(open.punch.at, locale) })}
          label={t('Do not count')}
          danger
          body={(reason) => ({ kind: 'cancel', punch_id: open.punch.punch_id, reason })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'register' && <RegisterFingerSheet worker={open.worker} onClose={() => setOpen(null)} />}
      {open?.kind === 'check' && <CheckReviewSheet item={open.item} present={open.present} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** A line of a list: its words, and under them its button; on a computer the button at the right. */
const LINE = 'px-4 py-3.5 lg:flex lg:items-center lg:gap-4';

/** How much there is to put right, in one sentence. */
function Headline({ fix }: { fix: ToFix }) {
  const { t, tn, locale } = useT();
  return (
    <SummaryCard
      tone="warn"
      badge={fix.total}
      title={tn(fix.total, '{count} thing to fix', '{count} things to fix')}
      subtitle={t('Since {date}. Wages are worked out from these days: complete each one.', { date: formatFullDate(dayKeyToDate(fix.from_day), locale) })}
    />
  );
}

/** An entry with no exit, or an exit with no entry: whose, which day, what is there; "Complete" adds what is missing. */
function Missing({ item, canWrite, onComplete }: { item: ExitMissing | EntryMissing; canWrite: boolean; onComplete: () => void }) {
  const { t, locale } = useT();
  const exitMissing = 'in' in item;
  const there = exitMissing ? item.in : item.out;
  return (
    <div className={LINE} data-missing={exitMissing ? 'exit' : 'entry'}>
      <div className="min-w-0 lg:flex-1">
        <p className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-medium text-foreground">{item.name}</span>
          <span className="shrink-0 text-sm text-muted">{formatWeekdayDayMonth(dayKeyToDate(item.day), locale)}</span>
        </p>
        <p className="text-sm text-red-600">
          {exitMissing
            ? t('In at {time}, no exit', { time: formatDateTime(there.at, locale) })
            : t('Out at {time}, no entry', { time: formatDateTime(there.at, locale) })}
        </p>
      </div>
      {canWrite && (
        <Button type="button" size="sm" className="mt-2 h-9 lg:mt-0 lg:shrink-0" onClick={onComplete}>{exitMissing ? t('Add the exit') : t('Add the entry')}</Button>
      )}
    </div>
  );
}
