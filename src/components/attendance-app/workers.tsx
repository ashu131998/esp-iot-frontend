'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Fingerprint, UserPlus } from 'lucide-react';
import { useState } from 'react';

import { CallButton } from '@/components/attendance-app/call-button';
import { DayShiftBlock, DayShiftSheet } from '@/components/attendance-app/day-shift';
import { LoadProblem, failureWords } from '@/components/attendance-app/parts';
import { PunchAlertField } from '@/components/attendance-app/presence';
import { RegisterFingerSheet } from '@/components/attendance-app/register-finger';
import { ReminderLine, ReminderSheet } from '@/components/attendance-app/reminder';
import { WorkHoursLine, WorkHoursSheet } from '@/components/attendance-app/work-hours';
import { ListSkeleton } from '@/components/attendance-app/skeletons';
import { useTeam } from '@/components/attendance-app/team-context';
import { DetailsFields, DetailsLine, EditDetailsSheet, ShiftValue } from '@/components/attendance-app/worker-details';
import { WorkerFilters } from '@/components/attendance-app/worker-filters';
import { PlantField } from '@/components/factory/plant-field';
import { AppLink } from '@/components/ui/app-link';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { LoadMore, ScrollTable, useShowMore } from '@/components/ui/load-more';
import { Sheet } from '@/components/ui/sheet';
import { ListEmpty, ListGroup, TONE_DOT } from '@/components/ui/simple';
import { TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { api } from '@/lib/api';
import {
  NO_FILTER, PASSWORD_MIN, attendanceKeys, canRegisterFinger, departmentsOf, detailsFormOf, detailsValid, filterWorkers, fingerCounts,
  fingerNumber, fingersBeingRemoved, hasSimulatedTerminal, isActive, machineName, machinePhoneNotes, newWorkerBody,
  operatorLoginValid, phoneNote, phoneNotes, retryAttendance, rolesOf, shiftMark, shiftTimes, shiftsInUse, timesText, validFilter, type AppRole,
  type AttendanceWorkers, type DetailsForm, type ShiftDayRange, type TeamShift,
  type TeamWorker, type Terminal, type WorkerFilter, type WorkerFinger,
} from '@/lib/attendance';
import { workerHref } from '@/lib/attendance-app';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime, formatFullDate, formatInt } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { generatePassword } from '@/lib/onboarding';
import { telHref } from '@/lib/plants';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import type { MachineKind } from '@/lib/machine-kinds';
import { useComputerScreen } from '@/lib/use-wide-screen';
import { cn } from '@/lib/utils';

/** Nobody's row says anything of their number (the reminder is off, or not known yet). */
const NOBODY: ReadonlySet<string> = new Set();

type Open =
  | { kind: 'add' }
  | { kind: 'reminder' }
  | { kind: 'hours' }
  | null;

/**
 * The factory's workers (the Team app's second tab): each with their shift (its sun or moon), profile and
 * department (the owner's client, 2026-12-23). It is the same list of people the dashboard's Team page has. The
 * factory's admins add a worker here; a worker's profile, department and shift, another shift for one day
 * (components/attendance-app/day-shift.tsx), their fingers and marking them as left are on the worker's own page,
 * its Manage tab (WorkerManagePanel; the owner, 2026-12-25: "why manage button here is needed when we already have
 * manage inside"); everyone else reads. The factory's operator does all of that except adding a worker and marking one as
 * left, which are the admins' alone (the owner, 2026-12-24: "addition deletion of worker is only on admin hands,
 * not operator also"; "shift management of worker can be done by operator"). The terminal's own state is on a card
 * at the top.
 *
 * What matters first, the rest one tap away (the owner, 2026-12-24: "dont show all data at once", "only show
 * important data first"): a row's fingerprint says whether a finger is registered, and its words only that one is
 * being removed (the rest is in their sheet), the list comes twenty at a time, filters keep one shift or one
 * department ("add filters to filter workers based on department/shift"), and those who left the factory are
 * folded away under one line. Last, for the admins, the reminder to punch (components/attendance-app/reminder.tsx):
 * while it is on, a worker who would get it but for their mobile number says so on their row.
 *
 * On a computer (the owner, 2026-12-24: "make better ui similar to dashboard"): the terminal and the reminder side by
 * side on top, the workers below as a table across the page.
 */
