'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, UserPlus } from 'lucide-react';
import { useState } from 'react';

import { LoadProblem, failureWords } from '@/components/attendance-app/parts';
import { RegisterFingerSheet } from '@/components/attendance-app/register-finger';
import { ListSkeleton } from '@/components/attendance-app/skeletons';
import { useTeam } from '@/components/attendance-app/team-context';
import { AppLink } from '@/components/ui/app-link';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { ListEmpty, ListGroup, TONE_DOT } from '@/components/ui/simple';
import { api } from '@/lib/api';
import {
  attendanceKeys, canRegisterFinger, fingerCounts, fingerNumber, hasSimulatedTerminal, isActive, retryAttendance, type TeamWorker,
  type Terminal, type WorkerFinger,
} from '@/lib/attendance';
import { workerHref } from '@/lib/attendance-app';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime, formatFullDate, formatInt } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { cn } from '@/lib/utils';

/** The roles a new worker is given, the same ones the dashboard's Team page offers (worker-roster.tsx). */
const ROLE_OPTIONS = [
  'Machine Operator', 'Weaver', 'Maintenance Technician', 'Quality Inspector', 'Shift Supervisor', 'Material Handler', 'Electrician',
];

type Open =
  | { kind: 'add' }
  | { kind: 'manage'; workerId: string }
  | { kind: 'register'; workerId: string }
  | null;

/**
 * The factory's workers (the Team app's second tab): each with the fingers the terminal holds for them (none, one
 * or two; one being removed says so), those who left at the end. It is the same list of people the dashboard's
 * Team page has. The factory's admins add a worker, register and remove fingers and mark a worker as left here,
 * each in a sheet; everyone else reads. The terminal's own state is on a card at the top.
 */
