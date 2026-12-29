'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Clock } from 'lucide-react';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { attendanceKeys, definedHoursList, type AttendanceWorkers } from '@/lib/attendance';
import { formatInt } from '@/lib/format';
import { useT } from '@/lib/i18n/context';

/**
 * The working hours a factory has (the owner, 2026-12-29: "working hour also can differ for an employee, so i want one
 * place on admin dasbhoad in teams app where i can define working hours, then ask while adding or editing of the worker to
 * select their hours amoung a dropdown"): a list of hours, 8 and 12 to start with. A worker is given one of them in their
 * details (worker-details.tsx); it counts from the start of their shift, which stays the factory's.
 */
type Data = Pick<AttendanceWorkers, 'workers' | 'work_hours_choices' | 'work_hours_limits'>;

/** One quiet line on Workers, beside the reminder's: the hours there are; a tap changes them. */
export function WorkHoursLine({ data, onOpen }: { data: Data; onOpen: () => void }) {
  const { t, locale } = useT();
  const list = definedHoursList(data);
  if (!list) return null;   // a server from before them
  return (
    <button
      type="button"
      className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left text-sm shadow-sm ring-1 ring-gray-100 hover:bg-gray-50"
      data-work-hours-line
      onClick={onOpen}
    >
      <Clock className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
      <span className="shrink-0 text-muted">{t('Working hours')}</span>
      <span className="min-w-0 flex-1 truncate text-right font-medium text-foreground">
        {list.defined.length === 0 ? t('Whole shift') : t('{n} hours', { n: list.defined.map((d) => formatInt(d.hours, locale)).join(', ') })}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </button>
  );
}

/** Defining them: each with how many workers are on it (then it stays) or a way to take it off the list, and adding one. Saved at once. */
export function WorkHoursSheet({ data, onClose }: { data: Data; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t, tn } = useT();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState('');
  const save = useMutation({
    mutationFn: (hours: number[]) => api.attendanceSetWorkHours(factoryId, hours),
    onSuccess: async () => {
      setPicked('');
      await queryClient.invalidateQueries({ queryKey: attendanceKeys.workers(factoryId) });
    },
  });
  const list = definedHoursList(data);
  if (!list) return null;
  const hours = list.defined.map((d) => d.hours);
  return (
    <Sheet title={t('Working hours')} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-sm text-muted">{t('Define the working hours here, then choose one for each worker when you add or edit them. They count from the start of the worker\'s shift.')}</p>
        {list.defined.length > 0 && (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
            {list.defined.map((one) => (
              <li key={one.hours} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 text-sm" data-defined-hours={one.hours}>
                <span className="font-medium text-foreground">{t('{n} hours', { n: one.hours })}</span>
                {one.workers > 0
                  ? <span className="text-muted">{tn(one.workers, '{count} worker', '{count} workers')}</span>
                  : (
                    <Button type="button" variant="ghost" size="sm" className="h-9 border text-red-600" disabled={save.isPending} onClick={() => save.mutate(hours.filter((h) => h !== one.hours))}>
                      {t('Remove')}
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        )}
        {list.addable.length > 0 && (
          <div className="flex gap-2">
            <Select aria-label={t('Add working hours')} className="h-11 flex-1" value={picked} onChange={(e) => setPicked(e.target.value)}>
              <option value="">{t('Add working hours')}</option>
              {list.addable.map((h) => <option key={h} value={String(h)}>{t('{n} hours', { n: h })}</option>)}
            </Select>
            <Button type="button" className="h-11" disabled={!picked || save.isPending} onClick={() => save.mutate([...hours, Number(picked)])}>{t('Add')}</Button>
          </div>
        )}
        {save.isError && <p className="text-sm text-red-600" role="alert">{failureWords(save.error, t('Could not save it. Try again.'))}</p>}
      </div>
    </Sheet>
  );
}