export function TeamWorkers() {
  const { factoryId, base } = useTeam();
  const { t } = useT();
  const { canWriteFactory, canManagePeople } = useAuth();
  const [open, setOpen] = useState<Open>(null);
  const [filter, setFilter] = useState<WorkerFilter>(NO_FILTER);
  const query = useQuery({
    queryKey: attendanceKeys.workers(factoryId),
    queryFn: ({ signal }) => api.attendanceWorkers(factoryId, { signal }),
    staleTime: JUST_FETCHED_MS,
    refetchOnWindowFocus: true,
    retry: retryAttendance,
  });
  // the reminder to punch: a setting, so only the admins ask for it (a server from before it answers "not found": no line then)
  const reminder = useQuery({
    queryKey: attendanceKeys.reminder(factoryId),
    queryFn: ({ signal }) => api.attendanceReminder(factoryId, { signal }),
    enabled: canWriteFactory,
    staleTime: JUST_FETCHED_MS,
    retry: retryAttendance,
  });
  // theirs alone: what is still held from an admin's visit is not shown to anyone else
  const reminding = canWriteFactory ? reminder.data : undefined;
  const data = query.data;
  if (!data) {
    return query.isError
      ? <LoadProblem error={query.error} words={t('Could not load the workers.')} onRetry={() => query.refetch()} />
      : <ListSkeleton />;
  }
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6" data-workers-layout>
      <div className="order-1 min-w-0 space-y-5"><TerminalCard terminals={data.terminals} /></div>

      <div className="order-2 min-w-0 lg:order-3 lg:col-span-2">
        <WorkerLists
          data={data}
          base={base}
          filter={filter}
          onFilter={setFilter}
          noPhone={canWriteFactory ? new Set([...phoneNotes(reminding), ...machinePhoneNotes(data)]) : NOBODY}
          onAdd={canManagePeople ? () => setOpen({ kind: 'add' }) : null}
          canManage={canWriteFactory}
        />
      </div>

      {/* last on a phone; on a computer beside the terminal, level with its card (below the card's title) */}
      {canWriteFactory && (reminding || data.work_times_choices) && (
        <div className="order-3 min-w-0 space-y-3 lg:order-2 lg:pt-7">
          <WorkHoursLine data={data} onOpen={() => setOpen({ kind: 'hours' })} />
          {reminding && <ReminderLine reminder={reminding} onOpen={() => setOpen({ kind: 'reminder' })} />}
        </div>
      )}

      {open?.kind === 'add' && <AddWorkerSheet here={data} onClose={() => setOpen(null)} />}
      {open?.kind === 'hours' && <WorkHoursSheet data={data} onClose={() => setOpen(null)} />}
      {open?.kind === 'reminder' && reminding && <ReminderSheet reminder={reminding} onClose={() => setOpen(null)} />}
    </div>
  );
}

/**
 * The workers, as the filters keep them, twenty at a time: those who work here ("Active", which the list opens on),
 * or with those who left the factory too ("All": theirs are greyed, after the others; the owner, 2026-12-24: "show
 * filter, next to "All", "Active", active should be default open"). Rows on a phone, a table on a computer.
 */
