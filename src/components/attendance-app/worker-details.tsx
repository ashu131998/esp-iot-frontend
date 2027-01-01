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
  LABEL_MAX, NEW_WORD, PROFILE_OPTIONS, attendanceKeys, detailsFormOf, detailsValid, machineMessageNote, machineName, shiftMark, wordChoices,
  welcomeNote, wordPicked, workerEditBody, shiftTimes, timesText, type AttendanceWorkers, type DetailsForm, type MessageLanguage, type ShiftMark, type TeamShift,
  type TeamWorker, type WorkerDetails,
} from '@/lib/attendance';
import { useT } from '@/lib/i18n/context';
import { LOCALE_NAMES } from '@/lib/i18n/locale';
import type { MachineKind } from '@/lib/machine-kinds';
import { cn } from '@/lib/utils';

/**
 * What the factory keeps of a worker besides their name (the owner's client, 2026-12-23: "shift to be assigned to
 * worker", "which department worker is in: cutting, gangsaw", "profile of worker: operator, manager, accountant"):
 * the line that says it under a worker's name, the three fields that set it when a worker is added, and the sheet
 * that changes it later. A profile and a department are the factory's own words: chosen from the ones it uses
 * already, or typed. A shift is one of the factory's shifts. Their machine (the owner, 2026-12-28: "add machine also
 * while onboarding or manange the worker", "give a dropdown for machine") is one of a constant list, the same for every
 * client (query-api machine-kinds.js); it puts them first where a machine's WhatsApp alerts are given out, on its own page
 * (components/factory/whatsapp-alerts.tsx). Their working hours (the owner, 2026-12-29: "one employe having 8 hour,
 * other 12 hours", "shift belongs to factory, work hour belong to worker") are from one time to another, chosen from
 * those the factory defined; the shift itself stays the factory's. And the language their WhatsApp messages come in (the
 * owner, 2027-01-01: "can we have language selection at worker level?", "default hindi"), beside the number they go to.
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
function MachineField({ form, onChange, kinds, messages }: {
  form: DetailsForm;
  onChange: (form: DetailsForm) => void;
  kinds: readonly MachineKind[];
  messages: boolean | undefined;
}) {
  const { t } = useT();
  return (
    <Field label={t('Machine')}>
      <Select aria-label={t('Machine')} value={form.machine_kind} onChange={(e) => onChange({ ...form, machine_kind: e.target.value })}>
        <option value="">{t('No machine')}</option>
        {kinds.map((k) => <option key={k.id} value={k.id}>{t(k.name)}</option>)}
      </Select>
      {machineMessageNote(form, messages) && (
        <p className="mt-2 text-xs text-muted" data-machine-note>{t('Who gets this machine\'s WhatsApp alerts is chosen on the machine\'s own page.')}</p>
      )}
    </Field>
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

/** From when until when a worker works: their whole shift, or one of the working hours the factory defined (work-hours.tsx), each with its times. */
function WorkTimesField({ form, onChange, shifts, choices }: {
  form: DetailsForm;
  onChange: (form: DetailsForm) => void;
  shifts: readonly TeamShift[];
  choices: readonly string[] | undefined;
}) {
  const { t, locale } = useT();
  if (form.work_times === undefined || !choices) return null;
  const whole = shiftTimes(shifts, form.shift_id);
  return (
    <Field label={t('Working hours')}>
      <Select aria-label={t('Working hours')} value={form.work_times} onChange={(e) => onChange({ ...form, work_times: e.target.value })}>
        <option value="">{whole ? t('Whole shift: {times}', { times: timesText(whole, t, locale) }) : t('Whole shift')}</option>
        {choices.map((one) => <option key={one} value={one}>{timesText(one, t, locale)}</option>)}
      </Select>
      {choices.length === 0 && <p className="mt-2 text-xs text-muted" data-no-work-times>{t('To choose other times, define them first: Workers, then Working hours.')}</p>}
    </Field>
  );
}

/**
 * The fields: profile, department, machine, shift, working hours. `saved`: what the worker has now, so the lists always hold it.
 * `messages`: whether a machine's stops can be told on WhatsApp from here (what is said under the machine).
 */
