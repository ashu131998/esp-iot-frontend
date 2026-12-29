'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Clock } from 'lucide-react';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { HALF_HOURS, attendanceKeys, clockList, definedTimesList, splitTimes, timesProblem, timesText, type AttendanceWorkers } from '@/lib/attendance';
import { useT } from '@/lib/i18n/context';

/**
 * The working hours a factory has (the owner, 2026-12-29: "i want one place on admin dasbhoad in teams app where i can
 * define working hours, then ask while adding or editing of the worker to select their hours amoung a dropdown", "along
 * with that from and to also", "simple andi informative"): a list, each from one time to another. A worker is given one
 * of them in their details (worker-details.tsx); the shift stays the factory's.
 */
type Data = Pick<AttendanceWorkers, 'workers' | 'work_times_choices'>;

/** One quiet line on Workers, beside the reminder's: the hours there are; a tap changes them. */
export function WorkHoursLine({ data, onOpen }: { data: Data; onOpen: () => void }) {
  const { t, locale } = useT();
  const list = definedTimesList(data);
  if (!list) return null;   // a server from before them
  const words = list.map(({ times }) => { const { from, to } = splitTimes(times); return `${clockList([from], locale)} – ${clockList([to], locale)}`; });
  return (
    <button
      type="button"
      className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left text-sm shadow-sm ring-1 ring-gray-100 hover:bg-gray-50"
      data-work-hours-line
      onClick={onOpen}
    >
      <Clock className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
      <span className="shrink-0 text-muted">{t('Working hours')}</span>
      <span className={`min-w-0 flex-1 truncate text-right font-medium ${words.length > 0 ? 'text-foreground' : 'text-muted'}`}>{words.length > 0 ? words.join(', ') : t('Not set')}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </button>
  );
}

/** Defining them: each with how many workers are on it (then it stays) or a way to take it off the list; and adding one, from and to. Saved at once. */
export function WorkHoursSheet({ data, onClose }: { data: Data; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t, tn, locale } = useT();
  const queryClient = useQueryClient();
  const [from, setFrom] = useState('09:00');
  const [to, setTo] = useState('17:00');
  const save = useMutation({
    mutationFn: (times: string[]) => api.attendanceSetWorkTimes(factoryId, times),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attendanceKeys.workers(factoryId) }),
  });
  const list = definedTimesList(data);
  if (!list) return null;
  const all = list.map((d) => d.times);
  const picked = `${from}-${to}`;
  const problem = timesProblem(picked, all);
  const clock = (label: string, value: string, onChange: (v: string) => void) => (
    <Field label={label}>
      <Select aria-label={label} className="h-11" value={value} onChange={(e) => onChange(e.target.value)}>
        {HALF_HOURS.map((h) => <option key={h} value={h}>{clockList([h], locale)}</option>)}
      </Select>
    </Field>
  );
  return (
    <Sheet title={t('Working hours')} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-sm text-muted">{t('Define them here, then choose one for each worker when you add or edit them.')}</p>
        {list.length > 0 && (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
            {list.map((one) => (
              <li key={one.times} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 text-sm" data-defined-times={one.times}>
                <span className="font-medium text-foreground">{timesText(one.times, t, locale)}</span>
                {one.workers > 0
                  ? <span className="shrink-0 text-muted">{tn(one.workers, '{count} worker', '{count} workers')}</span>
                  : (
                    <Button type="button" variant="ghost" size="sm" className="h-9 shrink-0 border text-red-600" disabled={save.isPending} onClick={() => save.mutate(all.filter((x) => x !== one.times))}>
                      {t('Remove')}
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {clock(t('From'), from, setFrom)}
            {clock(t('To'), to, setTo)}
          </div>
          <Button type="button" className="h-12 w-full text-base" disabled={problem !== null || save.isPending} onClick={() => save.mutate([...all, picked])}>
            {problem === 'length' ? t('Choose 1 to 16 hours') : problem === 'there' ? t('Already in the list') : t('Add {times}', { times: timesText(picked, t, locale) })}
          </Button>
        </div>
        {save.isError && <p className="text-sm text-red-600" role="alert">{failureWords(save.error, t('Could not save it. Try again.'))}</p>}
      </div>
    </Sheet>
  );
}