export function WorkerLists({ data, base, filter, onFilter, noPhone = NOBODY, onAdd, canManage }: {
  data: AttendanceWorkers;
  base: string;
  filter: WorkerFilter;
  onFilter: (filter: WorkerFilter) => void;
  /**
   * The workers whose rows say something of their mobile number (lib/attendance.ts phoneNotes, machinePhoneNotes): the
   * reminder to punch, or their machine's messages, would be theirs but for it.
   */
  noPhone?: ReadonlySet<string>;
  /** null: the person only reads. */
  onAdd: (() => void) | null;
  /** Whether this person manages the workers: on a computer a line's arrow then opens the worker's Manage tab. */
  canManage: boolean;
}) {
  const { t, locale } = useT();
  const active = data.workers.filter(isActive);
  const everyone = Boolean(filter.everyone) && !filter.shift;
  const pool = everyone ? data.workers : active;   // the server lists those who work here first, then those who left
  const shifts = shiftsInUse(data.shifts, active);
  const departments = departmentsOf(pool);
  const roles = rolesOf(pool);
  const applied = validFilter(filter, shifts, departments, roles);
  const kept = filterWorkers(applied.everyone ? data.workers : active, applied);
  const listKey = `${applied.everyone ? 'all' : 'active'}|${applied.shift}|${applied.department}|${applied.role}`;
  const more = useShowMore(kept.length, listKey);
  const computer = useComputerScreen();
  const card = 'divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-100';
  const shown = kept.slice(0, more.shown);
  return (
    <>
      <section className="space-y-3" data-worker-list>
        <div className="flex items-baseline justify-between gap-3 px-1">
          <h3 className="text-sm font-semibold text-foreground">
            {t('Workers')}
            <span className="font-normal text-muted"> · {formatInt(kept.length, locale)}</span>
          </h3>
          {onAdd && (
            <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-primary" onClick={onAdd}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t('Add a worker')}
            </button>
          )}
        </div>
        <WorkerFilters shifts={shifts} departments={departments} roles={roles} withActive filter={applied} onChange={onFilter} />
        <div className={card}>
          {kept.length === 0
            ? <ListEmpty>{data.workers.length === 0 ? t('No workers yet.') : t('Nobody to show yet.')}</ListEmpty>
            : computer
              ? <WorkerTable workers={shown} shifts={data.shifts} kinds={data.machine_kinds} base={base} noPhone={noPhone} listKey={listKey} canManage={canManage} />
              : shown.map((w) => (
                <WorkerRow
                  key={w.worker_id}
                  worker={w}
                  shifts={data.shifts}
                  kinds={data.machine_kinds}
                  href={workerHref(base, w.worker_id)}
                  noPhone={noPhone}
                />
              ))}
          <LoadMore shown={more.shown} total={kept.length} hasMore={more.hasMore} onMore={more.more} />
        </div>
      </section>
    </>
  );
}

/**
 * A worker's fingers at a glance (the owner, 2026-12-24: "use symbol of finger, implying it is registered or not"): a
 * green fingerprint once one is registered; struck through, in amber, while none is.
 */
function FingerMark({ registered }: { registered: boolean }) {
  const { t } = useT();
  const words = registered ? t('Finger registered') : t('No finger registered');
  return (
    <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center" role="img" aria-label={words} title={words} data-finger-mark={registered ? 'registered' : 'none'}>
      <Fingerprint className={cn('h-5 w-5', registered ? 'text-emerald-600' : 'text-amber-500')} aria-hidden="true" />
      {!registered && <span className="absolute h-0.5 w-6 rotate-45 rounded-full bg-amber-500 ring-2 ring-white" aria-hidden="true" />}
    </span>
  );
}

/**
 * A worker's row: their fingerprint (green: a finger registered; struck through: none), name and code; their shift
 * (its sun or moon), profile, department and machine; of their fingers in words only what the fingerprint cannot say, that
 * one is being removed (the owner, 2026-12-24: "no more need to show no finger registered?"; the count is in their
 * page). Tapping it opens their page, whose Manage tab manages them (no Manage button on the row; the owner,
 * 2026-12-25: "why manage button here is needed when we already have manage inside"). Beside it a button that calls
 * them.
 */