export function DetailsFields({ form, onChange, shifts, kinds, hours, messages, profiles, departments, saved = null }: {
  form: DetailsForm;
  onChange: (form: DetailsForm) => void;
  shifts: readonly TeamShift[] | undefined;
  kinds?: readonly MachineKind[];
  /** The working hours that can be given (AttendanceWorkers.work_times_choices); none: they are not asked about. */
  hours?: readonly string[];
  messages?: boolean;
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
        <MachineField form={form} onChange={onChange} kinds={kinds} messages={messages} />
      )}
      {shiftList.length > 0 && (
        <Field label={t('Shift')}>
          <ShiftPicker shifts={shiftList} value={form.shift_id} onChange={(shift_id) => onChange({ ...form, shift_id })} />
        </Field>
      )}
      <WorkTimesField form={form} onChange={onChange} shifts={shiftList} choices={hours} />
    </>
  );
}

/** What is said under a mobile number (lib/attendance.ts welcomeNote): that the worker is told on WhatsApp that they were added. */
export function WelcomeNote({ here, worker = null }: { here: Pick<AttendanceWorkers, 'languages' | 'machine_messages'>; worker?: TeamWorker | null }) {
  const { t } = useT();
  return welcomeNote(here, worker)
    ? <p className="text-xs text-muted" data-welcome-note>{t('With a mobile number, they get a WhatsApp message that they have been added.')}</p>
    : null;
}

/** The language a worker's WhatsApp messages come in, chosen with one tap: each under its own name. */
export function LanguageField({ form, onChange, languages }: {
  form: DetailsForm;
  onChange: (form: DetailsForm) => void;
  languages: readonly MessageLanguage[] | undefined;
}) {
  const { t } = useT();
  if (form.language === undefined || !languages) return null;
  return (
    <Field label={t('Language of WhatsApp messages')}>
      <div role="group" aria-label={t('Language of WhatsApp messages')} className="flex flex-wrap gap-2">
        {languages.map((one) => (
          <button
            key={one}
            type="button"
            lang={one}
            aria-pressed={one === form.language}
            data-language-choice={one}
            className={cn(
              'inline-flex h-11 items-center rounded-lg border px-3 text-sm font-medium transition-colors',
              one === form.language ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
            )}
            onClick={() => onChange({ ...form, language: one })}
          >
            {LOCALE_NAMES[one]}
          </button>
        ))}
      </div>
    </Field>
  );
}

/**
 * A worker's profile, department, machine, shift, working hours, mobile number and the language of their messages, changed by the
 * factory's admins. Saved together; what was not touched is sent as it is, so nothing else of the worker changes. The number is
 * where the reminder to punch (components/attendance-app/reminder.tsx) and a machine's WhatsApp alerts go.
 */
export function EditDetailsSheet({ worker, shifts, kinds, hours, messages, languages, profiles, departments, onClose }: {
  worker: TeamWorker;
  shifts: readonly TeamShift[] | undefined;
  /** The list of machines (AttendanceWorkers.machine_kinds); none: no machine is asked about. */
  kinds?: readonly MachineKind[];
  /** The working hours that can be given (AttendanceWorkers.work_times_choices). */
  hours?: readonly string[];
  /** Whether WhatsApp messages go to the workers from here (AttendanceWorkers.machine_messages). */
  messages?: boolean;
  /** The languages those can come in (AttendanceWorkers.languages); none: no language is asked about. */
  languages?: MessageLanguage[];
  profiles: readonly string[] | undefined;
  departments: readonly string[] | undefined;
  onClose: () => void;
}) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<DetailsForm>(() => detailsFormOf(worker, shifts, kinds, hours, languages));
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
          profiles={profiles}
          departments={departments}
          saved={worker}
        />
        <Field label={t('Mobile number')}>
          <Input type="tel" inputMode="tel" autoComplete="off" aria-label={t('Mobile number')} placeholder={t('+91 …')} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <WelcomeNote here={{ languages, machine_messages: messages }} worker={worker} />
        </Field>
        <LanguageField form={form} onChange={setForm} languages={languages} />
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
