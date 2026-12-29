'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import {
  LABEL_MAX, NEW_WORD, PROFILE_OPTIONS, attendanceKeys, clockList, detailsFormOf, detailsValid, machineMessageNote, machineName, shiftMark, wordChoices,
  wordPicked, workerEditBody, workHoursField, type DetailsForm, type ShiftMark, type TeamShift, type TeamWorker, type WorkerDetails,
} from '@/lib/attendance';
import { useT } from '@/lib/i18n/context';
import type { MachineKind } from '@/lib/machine-kinds';
import { cn } from '@/lib/utils';

/**
 * What the factory keeps of a worker besides their name (the owner's client, 2026-12-23: "shift to be assigned to
 * worker", "which department worker is in: cutting, gangsaw", "profile of worker: operator, manager, accountant"):
 * the line that says it under a worker's name, the three fields that set it when a worker is added, and the sheet
 * that changes it later. A profile and a department are the factory's own words: chosen from the ones it uses
 * already, or typed. A shift is one of the factory's shifts. Their machine (the owner, 2026-12-28: "add machine also
 * while onboarding or manange the worker", "give a dropdown for machine") is one of a constant list, the same for every
 * client: when a machine of that kind stops, and when it runs again, its workers are told on WhatsApp (query-api
 * machine-kinds.js, notify/machine-messages.js). Their working hours (the owner, 2026-12-29: "one employe having 8 hour,
 * other 12 hours", "shift belongs to factory, work hour belong to worker") are chosen from those the factory defined, and
 * counted from the start of their shift; the shift itself stays the factory's.
 *
 * A worker's shift is shown by a sun (a day shift) or a moon (a night shift), not by its name (the owner,
 * 2026-12-24: "except in the shifts above dont use the words Day shift, Night shift, only tell sun moon"): the
 * names are in the Shifts list on Attendance and nowhere else. Where the sun or moon alone would not say which
 * shift it is (a factory with two shifts by day), the name is written beside it (lib/attendance.ts shiftMark).
 */

/**
 * A sun for a day shift, a moon for a night shift. Its name is said to a screen reader, not written; inside
 * something that says the name itself (`quiet`), it is only a picture.
 */
export function ShiftSign({ byDay, name, quiet = false, className }: { byDay: boolean; name: string; quiet?: boolean; className?: string }) {
  const Icon = byDay ? Sun : Moon;
  return (
    <Icon
      {...(quiet ? { 'aria-hidden': true } : { role: 'img', 'aria-label': name })}
      data-shift-sign={byDay ? 'sun' : 'moon'}
      className={cn('inline-block h-[1.2em] w-[1.2em] shrink-0 align-[-0.2em]', byDay ? 'text-amber-500' : 'text-indigo-500', className)}
    />
  );
}

/** A worker's shift where it stands on its own (a sheet's "Shift" row): its sun or moon, and its name only where that is needed to tell it. */
export function ShiftValue({ mark }: { mark: ShiftMark }) {
  const { t } = useT();
  const name = t(mark.name);
  if (mark.byDay === null) return <>{name}</>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <ShiftSign byDay={mark.byDay} name={name} className="h-[1.3em] w-[1.3em] align-middle" />
      {mark.named && <span>{name}</span>}
    </span>
  );
}

/**
 * A worker's shift, profile, department and machine, those there are: the shift's sun or moon first (so a list can
 * be read down for who is on which shift), then the words ("Machine Operator · Cutting · Cutter 1"); nothing when
 * none. Never cut short: on a phone a long one goes on to a second line (a row beside a button is narrow, and these
 * are what the line is there for).
 */
export function DetailsLine({ worker, shifts, kinds, today = false, className }: {
  worker: WorkerDetails & Pick<TeamWorker, 'machine_kind'>;
  /** The factory's shifts, to find the worker's among. */
  shifts?: ReadonlyArray<Pick<TeamShift, 'shift_id' | 'name' | 'by_day'>>;
  /** The list of machines, to name the worker's by; none given, none said. */
  kinds?: readonly MachineKind[];
  /** On Today the profile is left out: a row there is read for the shift and the department. */
  today?: boolean;
  className?: string;
}) {
  const { t } = useT();
  const mark = shiftMark(shifts, worker.shift_id);
  const machine = machineName(worker, kinds);
  const words = [
    mark?.named ? t(mark.name) : null,
    !today && worker.role ? t(worker.role) : null,
    worker.department || null,
    machine ? t(machine) : null,
  ].filter((part): part is string => Boolean(part));
  const sign = mark && mark.byDay !== null ? <ShiftSign byDay={mark.byDay} name={t(mark.name)} className={words.length > 0 ? 'mr-1.5' : undefined} /> : null;
  if (!sign && words.length === 0) return null;
  return <p className={cn('break-words text-xs text-muted', className)} data-details>{sign}{words.join(' · ')}</p>;
}