function WorkerRow({ worker, shifts, kinds, href, noPhone = NOBODY }: {
  worker: TeamWorker;
  shifts: readonly TeamShift[] | undefined;
  kinds: readonly MachineKind[] | undefined;
  href: string;
  noPhone?: ReadonlySet<string>;
}) {
  const { t, tn } = useT();
  const gone = !isActive(worker);
  const { registered } = fingerCounts(worker);
  const removing = gone ? 0 : fingersBeingRemoved(worker);
  const phone = gone ? null : phoneNote(worker, noPhone);
  return (
    <div className={cn('flex items-center gap-2', telHref(worker.phone) && 'pr-3', gone && 'opacity-60')} data-worker={worker.worker_id}>
      <AppLink href={href} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 active:bg-gray-100">
        {gone
          ? <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT.idle)} aria-hidden="true" />
          : <FingerMark registered={registered > 0} />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-foreground">
            {worker.name}
            {worker.employee_code && <span className="ml-2 text-sm font-normal text-muted">{worker.employee_code}</span>}
          </p>
          <DetailsLine worker={worker} shifts={shifts} kinds={kinds} className="text-sm" />
          {removing > 0 && <p className="text-sm text-amber-700" data-finger-note="removing">{tn(removing, '{count} being removed', '{count} being removed')}</p>}
          {phone && <p className="text-sm text-amber-700" data-phone-note={phone}>{phone === 'none' ? t('No mobile number') : t('Check the mobile number')}</p>}
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
      </AppLink>
      <CallButton phone={worker.phone} name={worker.name} />
    </div>
  );
}

/**
 * The workers on a computer, as the dashboard's lists are there: a table, one worker a line (the owner, 2026-12-24:
 * "make better ui similar to dashboard"). Their fingerprint and name (with, under it, a finger being removed),
 * their shift's sun or moon, profile, department, machine, mobile number, and an arrow to their page: its Manage tab for
 * those who manage them (the owner, 2026-12-25: "manage button is not needed, just provide any arrow instead, so it
 * consumes less space"). A name opens their month. Those who left the factory are greyed, their grey dot in place of
 * the fingerprint.
 */