export function TeamWorkers() {
  const { factoryId, base } = useTeam();
  const { t } = useT();
  const { canWriteFactory } = useAuth();
  const [open, setOpen] = useState<Open>(null);
  const query = useQuery({
    queryKey: attendanceKeys.workers(factoryId),
    queryFn: ({ signal }) => api.attendanceWorkers(factoryId, { signal }),
    staleTime: JUST_FETCHED_MS,
    refetchOnWindowFocus: true,
    retry: retryAttendance,
  });
  const data = query.data;
  if (!data) {
    return query.isError
      ? <LoadProblem error={query.error} words={t('Could not load the workers.')} onRetry={() => query.refetch()} />
      : <ListSkeleton />;
  }
  const active = data.workers.filter(isActive);
  const left = data.workers.filter((w) => !isActive(w));
  const simulated = hasSimulatedTerminal(data.terminals);
  const chosen = open && open.kind !== 'add' ? data.workers.find((w) => w.worker_id === open.workerId) ?? null : null;
  return (
    <div className="space-y-5">
      <TerminalCard terminals={data.terminals} />

      <ListGroup
        title={t('Workers')}
        count={active.length}
        action={canWriteFactory ? (
          <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-primary" onClick={() => setOpen({ kind: 'add' })}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {t('Add a worker')}
          </button>
        ) : undefined}
      >
        {active.length === 0
          ? <ListEmpty>{t('No workers yet.')}</ListEmpty>
          : active.map((w) => (
            <WorkerRow key={w.worker_id} worker={w} href={workerHref(base, w.worker_id)} onManage={canWriteFactory ? () => setOpen({ kind: 'manage', workerId: w.worker_id }) : null} />
          ))}
      </ListGroup>

      {left.length > 0 && (
        <ListGroup title={t('Left the factory')} count={left.length}>
          {left.map((w) => <WorkerRow key={w.worker_id} worker={w} href={workerHref(base, w.worker_id)} onManage={null} />)}
        </ListGroup>
      )}

      {open?.kind === 'add' && <AddWorkerSheet onClose={() => setOpen(null)} />}
      {open?.kind === 'manage' && chosen && (
        <ManageWorkerSheet
          worker={chosen}
          simulated={simulated}
          onRegister={() => setOpen({ kind: 'register', workerId: chosen.worker_id })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'register' && chosen && <RegisterFingerSheet worker={chosen} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** How many fingers the terminal holds for a worker, in words. */
function FingersLine({ worker }: { worker: TeamWorker }) {
  const { t, tn } = useT();
  const { registered, removing } = fingerCounts(worker);
  return (
    <>
      {registered === 0 ? t('No finger registered') : tn(registered, '{count} finger registered', '{count} fingers registered')}
      {removing > 0 && <span className="text-amber-700"> · {tn(removing, '{count} being removed', '{count} being removed')}</span>}
    </>
  );
}

/** A worker's row: their name and code, their fingers; tapping it opens their month. Admins get "Manage" beside it. */
function WorkerRow({ worker, href, onManage }: { worker: TeamWorker; href: string; onManage: (() => void) | null }) {
  const { t } = useT();
  const gone = !isActive(worker);
  const { registered } = fingerCounts(worker);
  return (
    <div className={cn('flex items-center gap-2 pr-3', gone && 'opacity-60')} data-worker={worker.worker_id}>
      <AppLink href={href} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 active:bg-gray-100">
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[gone ? 'idle' : registered > 0 ? 'good' : 'warn'])} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-foreground">
            {worker.name}
            {worker.employee_code && <span className="ml-2 text-sm font-normal text-muted">{worker.employee_code}</span>}
          </p>
          <p className="truncate text-sm text-muted">{gone ? t('Left the factory') : <FingersLine worker={worker} />}</p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
      </AppLink>
      {onManage && (
        <Button type="button" variant="secondary" size="sm" className="h-9 shrink-0" onClick={onManage}>{t('Manage')}</Button>
      )}
    </div>
  );
}

/**
 * The fingerprint terminal at the gate: on air or not, the last punch the server got, the fingers its sensor holds,
 * whether it still holds punches to send, and its clock. Nothing to do here: our staff set a terminal up.
 */
export function TerminalCard({ terminals }: { terminals: Terminal[] }) {
  const { t, locale } = useT();
  if (terminals.length === 0) {
    return (
      <ListGroup title={t('Terminal')}>
        <ListEmpty>{t('No terminal yet. FloorBeat sets the fingerprint terminal up at your gate.')}</ListEmpty>
      </ListGroup>
    );
  }
  const row = (label: string, value: React.ReactNode, tone: 'good' | 'warn' | 'bad' | null = null) => (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className={cn('min-w-0 truncate text-right font-medium', tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-700' : 'text-foreground')}>{value}</span>
    </div>
  );
  return (
    <>
      {terminals.map((terminal) => (
        <ListGroup
          key={terminal.board_id}
          title={t('Terminal')}
          hint={terminal.simulated ? t('Simulated terminal') : terminals.length > 1 ? terminal.board_id : undefined}
        >
          <div className="flex items-center gap-3 px-4 py-3.5" data-terminal={terminal.board_id}>
            <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[terminal.online ? 'good' : 'bad'])} aria-hidden="true" />
            <p className="min-w-0 flex-1 font-medium text-foreground">{terminal.online ? t('Online') : t('Offline')}</p>
            {!terminal.online && (
              <span className="shrink-0 text-sm text-muted">
                {terminal.last_seen_at ? t('Last seen {time}', { time: formatDateTime(terminal.last_seen_at, locale) }) : t('Never seen')}
              </span>
            )}
          </div>
          {!terminal.sensor_ok && row(t('Fingerprint sensor'), t('Not answering'), 'bad')}
          {row(t('Last punch received'), terminal.last_punch_at ? formatDateTime(terminal.last_punch_at, locale) : t('None yet'))}
          {row(
            t('Fingers stored'),
            terminal.fingers === null ? '—' : t('{count} of {total}', { count: formatInt(terminal.fingers, locale), total: formatInt(terminal.cap, locale) }),
          )}
          {row(
            t('Punches waiting on the terminal'),
            terminal.waiting_bytes === null ? '—' : terminal.waiting_bytes > 0 ? t('Yes') : t('No'),
            terminal.waiting_bytes !== null && terminal.waiting_bytes > 0 ? 'warn' : null,
          )}
          {row(
            t('Its clock'),
            terminal.clock === 'ok' ? t('OK') : terminal.clock === 'none' ? t('Never had the time') : t('Not confirmed'),
            terminal.clock === 'ok' ? null : terminal.clock === 'none' ? 'bad' : 'warn',
          )}
        </ListGroup>
      ))}
    </>
  );
}

/**
 * Add a worker: their name, and what the factory keeps of them. The same call the dashboard's Team page makes
 * (one list of people); a login for the alerts is given there, a worker needs none to punch.
 */
function AddWorkerSheet({ onClose }: { onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', employee_code: '', role: ROLE_OPTIONS[0], phone: '' });
  const add = useMutation({
    mutationFn: () => api.createWorker(factoryId, {
      name: form.name.trim(),
      ...(form.employee_code.trim() ? { employee_code: form.employee_code.trim() } : {}),
      role: form.role,
      ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
      onClose();
    },
  });
  return (
    <Sheet title={t('Add a worker')} onClose={onClose}>
      <div className="space-y-4">
        <Field label={t('Name')}>
          <Input autoFocus placeholder={t('Full name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Employee Code')}>
            <Input placeholder={t('e.g. EMP-1234')} value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} />
          </Field>
          <Field label={t('Phone')}>
            <Input placeholder={t('+91 …')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
        </div>
        <Field label={t('Role')}>
          <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLE_OPTIONS.map((role) => <option key={role} value={role}>{t(role)}</option>)}
          </Select>
        </Field>
        <p className="text-xs text-muted">{t('Next, register their finger: open the worker and tap "Register a finger".')}</p>
        {add.isError && <p className="text-sm text-red-600" role="alert">{failureWords(add.error, t('Could not add the worker. Try again.'))}</p>}
        <div className="flex gap-2">
          <Button type="button" className="h-12 flex-1 text-base" disabled={!form.name.trim() || add.isPending} onClick={() => add.mutate()}>
            {add.isPending ? t('Saving…') : t('Add a worker')}
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
        </div>
      </div>
    </Sheet>
  );
}

/**
 * One worker, for the factory's admins: their consent on record, each finger with its removal, registering another,
 * a touch on the simulated terminal (stage), and marking them as left. Removing and leaving each ask once more
 * before they are sent: a removed finger has to be registered again at the terminal.
 */
function ManageWorkerSheet({ worker, simulated, onRegister, onClose }: {
  worker: TeamWorker;
  simulated: boolean;
  onRegister: () => void;
  onClose: () => void;
}) {
  const { factoryId } = useTeam();
  const { t, locale } = useT();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<{ kind: 'remove'; finger: WorkerFinger } | { kind: 'left' } | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
  const remove = useMutation({
    mutationFn: (finger: number) => api.attendanceRemoveFinger(factoryId, worker.worker_id, finger),
    onSuccess: () => {
      void refresh();
      setAsking(null);
    },
  });
  const leave = useMutation({
    mutationFn: () => api.attendanceWorkerLeft(factoryId, worker.worker_id),
    onSuccess: () => {
      void refresh();
      onClose();
    },
  });
  const touch = useMutation({
    mutationFn: () => api.attendanceSimTouch(factoryId, { worker_id: worker.worker_id }),
    // the simulated terminal makes the punch within a second or two
    onSuccess: () => { setTimeout(() => void refresh(), 2500); },
  });
  const { registered } = fingerCounts(worker);

  if (asking?.kind === 'left') {
    return (
      <Sheet title={t('Mark {name} as left?', { name: worker.name })} onClose={onClose}>
        <div className="space-y-4">
          <p className="text-sm text-muted">{t('Their fingers are removed from the terminal and they are no longer counted. Their past attendance stays.')}</p>
          {leave.isError && <p className="text-sm text-red-600" role="alert">{failureWords(leave.error, t('Could not save it. Try again.'))}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="danger" className="h-12 flex-1 text-base" disabled={leave.isPending} onClick={() => leave.mutate()}>
              {leave.isPending ? t('Saving…') : t('Mark as left')}
            </Button>
            <Button type="button" variant="ghost" className="h-12" onClick={() => setAsking(null)}>{t('Cancel')}</Button>
          </div>
        </div>
      </Sheet>
    );
  }
  if (asking?.kind === 'remove') {
    return (
      <Sheet title={t('Remove finger {n} of {name}?', { n: fingerNumber(asking.finger.finger), name: worker.name })} onClose={onClose}>
        <div className="space-y-4">
          <p className="text-sm text-muted">{t('It is taken off the terminal. To use it again the worker registers it again at the terminal.')}</p>
          {remove.isError && <p className="text-sm text-red-600" role="alert">{failureWords(remove.error, t('Could not save it. Try again.'))}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="danger" className="h-12 flex-1 text-base" disabled={remove.isPending} onClick={() => remove.mutate(asking.finger.finger)}>
              {remove.isPending ? t('Saving…') : t('Remove finger')}
            </Button>
            <Button type="button" variant="ghost" className="h-12" onClick={() => setAsking(null)}>{t('Cancel')}</Button>
          </div>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={worker.name} onClose={onClose}>
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-semibold text-foreground">{t('Fingers')}</p>
          {worker.fingers.length === 0 ? (
            <p className="text-sm text-muted">{t('No finger registered')}</p>
          ) : (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
              {worker.fingers.map((f) => (
                <li key={f.finger} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm" data-finger={f.finger}>
                  <span className="min-w-0">
                    <span className="font-medium text-foreground">{t('Finger {n}', { n: fingerNumber(f.finger) })}</span>
                    <span className="block text-xs text-muted">
                      {f.state === 'registered'
                        ? t('Registered on {date}', { date: formatFullDate(f.registered_from, locale) })
                        : t('Being removed: waiting for the terminal')}
                    </span>
                  </span>
                  {f.state === 'registered' && (
                    <Button type="button" variant="ghost" size="sm" className="h-9 shrink-0 border text-red-600" onClick={() => setAsking({ kind: 'remove', finger: f })}>
                      {t('Remove')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">
            {worker.consent
              ? (worker.consent.by
                ? t('Consent recorded on {date} by {name}', { date: formatFullDate(worker.consent.at, locale), name: worker.consent.by })
                : t('Consent recorded on {date}', { date: formatFullDate(worker.consent.at, locale) }))
              : t('No consent on record yet: it is asked before the first finger is registered.')}
          </p>
        </div>

        <div className="grid gap-2">
          {canRegisterFinger(worker) && (
            <Button type="button" className="h-12 w-full text-base" onClick={onRegister}>{t('Register a finger')}</Button>
          )}
          {simulated && registered > 0 && (
            <Button type="button" variant="secondary" className="h-12 w-full text-base" disabled={touch.isPending} onClick={() => touch.mutate()}>
              {touch.isPending ? t('Sending…') : touch.isSuccess ? t('Touched. Simulate another touch') : t('Simulate a touch')}
            </Button>
          )}
          {touch.isError && <p className="text-sm text-red-600" role="alert">{failureWords(touch.error, t('Could not save it. Try again.'))}</p>}
          <Button type="button" variant="ghost" className="h-12 w-full border text-base text-red-600" onClick={() => setAsking({ kind: 'left' })}>{t('Mark as left')}</Button>
        </div>
      </div>
    </Sheet>
  );
}
