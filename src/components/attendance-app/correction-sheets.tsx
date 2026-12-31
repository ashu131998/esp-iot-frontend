'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import {
  ONE_MORE, REASON_MAX, attendanceKeys, boxDate, dayAndClock, dayKeyAt, entryBox, entryChanged, eventKey, eventRef, factoryMoment, isActive, monthsToAsk,
  movesIt, onAnotherDay, retryAttendance, staysOn, type CheckMissed, type CorrectionBody, type EntryBox, type PunchEvent, type Stay, type StayRef,
} from '@/lib/attendance';
import { dayKeyToDate, formatDateTime, formatDayMonth, formatTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { humanMinutes } from '@/lib/plain-words';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { cn } from '@/lib/utils';

/**
 * Corrections by hand (the Team app): an entry or exit added, or its time changed, a punch counted as the other
 * direction, a punch or a hand entry cancelled, a punch from a finger nobody owned given to a worker. Always in a
 * sheet, always with a reason, and recorded with who made it. A terminal's punch is never changed or deleted: a
 * correction is a record of its own that points at it, and every figure is worked out from the punches plus the
 * corrections.
 */

/** Sends a correction; when it is in, every attendance figure of the factory is read again, also when somebody else was first. */
function useCorrection(onDone: () => void) {
  const { factoryId } = useTeam();
  const queryClient = useQueryClient();
  const readAgain = () => { void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) }); };
  return useMutation({
    mutationFn: (body: CorrectionBody) => api.attendanceCorrect(factoryId, body),
    onSuccess: () => { readAgain(); onDone(); },
    onError: (error) => { if (entryChanged(error)) readAgain(); },
  });
}