function WorkerTable({ workers, shifts, kinds, base, noPhone, listKey, canManage }: {
  workers: readonly TeamWorker[];
  shifts: readonly TeamShift[] | undefined;
  /** The list of machines; none (a server from before it): no such column. */
  kinds: readonly MachineKind[] | undefined;
  base: string;
  noPhone: ReadonlySet<string>;
  /** What the list is of (its filters): the columns are measured again when it changes. */
  listKey: string;
  /** Whether this person manages the workers: the arrow then opens a worker's Manage tab. */
  canManage: boolean;
}) {
  const { t, tn } = useT();
  const none = <span className="text-muted">—</span>;
  return (
    <ScrollTable rowCount={workers.length} resetKey={listKey}>
      <THead>
        <tr>
          <TH className="pl-4 sm:pl-5">{t('Worker')}</TH>
          <TH>{t('Shift')}</TH>
          <TH>{t('Role')}</TH>
          <TH>{t('Department')}</TH>
          {kinds && <TH>{t('Machine')}</TH>}
          <TH>{t('Phone')}</TH>
          <TH className="w-12 pr-4 sm:pr-5">{canManage && <span className="sr-only">{t('Manage')}</span>}</TH>
        </tr>
      </THead>
      <TBody>
        {workers.map((worker) => {
          const gone = !isActive(worker);
          const { registered } = fingerCounts(worker);
          const removing = gone ? 0 : fingersBeingRemoved(worker);
          const phone = gone ? null : phoneNote(worker, noPhone);
          const mark = shiftMark(shifts, worker.shift_id);
          const tel = telHref(worker.phone);
          const machine = machineName(worker, kinds);
          return (
            <TR key={worker.worker_id} className={cn(gone && 'opacity-60')} data-worker={worker.worker_id} data-worker-table-row>
              <TD className="pl-4 sm:pl-5">
                <div className="flex items-center gap-3">
                  {gone
                    ? <span className={cn('mx-[5px] h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT.idle)} aria-hidden="true" data-left-dot />
                    : <FingerMark registered={registered > 0} />}
                  <div className="min-w-0">
                    <AppLink href={workerHref(base, worker.worker_id)} className="font-medium text-foreground hover:text-primary hover:underline">
                      {worker.name}
                    </AppLink>
                    {worker.employee_code && <span className="ml-2 whitespace-nowrap text-xs text-muted">{worker.employee_code}</span>}
                    {gone && <p className="text-xs text-muted">{t('Left the factory')}</p>}
                    {removing > 0 && <p className="text-xs text-amber-700" data-finger-note="removing">{tn(removing, '{count} being removed', '{count} being removed')}</p>}
                  </div>
                </div>
              </TD>
              <TD>{mark ? <ShiftValue mark={mark} /> : none}</TD>
              <TD>{worker.role ? t(worker.role) : none}</TD>
              <TD className="break-words">{worker.department || none}</TD>
              {kinds && <TD><span data-worker-machine>{machine ? t(machine) : none}</span></TD>}
              <TD>
                {tel ? <a href={tel} className="whitespace-nowrap tabular-nums text-foreground hover:text-primary hover:underline" data-call={tel.slice(4)}>{worker.phone}</a> : none}
                {phone && <p className="text-xs text-amber-700" data-phone-note={phone}>{phone === 'none' ? t('No mobile number') : t('Check the mobile number')}</p>}
              </TD>
              <TD className="pr-4 text-right sm:pr-5">
                {/* their page; its Manage tab for those who manage them (somebody who left: their page alone) */}
                <AppLink
                  href={canManage && !gone ? `${workerHref(base, worker.worker_id)}?tab=manage` : workerHref(base, worker.worker_id)}
                  aria-label={canManage && !gone ? t('Manage') : worker.name}
                  title={canManage && !gone ? t('Manage') : undefined}
                  className="inline-grid h-8 w-8 place-items-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-foreground"
                  data-worker-open={canManage && !gone ? 'manage' : 'page'}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </AppLink>
              </TD>
            </TR>
          );
        })}
      </TBody>
    </ScrollTable>
  );
}

/**
 * The fingerprint terminal at the gate: on air or not, and the last punch the server got (a sensor that stopped
 * answering says so). Its finger count, what it still holds to send and its clock are not shown (the owner,
 * 2026-12-20: "no need to show"). Nothing to do here: our staff set a terminal up.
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
        </ListGroup>
      ))}
    </>
  );
}

/**
 * Add a worker: their name, and what the factory keeps of them (code, phone, profile, department, machine, shift, working hours).
 * The same call the dashboard's Team page makes (one list of people); a login for the alerts is given there, a worker
 * needs none to punch. `here`: this plant's shifts and the words it uses, and the list of machines.
 */
export function AddWorkerSheet({ here, onClose }: { here: AttendanceWorkers; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', employee_code: '', phone: '' });
  const [details, setDetails] = useState<DetailsForm>(() => detailsFormOf(null, undefined, here.machine_kinds, here.work_times_choices));
  // what they are in the app: a worker, or the factory's operator (who needs a sign-in: their email and a password)
  const [appRole, setAppRole] = useState<AppRole>('employee');
  const [login, setLogin] = useState({ email: '', password: '' });
  const operator = appRole === 'operator' ? login : null;
  // which plant they belong to (a company's admin with several plants is asked: PlantField); this plant to start with
  const [plant, setPlant] = useState(factoryId);
  // A department and a shift are a plant's own: at another plant they are given there, once the worker is added
  const elsewhere = plant !== factoryId;
  const add = useMutation({
    mutationFn: () => api.createWorker(plant, newWorkerBody(form, details, elsewhere, operator)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(plant) });
      onClose();
    },
  });
  return (
    <Sheet title={t('Add a worker')} onClose={onClose}>
      <div className="space-y-4">
        <PlantField value={plant} onChange={setPlant} here={factoryId} />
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
        <DetailsFields
          form={details}
          onChange={setDetails}
          shifts={elsewhere ? [] : here.shifts}
          kinds={here.machine_kinds}
          hours={elsewhere ? undefined : here.work_times_choices}
          messages={here.machine_messages}
          phone={form.phone}
          profiles={here.profiles}
          departments={elsewhere ? undefined : here.departments}
        />
        <AppRoleFields role={appRole} onRole={setAppRole} login={login} onLogin={setLogin} />
        <p className="text-xs text-muted">{t('Next, register their finger: open the worker and tap "Register a finger".')}</p>
        {add.isError && <p className="text-sm text-red-600" role="alert">{failureWords(add.error, t('Could not add the worker. Try again.'))}</p>}
        <div className="flex gap-2">
          <Button type="button" className="h-12 flex-1 text-base" disabled={!form.name.trim() || !detailsValid(details) || (operator !== null && !operatorLoginValid(operator)) || add.isPending} onClick={() => add.mutate()}>
            {add.isPending ? t('Saving…') : t('Add a worker')}
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
        </div>
      </div>
    </Sheet>
  );
}

/**
 * What a new person is in the app (the owner, 2026-12-24: "while adding worker: he can be operator too: ask for
 * roll"): a worker, or the factory's operator. An operator runs the day's work in the app, so their sign-in is asked
 * for here: their email and a password, shown as typed so the admin can hand them over (they are not shown again).
 */
export function AppRoleFields({ role, onRole, login, onLogin }: {
  role: AppRole;
  onRole: (role: AppRole) => void;
  login: { email: string; password: string };
  onLogin: (login: { email: string; password: string }) => void;
}) {
  const { t } = useT();
  const choice = (on: boolean) => cn(
    'inline-flex h-11 items-center rounded-lg border px-3 text-sm font-medium transition-colors',
    on ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
  );
  return (
    <div className="space-y-4" data-app-role={role}>
      <Field label={t('Role')}>
        <div role="group" aria-label={t('Role')} className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={role === 'employee'} data-role-choice="employee" className={choice(role === 'employee')} onClick={() => onRole('employee')}>{t('Worker')}</button>
          <button type="button" aria-pressed={role === 'operator'} data-role-choice="operator" className={choice(role === 'operator')} onClick={() => onRole('operator')}>{t('Factory operator')}</button>
        </div>
        <p className="pt-2 text-xs text-muted">
          {role === 'operator'
            ? t('An operator runs the day\'s work in the app: shifts, attendance, alerts. Only an admin adds or removes people.')
            : t('A worker punches at the terminal. They need no sign-in for that.')}
        </p>
      </Field>
      {role === 'operator' && (
        <div className="grid gap-4 sm:grid-cols-2" data-operator-login>
          <Field label={t('Email')}>
            <Input type="email" inputMode="email" autoComplete="off" placeholder={t('name@example.com')} value={login.email} onChange={(e) => onLogin({ ...login, email: e.target.value })} />
          </Field>
          <Field label={t('Password')}>
            <div className="flex gap-2">
              <Input type="text" autoComplete="new-password" className="font-mono" minLength={PASSWORD_MIN} placeholder={t('At least 8 characters')} value={login.password} onChange={(e) => onLogin({ ...login, password: e.target.value })} />
              <Button type="button" variant="secondary" className="h-10 shrink-0" onClick={() => onLogin({ ...login, password: generatePassword() })}>{t('Generate')}</Button>
            </div>
          </Field>
          <p className="text-xs text-muted sm:col-span-2">{t('They sign in with this email and password. Note them down now: the password is not shown again.')}</p>
        </div>
      )}
    </div>
  );
}

/**
 * One worker, for the factory's admins: their profile, department, machine, shift and working hours with the way to change them, the days
 * they are on another shift than their usual one (and the way to set one), their consent on record, each finger
 * with its removal, registering another, a touch on the simulated terminal (stage), and marking them as left.
 * Removing and leaving each ask once more before they are sent: a removed finger has to be registered again at the
 * terminal.
 */
export function ManageWorkerSheet({ worker, shifts, kinds, numberNote = null, shiftDays, presence = false, canLeave = true, simulated, inline = false, onEdit, onDayShift, onRegister, onClose }: {
  worker: TeamWorker;
  shifts: readonly TeamShift[] | undefined;
  /** The list of machines; none (a server from before it): nothing is said of the worker's. */
  kinds?: readonly MachineKind[];
  /** Why their machine's messages cannot reach them (lib/attendance.ts phoneNote): no number, or one that cannot be dialled. */
  numberNote?: 'none' | 'check' | null;
  /** The days whose shift can be set now; none from a server that does not take a day's shift yet. */
  shiftDays?: ShiftDayRange;
  /** Whether the factory has presence punches: only then is the worker's "punch alert" there to set. */
  presence?: boolean;
  /** Whether this person may mark the worker as left: the factory's admins, not its operator. */
  canLeave?: boolean;
  simulated: boolean;
  /**
   * Drawn in place on the worker's own page (its Manage tab: the owner, 2026-12-24, "i want manage tab in worker
   * profile itself") instead of in a sheet over the list. Removing a finger or marking them as left still asks first,
   * in a sheet of its own.
   */
  inline?: boolean;
  onEdit: () => void;
  /** Open the day's shift: on a listed day, or (null) to set a new one. */
  onDayShift?: (day: string | null) => void;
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
      if (inline) setAsking(null);
      else onClose();
    },
  });
  // a question asked in a sheet: closing it closes the whole sheet, or (in place) only the question
  const closeAsking = inline ? () => setAsking(null) : onClose;
  const touch = useMutation({
    mutationFn: () => api.attendanceSimTouch(factoryId, { worker_id: worker.worker_id }),
    // the simulated terminal makes the punch within a second or two
    onSuccess: () => { setTimeout(() => void refresh(), 2500); },
  });
  const { registered } = fingerCounts(worker);

  const leftSheet = asking?.kind === 'left' ? (
      <Sheet title={t('Mark {name} as left?', { name: worker.name })} onClose={closeAsking}>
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
  ) : null;
  const removeSheet = asking?.kind === 'remove' ? (
      <Sheet title={t('Remove finger {n} of {name}?', { n: fingerNumber(asking.finger.finger), name: worker.name })} onClose={closeAsking}>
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
  ) : null;
  // in a sheet the question takes the sheet's place; in place it opens over the page
  if (!inline && (leftSheet || removeSheet)) return leftSheet ?? removeSheet;
  const shift = shiftMark(shifts, worker.shift_id);
  const machine = machineName(worker, kinds);
  const hours = worker.work_times ?? shiftTimes(shifts, worker.shift_id);
  const detail = (label: string, value: React.ReactNode | null) => (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={cn('min-w-0 break-words text-right font-medium', value ? 'text-foreground' : 'text-muted')}>{value ?? t('Not set')}</dd>
    </div>
  );
  // in place on a computer: two columns, who they are on the left, their fingers on the right
  const body = (
    <div className={cn('space-y-5', inline && 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0')} data-manage-columns={inline ? 'two' : 'one'}>
      <div className="space-y-5">
        <div data-details-block>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-foreground">{t('Details')}</p>
            <Button type="button" variant="secondary" size="sm" className="h-9" onClick={onEdit}>{t('Edit')}</Button>
          </div>
          <dl className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
            {detail(t('Profile'), worker.role ? t(worker.role) : null)}
            {detail(t('Department'), worker.department || null)}
            {kinds && detail(t('Machine'), machine ? (
              <span data-details-machine>
                {t(machine)}
                {numberNote && <span className="block text-xs font-normal text-amber-700" data-phone-note={numberNote}>{numberNote === 'none' ? t('No mobile number') : t('Check the mobile number')}</span>}
              </span>
            ) : null)}
            {detail(t('Shift'), shift ? <ShiftValue mark={shift} /> : null)}
            {worker.work_times !== undefined && detail(t('Working hours'), hours === null ? t('Whole shift') : timesText(hours, t, locale))}
            {worker.login_role === 'operator' && detail(t('Role'), t('Factory operator'))}
          </dl>
        </div>

        {onDayShift && <DayShiftBlock worker={worker} shifts={shifts} range={shiftDays} onOpen={onDayShift} />}

        {/* how often they are asked for a presence punch (the owner: a dropdown here, for the admin and the operator) */}
        {presence && isActive(worker) && <PunchAlertField key={worker.worker_id} worker={worker} />}
      </div>

      <div className="space-y-5">
        <div>
          <p className={cn('mb-2 text-sm font-semibold text-foreground', inline && 'lg:flex lg:min-h-9 lg:items-center')}>{t('Fingers')}</p>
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
          {canLeave && (
            <Button type="button" variant="ghost" className="h-12 w-full border text-base text-red-600" onClick={() => setAsking({ kind: 'left' })}>{t('Mark as left')}</Button>
          )}
        </div>
      </div>
    </div>
  );
  if (inline) {
    return (
      <>
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5" data-manage-panel={worker.worker_id}>{body}</section>
        {leftSheet}
        {removeSheet}
      </>
    );
  }
  return <Sheet title={worker.name} onClose={onClose}>{body}</Sheet>;
}

/**
 * The Manage tab of a worker's own page (the owner, 2026-12-24: "i want manage tab in worker profile itself, as easy as
 * possible"): everything the Manage button of the list opens, in place: their details, a day's shift, their punch
 * alert, their fingers. For the factory's admins and its operator (marking somebody as left: its admins alone).
 */
export function WorkerManagePanel({ workerId }: { workerId: string }) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const { canManagePeople } = useAuth();
  const [open, setOpen] = useState<{ kind: 'edit' } | { kind: 'day-shift'; day: string | null } | { kind: 'register' } | null>(null);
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
  const worker = data.workers.find((w) => w.worker_id === workerId);
  if (!worker) return <ListEmpty>{t('This worker is not on the list.')}</ListEmpty>;
  return (
    <>
      <ManageWorkerSheet
        inline
        worker={worker}
        shifts={data.shifts}
        kinds={data.machine_kinds}
        numberNote={phoneNote(worker, machinePhoneNotes(data))}
        shiftDays={data.shift_days}
        presence={Boolean(data.checks)}
        canLeave={canManagePeople}
        simulated={hasSimulatedTerminal(data.terminals)}
        onEdit={() => setOpen({ kind: 'edit' })}
        onDayShift={(day) => setOpen({ kind: 'day-shift', day })}
        onRegister={() => setOpen({ kind: 'register' })}
        onClose={() => setOpen(null)}
      />
      {open?.kind === 'edit' && (
        <EditDetailsSheet
          worker={worker}
          shifts={data.shifts}
          kinds={data.machine_kinds}
          hours={data.work_times_choices}
          messages={data.machine_messages}
          profiles={data.profiles}
          departments={data.departments}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'day-shift' && data.shift_days && data.shifts && (
        <DayShiftSheet worker={worker} shifts={data.shifts} range={data.shift_days} day={open.day} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'register' && <RegisterFingerSheet worker={worker} onClose={() => setOpen(null)} />}
    </>
  );
}
