'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import {
  REASON_MAX, attendanceKeys, dayKeyAt, factoryMoment, isActive, retryAttendance, type CheckMissed, type CorrectionBody,
} from '@/lib/attendance';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

/**
 * Corrections by hand (the Team app): an entry or exit added, a punch counted as the other direction, a punch or
 * a hand entry cancelled, a punch from a finger nobody owned given to a worker. Always in a sheet, always with a
 * reason, and recorded with who made it. A terminal's punch is never changed or deleted: a correction is a record
 * of its own that points at it, and every figure is worked out from the punches plus the corrections.
 */

/** Sends a correction; when it is in, every attendance figure of the factory is read again. */
function useCorrection(onDone: () => void) {
  const { factoryId } = useTeam();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CorrectionBody) => api.attendanceCorrect(factoryId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
      onDone();
    },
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
      {error ? <p className="text-sm text-red-600" role="alert">{failureWords(error, t('Could not save it. Try again.'))}</p> : null}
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

/**
 * Add an entry or an exit by hand: the worker (named already, or picked), which of the two, the day and the time
 * in the factory's clock, and why. It always shows marked "By hand".
 */
export function AddEntrySheet({ worker = null, day, dir: firstDir = 'in', onClose }: {
  /** The worker it is for; none: picked from the factory's workers. */
  worker?: { worker_id: string; name: string } | null;
  /** The day first offered, "YYYY-MM-DD" in factory time. */
  day: string;
  dir?: 'in' | 'out';
  onClose: () => void;
}) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const [workerId, setWorkerId] = useState(worker?.worker_id ?? '');
  const [dir, setDir] = useState<'in' | 'out'>(firstDir);
  const [date, setDate] = useState(day);
  const [clock, setClock] = useState('');
  const [reason, setReason] = useState('');
  const workers = useQuery({
    queryKey: attendanceKeys.workers(factoryId),
    queryFn: ({ signal }) => api.attendanceWorkers(factoryId, { signal }),
    enabled: !worker,
    retry: retryAttendance,
  });
  const save = useCorrection(onClose);
  const at = factoryMoment(date, clock);
  const ready = Boolean(workerId && at && reason.trim());
  return (
    <Sheet title={worker ? t('Add an entry or exit: {name}', { name: worker.name }) : t('Add an entry or exit')} onClose={onClose}>
      <div className="space-y-4">
        {!worker && (
          <Field label={t('Worker')}>
            <Select value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
              <option value="">{t('Choose…')}</option>
              {(workers.data?.workers ?? []).filter(isActive).map((w) => <option key={w.worker_id} value={w.worker_id}>{w.name}</option>)}
            </Select>
          </Field>
        )}
        <DirectionChoice value={dir} onChange={setDir} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Day')}>
            <Input type="date" value={date} max={dayKeyAt(new Date())} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={t('Time')}>
            <Input type="time" value={clock} onChange={(e) => setClock(e.target.value)} />
          </Field>
        </div>
        <ReasonField value={reason} onChange={setReason} />
        <p className="text-xs text-muted">{t('It shows marked "By hand", with your name and this reason.')}</p>
        <SheetActions
          pending={save.isPending}
          ready={ready}
          label={dir === 'in' ? t('Add entry') : t('Add exit')}
          onSubmit={() => { if (at) save.mutate({ kind: 'add', worker_id: workerId, dir, at, reason: reason.trim() }); }}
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
 * never counted. A worker's day opens it too, for one made late as well as one missed.
 */
export function CheckReviewSheet({ item, present, listed = true, onClose }: {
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
  const label = present ? t('Was present') : t('Not present');
  return (
    <Sheet title={label} onClose={onClose}>
      <div className="space-y-4" data-check-review={present ? 'present' : 'absent'}>
        <div>
          <p className="font-medium text-foreground">{item.name}</p>
          <p className="text-sm text-muted">
            {/* one made late is made already: only its penalty goes */}
            {item.late
              ? t('The presence punch at {time} was made late.', { time })
              : present ? t('The presence punch at {time} will show as made, by hand.', { time }) : t('The presence punch at {time} stays missed.', { time })}
            {(item.penalty_min ?? 0) > 0 && <>{' '}{present ? t('Its penalty is removed.') : t('Its penalty stays.')}</>}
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