/**
 * One of the factory's own words (a profile, a department): a list of the ones it has, whose last line, "Add a new
 * one…", opens a line to type another. A factory with none yet just types. `none`: the words for "not set"
 * (a department can be left out; a profile cannot, so it has no such line).
 */
function WordField({ label, value, onChange, options, none, placeholder, translate = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  none?: string;
  placeholder: string;
  /** The usual profiles are written in the person's language; a factory's own words are shown as typed. */
  translate?: boolean;
}) {
  const { t } = useT();
  const [typing, setTyping] = useState(false);
  const typed = (
    <Input
      aria-label={placeholder}
      placeholder={placeholder}
      maxLength={LABEL_MAX}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
  if (options.length === 0) return <Field label={label}>{typed}</Field>;
  return (
    <Field label={label}>
      <Select
        aria-label={label}
        value={typing ? NEW_WORD : value}
        onChange={(e) => {
          const picked = wordPicked(e.target.value);
          setTyping(picked.typing);
          onChange(picked.value);
        }}
      >
        {none !== undefined && <option value="">{none}</option>}
        {options.map((word) => <option key={word} value={word}>{translate ? t(word) : word}</option>)}
        <option value={NEW_WORD}>{t('Add a new one…')}</option>
      </Select>
      {typing && <div className="pt-2">{typed}</div>}
    </Field>
  );
}

/** The machine a worker works on: the list every client has, in its own order, as the department's list is; "No machine" first. */
function MachineField({ form, onChange, kinds, phone, messages }: {
  form: DetailsForm;
  onChange: (form: DetailsForm) => void;
  kinds: readonly MachineKind[];
  phone: string;
  messages: boolean | undefined;
}) {
  const { t } = useT();
  return (
    <Field label={t('Machine')}>
      <Select aria-label={t('Machine')} value={form.machine_kind} onChange={(e) => onChange({ ...form, machine_kind: e.target.value })}>
        <option value="">{t('No machine')}</option>
        {kinds.map((k) => <option key={k.id} value={k.id}>{t(k.name)}</option>)}
      </Select>
      <MachineNote form={form} phone={phone} messages={messages} />
    </Field>
  );
}

/** What choosing a machine brings the worker: the WhatsApp message, and when; or that there is no number for it to go to. */
function MachineNote({ form, phone, messages }: { form: DetailsForm; phone: string; messages: boolean | undefined }) {
  const { t } = useT();
  const note = machineMessageNote(form, phone, messages);
  if (!note) return null;
  return (
    <p className={cn('mt-2 text-xs', note === 'no_number' ? 'text-amber-700' : 'text-muted')} data-machine-note={note}>
      {note === 'no_number'
        ? t('Add their mobile number: without it WhatsApp cannot tell them when this machine stops.')
        : note === 'shift'
          ? t('During their shift, WhatsApp tells them when this machine stops and when it runs again.')
          : t('With no shift set, WhatsApp tells them at any hour when this machine stops and when it runs again.')}
    </p>
  );
}

/**
 * The shift a worker is on, chosen with one tap: a button a shift, each with its sun or moon and its hours (no
 * name: the owner, 2026-12-24), and "No shift". The name is said to a screen reader. A server that does not say
 * which shifts are by day gets the names instead.
 */
export function ShiftPicker({ shifts, value, onChange }: { shifts: readonly TeamShift[]; value: string; onChange: (shiftId: string) => void }) {
  const { t } = useT();
  const choice = (on: boolean) => cn(
    'inline-flex h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors',
    on ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
  );
  return (
    <div role="group" aria-label={t('Shift')} className="flex flex-wrap gap-2">
      {shifts.map((shift) => {
        const name = t(shift.name);
        const on = value === shift.shift_id;
        const signed = typeof shift.by_day === 'boolean';
        return (
          <button
            key={shift.shift_id}
            type="button"
            aria-pressed={on}
            aria-label={shift.label ? `${name} (${shift.label})` : name}
            data-shift-choice={shift.shift_id}
            className={choice(on)}
            onClick={() => onChange(shift.shift_id)}
          >
            {signed && <ShiftSign byDay={shift.by_day === true} name={name} quiet className="h-[1.3em] w-[1.3em] align-middle" />}
            <span className="tabular-nums">{signed ? (shift.label ?? name) : shift.label ? `${name} (${shift.label})` : name}</span>
          </button>
        );
      })}
      <button type="button" aria-pressed={!value} data-shift-choice="" className={choice(!value)} onClick={() => onChange('')}>{t('No shift')}</button>
    </div>
  );
}

/** How many hours a worker works: the whole shift first, then those the factory defined (work-hours.tsx); and from when until when. */
function WorkHoursField({ form, onChange, shifts, choices }: {
  form: DetailsForm;
  onChange: (form: DetailsForm) => void;
  shifts: readonly TeamShift[];
  choices: readonly number[] | undefined;
}) {
  const { t, locale } = useT();
  const field = workHoursField(form, shifts, choices);
  if (!field) return null;
  return (
    <Field label={t('Working hours')}>
      <Select aria-label={t('Working hours')} value={field.value} onChange={(e) => onChange({ ...form, work_hours: e.target.value })}>
        <option value="">{field.whole === null ? t('Whole shift') : t('{n} hours (whole shift)', { n: field.whole })}</option>
        {field.options.map((h) => <option key={h} value={String(h)}>{t('{n} hours', { n: h })}</option>)}
      </Select>
      {field.from && field.to && (
        <p className="mt-2 text-xs text-muted" data-work-hours>{t('From {from} to {to}', { from: clockList([field.from], locale), to: clockList([field.to], locale) })}</p>
      )}
    </Field>
  );
}

/**
 * The fields: profile, department, machine, shift, working hours. `saved`: what the worker has now, so the lists always hold it.
 * `phone`, `messages`: the number the form holds, and whether a machine's workers are told of its stops from here (what
 * is said under the machine).
 */
export function DetailsFields({ form, onChange, shifts, kinds, hours, messages, phone = '', profiles, departments, saved = null }: {
  form: DetailsForm;
  onChange: (form: DetailsForm) => void;
  shifts: readonly TeamShift[] | undefined;
  kinds?: readonly MachineKind[];
  /** The working hours that can be given (AttendanceWorkers.work_hours_choices); none: they are not asked about. */
  hours?: readonly number[];
  messages?: boolean;
  phone?: string;
  profiles: readonly string[] | undefined;
  departments: readonly string[] | undefined;
  saved?: WorkerDetails | null;
}) {
  const { t } = useT();
  const shiftList = shifts ?? [];
  return (
    <>
      <WordField
        label={t('Profile')}
        value={form.role}
        onChange={(role) => onChange({ ...form, role })}
        options={wordChoices(PROFILE_OPTIONS, profiles, saved?.role)}
        placeholder={t('New profile')}
        translate
      />
      <WordField
        label={t('Department')}
        value={form.department}
        onChange={(department) => onChange({ ...form, department })}
        options={wordChoices([], departments, saved?.department)}
        none={t('No department')}
        placeholder={t('New department')}
      />
      {form.machine_kind !== undefined && kinds && (
        <MachineField form={form} onChange={onChange} kinds={kinds} phone={phone} messages={messages} />
      )}
      {shiftList.length > 0 && (
        <Field label={t('Shift')}>
          <ShiftPicker shifts={shiftList} value={form.shift_id} onChange={(shift_id) => onChange({ ...form, shift_id })} />
        </Field>
      )}
      <WorkHoursField form={form} onChange={onChange} shifts={shiftList} choices={hours} />
    </>
  );
}

/**
 * A worker's profile, department, machine, shift, working hours and mobile number, changed by the factory's admins. Saved together;
 * what was not touched is sent as it is, so nothing else of the worker changes. The number is where the reminder to
 * punch (components/attendance-app/reminder.tsx) and their machine's messages go.
 */
export function EditDetailsSheet({ worker, shifts, kinds, hours, messages, profiles, departments, onClose }: {
  worker: TeamWorker;
  shifts: readonly TeamShift[] | undefined;
  /** The list of machines (AttendanceWorkers.machine_kinds); none: no machine is asked about. */
  kinds?: readonly MachineKind[];
  /** The working hours that can be given (AttendanceWorkers.work_hours_choices). */
  hours?: readonly number[];
  /** Whether a machine's workers are told of its stops from here (AttendanceWorkers.machine_messages). */
  messages?: boolean;
  profiles: readonly string[] | undefined;
  departments: readonly string[] | undefined;
  onClose: () => void;
}) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<DetailsForm>(() => detailsFormOf(worker, shifts, kinds, hours));
  const [phone, setPhone] = useState(worker.phone ?? '');
  const save = useMutation({
    mutationFn: () => api.updateWorker(factoryId, worker.worker_id, workerEditBody(form, phone)),
    onSuccess: () => {
      // Today counts each shift's workers: every screen of the app reads again
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
      onClose();
    },
  });
  return (
    <Sheet title={t('Details of {name}', { name: worker.name })} onClose={onClose}>
      <div className="space-y-4">
        <DetailsFields
          form={form}
          onChange={setForm}
          shifts={shifts}
          kinds={kinds}
          hours={hours}
          messages={messages}
          phone={phone}
          profiles={profiles}
          departments={departments}
          saved={worker}
        />
        <Field label={t('Mobile number')}>
          <Input type="tel" inputMode="tel" autoComplete="off" aria-label={t('Mobile number')} placeholder={t('+91 …')} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        {save.isError && <p className="text-sm text-red-600" role="alert">{failureWords(save.error, t('Could not save it. Try again.'))}</p>}
        <div className="flex gap-2">
          <Button type="button" className="h-12 flex-1 text-base" disabled={!detailsValid(form) || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? t('Saving…') : t('Save')}
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
        </div>
      </div>
    </Sheet>
  );
}