/** Why: asked for every correction, kept with it. */
export function ReasonField({ value, onChange, autoFocus = false }: { value: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  const { t } = useT();
  return (
    <Field label={t('Reason')}>
      <Input
        value={value}
        maxLength={REASON_MAX}
        autoFocus={autoFocus}
        placeholder={t('e.g. forgot to punch out')}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

function SheetActions({ pending, ready, label, onSubmit, onClose, error, danger = false }: {
  pending: boolean;
  ready: boolean;
  label: string;
  onSubmit: () => void;
  onClose: () => void;
  error: unknown;
  danger?: boolean;
}) {
  const { t } = useT();
  return (
    <>
      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {entryChanged(error) ? t('Somebody has changed it since. Check the time and save again.') : failureWords(error, t('Could not save it. Try again.'))}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="button" variant={danger ? 'danger' : 'primary'} className="h-12 flex-1 text-base" disabled={!ready || pending} onClick={onSubmit}>
          {pending ? t('Saving…') : label}
        </Button>
        <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </>
  );
}

/** Entry | Exit, as two big choices. */
function DirectionChoice({ value, onChange }: { value: 'in' | 'out'; onChange: (dir: 'in' | 'out') => void }) {
  const { t } = useT();
  const option = (dir: 'in' | 'out', label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === dir}
      onClick={() => onChange(dir)}
      className={cn(
        'h-12 flex-1 rounded-lg border text-base font-medium transition-colors',
        value === dir ? 'border-primary bg-primary/5 text-foreground ring-1 ring-primary' : 'bg-card text-muted hover:bg-slate-50',
      )}
    >
      {label}
    </button>
  );
  return (
    <div role="radiogroup" aria-label={t('Entry or exit')} className="flex gap-2">
      {option('in', t('Entry'))}
      {option('out', t('Exit'))}
    </div>
  );
}

/** The day and the time of day of an entry or exit, by the factory's clock. */
function MomentFields({ date, clock, onDate, onClock }: { date: string; clock: string; onDate: (date: string) => void; onClock: (clock: string) => void }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label={t('Day')}>
        <Input type="date" value={date} max={dayKeyAt(new Date())} onChange={(e) => onDate(e.target.value)} />
      </Field>
      <Field label={t('Time')}>
        <Input type="time" value={clock} onChange={(e) => onClock(e.target.value)} />
      </Field>
    </div>
  );
}

/** What the worker has on record on the day in the box, stay by stay (the owner, 2026-12-31: "in add box i should see current entry time"). */
function OnRecord({ stays, day }: { stays: readonly Stay[]; day: string }) {
  const { t, locale } = useT();
  const at = (iso: string) => (onAnotherDay(iso, day) ? formatDateTime(iso, locale) : formatTime(iso, locale));
  if (stays.length === 0) return <p className="text-sm text-muted">{t('No entry or exit on this day yet.')}</p>;
  return stays.map((s) => (
    <p key={eventKey((s.in ?? s.out) as PunchEvent)} className="text-sm font-medium tabular-nums text-foreground" data-on-record={s.state}>
      {s.in && s.out
        ? t('{from} to {to}', { from: at(s.in.at), to: at(s.out.at) })
        : s.in
          ? (s.state === 'open' ? t('In since {time}', { time: at(s.in.at) }) : t('In at {time}, no exit', { time: at(s.in.at) }))
          : t('Out at {time}, no entry', { time: at((s.out as PunchEvent).at) })}
    </p>
  ));
}

/**
 * An entry or an exit by hand: the worker (named already, or picked), which of the two, the day and the time in the
 * factory's clock, and why. It always shows marked "By hand".
 *
 * Where the day has one already, the box says so and its time, and saving changes that one; one more is added only
 * when that is picked (the owner, 2026-12-31: "two entry are created for the same day, no, the previous one should be
 * edited"). What it starts with and what it sends: lib/attendance entryBox.
 */
export function AddEntrySheet({ worker = null, day, dir: firstDir = 'in', stay = null, onClose }: {
  /** The worker it is for; none: picked from the factory's workers. */
  worker?: { worker_id: string; name: string } | null;
  /** The day first offered, "YYYY-MM-DD" in factory time. */
  day: string;
  dir?: 'in' | 'out';
  /** The stay it was opened for: what it has can be changed, what it has not is added. */
  stay?: StayRef | null;
  onClose: () => void;
}) {
  const { factoryId } = useTeam();
  const { t, locale } = useT();
  const [workerId, setWorkerId] = useState(worker?.worker_id ?? '');
  const [box, setBox] = useState<EntryBox>({ dir: firstDir, date: null, clock: null, picked: null, reason: '' });
  const set = (next: Partial<EntryBox>) => setBox((was) => ({ ...was, ...next }));
  const { dir } = box;
  const workers = useQuery({
    queryKey: attendanceKeys.workers(factoryId),
    queryFn: ({ signal }) => api.attendanceWorkers(factoryId, { signal }),
    enabled: !worker,
    retry: retryAttendance,
  });
  const record = useQueries({
    queries: (workerId ? monthsToAsk(boxDate(box, day, stay), stay) : []).map((month) => ({
      queryKey: attendanceKeys.workerDays(factoryId, workerId, month),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.attendanceWorkerDays(factoryId, workerId, month, { signal }),
      staleTime: JUST_FETCHED_MS,
      retry: retryAttendance,
    })),
  });
  const known = record.length > 0 && record.every((q) => q.data);
  const failed = !known && record.some((q) => q.isError);
  const days = known ? record.flatMap((q) => q.data?.days ?? []) : null;
  const { date, clock, events, changes, unmoved, body } = entryBox({ workerId, day, stay, days, box });
  const save = useCorrection(onClose);
  const timeOf = (e: PunchEvent) => (onAnotherDay(e.at, date) ? formatDateTime(e.at, locale) : formatTime(e.at, locale));
  return (
    <Sheet title={worker ? t('Add an entry or exit: {name}', { name: worker.name }) : t('Add an entry or exit')} onClose={onClose}>
      <div className="space-y-4">
        {!worker && (
          <Field label={t('Worker')}>
            <Select value={workerId} onChange={(e) => { setWorkerId(e.target.value); set({ picked: null }); }}>
              <option value="">{t('Choose…')}</option>
              {(workers.data?.workers ?? []).filter(isActive).map((w) => <option key={w.worker_id} value={w.worker_id}>{w.name}</option>)}
            </Select>
          </Field>
        )}
        <DirectionChoice value={dir} onChange={(next) => set({ dir: next, picked: null })} />
        <MomentFields date={date} clock={clock} onDate={(next) => set({ date: next })} onClock={(next) => set({ clock: next })} />
        {record.length > 0 && (
          <div className="space-y-3 rounded-xl border bg-slate-50 px-3 py-3" data-record={known ? 'known' : failed ? 'failed' : 'loading'}>
            <div className="space-y-1">
              <p className="text-xs text-muted">{t('On record, {date}', { date: formatDayMonth(dayKeyToDate(date), locale) })}</p>
              {days && <OnRecord stays={staysOn(days, date, stay)} day={date} />}
              {!known && !failed && <p className="text-sm text-muted">{t('Loading…')}</p>}
              {failed && (
                <p className="text-sm text-red-600" role="alert">
                  {t('Could not load this worker\'s attendance.')}{' '}
                  <button type="button" className="font-medium underline" onClick={() => record.forEach((q) => { if (!q.data) void q.refetch(); })}>{t('Try again')}</button>
                </p>
              )}
            </div>
            {events.length > 0 && (
              <Select
                aria-label={t('Change it, or add one more')}
                value={changes === undefined ? '' : changes === null ? ONE_MORE : eventKey(changes)}
                onChange={(e) => set({ picked: e.target.value })}
                data-changes={changes === undefined ? '' : changes === null ? ONE_MORE : 'one'}
              >
                {changes === undefined && <option value="">{t('Choose…')}</option>}
                {events.map((e) => (
                  <option key={eventKey(e)} value={eventKey(e)}>
                    {dir === 'in' ? t('Change the entry at {time}', { time: timeOf(e) }) : t('Change the exit at {time}', { time: timeOf(e) })}
                  </option>
                ))}
                <option value={ONE_MORE}>{dir === 'in' ? t('Add one more entry') : t('Add one more exit')}</option>
              </Select>
            )}
          </div>
        )}
        <ReasonField value={box.reason} onChange={(reason) => set({ reason })} />
        <HandNote unmoved={unmoved} />
        <SheetActions
          pending={save.isPending}
          ready={body !== null}
          label={changes ? (dir === 'in' ? t('Change entry') : t('Change exit')) : (dir === 'in' ? t('Add entry') : t('Add exit'))}
          onSubmit={() => { if (body) save.mutate(body); }}
          onClose={onClose}
          error={save.error}
        />
      </div>
    </Sheet>
  );
}

/** What a hand entry shows as; before that, while the time is still the one it has, what is left to do. */
function HandNote({ unmoved }: { unmoved: boolean }) {
  const { t } = useT();
  return (
    <p className="text-xs text-muted" data-unmoved={unmoved || undefined}>
      {unmoved ? t('Set the new time to save.') : t('It shows marked "By hand", with your name and this reason.')}
    </p>
  );
}

/** One entry or exit of a worker's day, moved to its right time (from the day's own list). A terminal's punch is kept as it was recorded. */
export function ChangeTimeSheet({ worker, event, onClose }: { worker: { worker_id: string; name: string }; event: PunchEvent; onClose: () => void }) {
  const { t, locale } = useT();
  const now = dayAndClock(event.at);
  const [date, setDate] = useState(now.day);
  const [clock, setClock] = useState(now.clock);
  const [reason, setReason] = useState('');
  const save = useCorrection(onClose);
  const at = factoryMoment(date, clock);
  const time = formatDateTime(event.at, locale);
  return (
    <Sheet title={t('Change the time: {name}', { name: worker.name })} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm font-medium text-foreground">{event.dir === 'in' ? t('Entry now: {time}', { time }) : t('Exit now: {time}', { time })}</p>
        <MomentFields date={date} clock={clock} onDate={setDate} onClock={setClock} />
        <ReasonField value={reason} onChange={setReason} />
        <HandNote unmoved={at !== null && !movesIt(event, at)} />
        <SheetActions
          pending={save.isPending}
          ready={movesIt(event, at) && Boolean(reason.trim())}
          label={event.dir === 'in' ? t('Change entry') : t('Change exit')}
          onSubmit={() => { if (at) save.mutate({ kind: 'add', worker_id: worker.worker_id, dir: event.dir, at, reason: reason.trim(), ...eventRef(event) }); }}
          onClose={onClose}
          error={save.error}
        />
      </div>
    </Sheet>
  );
}

/**
 * A correction that needs only its reason: a punch counted as the other direction, a punch or a hand entry that
 * no longer counts. `what` says in words what will happen; `body` builds what is sent from the reason.
 */
export function ReasonSheet({ title, what, label, danger = false, body, onClose }: {
  title: string;
  what: string;
  label: string;
  danger?: boolean;
  body: (reason: string) => CorrectionBody;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const save = useCorrection(onClose);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{what}</p>
        <ReasonField value={reason} onChange={setReason} autoFocus />
        <SheetActions
          pending={save.isPending}
          ready={Boolean(reason.trim())}
          label={label}
          danger={danger}
          onSubmit={() => save.mutate(body(reason.trim()))}
          onClose={onClose}
          error={save.error}
        />
      </div>
    </Sheet>
  );
}

/**
 * An admin's word on a presence punch the terminal recorded as missed (To fix; the owner, 2026-12-25: "in this
 * include presence-punch also"): present all the same (it shows as made, by hand, and its penalty is gone), or not
 * (it stays missed, with its penalty). Either way it leaves the list, and no hours change: a presence punch is shown,
 * never counted. A worker's day opens it too, for one made late as well as one missed; and there the word can be taken
 * back (`present` false): the penalty somebody took away counts again.
 */
export function CheckReviewSheet({ item, present, listed = true, onClose }: {
  /** `late`: made late. `penalty_min`: what it costs or, where that was taken away, had cost. */
  item: Pick<CheckMissed, 'worker_id' | 'name' | 'due_at' | 'penalty_min'> & { late?: boolean };
  present: boolean;
  /** Opened from To fix, whose list it then leaves; a worker's day opens it too. */
  listed?: boolean;
  onClose: () => void;
}) {
  const { factoryId } = useTeam();
  const { t, locale } = useT();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => api.attendanceReviewCheck(factoryId, { worker_id: item.worker_id, due_at: item.due_at, present }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
      onClose();
    },
  });
  const time = formatDateTime(item.due_at, locale);
  const back = !present && !listed;
  const label = present ? t('Was present') : back ? t('Put the penalty back') : t('Not present');
  return (
    <Sheet title={label} onClose={onClose}>
      <div className="space-y-4" data-check-review={present ? 'present' : back ? 'back' : 'absent'}>
        <div>
          <p className="font-medium text-foreground">{item.name}</p>
          <p className="text-sm text-muted">
            {/* one made late is made already: only its penalty goes */}
            {item.late
              ? t('The presence punch at {time} was made late.', { time })
              : present ? t('The presence punch at {time} will show as made, by hand.', { time })
                : back ? t('The presence punch at {time} will show as not present.', { time }) : t('The presence punch at {time} stays missed.', { time })}
            {(item.penalty_min ?? 0) > 0 && (
              <>{' '}{present ? t('Its penalty is removed.') : back ? t('Its penalty of {time} counts again.', { time: humanMinutes(item.penalty_min ?? 0, t) }) : t('Its penalty stays.')}</>
            )}
            {' '}{listed ? t('It leaves this list. Hours do not change.') : t('Hours do not change.')}
          </p>
        </div>
        <SheetActions pending={save.isPending} ready label={label} onSubmit={() => save.mutate()} onClose={onClose} error={save.error} />
      </div>
    </Sheet>
  );
}

/** A punch from a finger nobody owned then: which worker it belongs to, and why. */
export function AssignPunchSheet({ punchId, when, onClose }: { punchId: number; when: string; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const [workerId, setWorkerId] = useState('');
  const [reason, setReason] = useState('');
  const workers = useQuery({
    queryKey: attendanceKeys.workers(factoryId),
    queryFn: ({ signal }) => api.attendanceWorkers(factoryId, { signal }),
    retry: retryAttendance,
  });
  const save = useCorrection(onClose);
  return (
    <Sheet title={t('Whose punch is this?')} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{when}</p>
        <Field label={t('Worker')}>
          <Select value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
            <option value="">{t('Choose…')}</option>
            {(workers.data?.workers ?? []).map((w) => <option key={w.worker_id} value={w.worker_id}>{w.name}</option>)}
          </Select>
        </Field>
        <ReasonField value={reason} onChange={setReason} />
        <SheetActions
          pending={save.isPending}
          ready={Boolean(workerId && reason.trim())}
          label={t('Assign')}
          onSubmit={() => save.mutate({ kind: 'assign', punch_id: punchId, worker_id: workerId, reason: reason.trim() })}
          onClose={onClose}
          error={save.error}
        />
      </div>
    </Sheet>
  );
}
