'use client';

import { ShiftSign } from '@/components/attendance-app/worker-details';
import { Select } from '@/components/ui/input';
import { shiftMark, type TeamShift, type WorkerFilter } from '@/lib/attendance';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

/**
 * Which workers a list shows (the owner, 2026-12-24: "add filters to filter workers based on department/shift"):
 * a button a shift, each its sun or moon (no name, unless two shifts have the same), and the departments in a
 * list. One tap each; "All" and "All departments" are everybody again. Nothing is drawn for what there is nothing
 * to choose between: no shift buttons while nobody of the list is on a shift, no department list while nobody has
 * a department.
 *
 * `shifts`: the factory's shifts that somebody of the list is on (lib/attendance.ts shiftsInUse); `departments`:
 * those of the list (departmentsOf). The filter itself is kept by the screen (validFilter, filterWorkers).
 */
export function WorkerFilters({ shifts, departments, filter, onChange }: {
  shifts: ReadonlyArray<Pick<TeamShift, 'shift_id' | 'name' | 'by_day'>>;
  departments: readonly string[];
  filter: WorkerFilter;
  onChange: (filter: WorkerFilter) => void;
}) {
  const { t } = useT();
  if (shifts.length === 0 && departments.length === 0) return null;
  const chip = (on: boolean) => cn(
    'inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-full border bg-white px-3 text-sm font-medium transition-colors',
    on ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
  );
  return (
    <div className="flex flex-wrap items-center gap-2" data-worker-filters>
      {shifts.length > 0 && (
        <div role="group" aria-label={t('Shift')} className="flex flex-wrap items-center gap-1.5">
          <button type="button" aria-pressed={!filter.shift} data-shift-filter="" className={chip(!filter.shift)} onClick={() => onChange({ ...filter, shift: '' })}>
            {t('All')}
          </button>
          {shifts.map((shift) => {
            const on = filter.shift === shift.shift_id;
            const mark = shiftMark(shifts, shift.shift_id);
            const name = t(shift.name);
            const signed = mark !== null && mark.byDay !== null;
            return (
              <button
                key={shift.shift_id}
                type="button"
                aria-pressed={on}
                aria-label={name}
                data-shift-filter={shift.shift_id}
                className={chip(on)}
                // a second tap on the chosen shift is everybody again
                onClick={() => onChange({ ...filter, shift: on ? '' : shift.shift_id })}
              >
                {signed && <ShiftSign byDay={mark.byDay === true} name={name} quiet className="h-[1.25em] w-[1.25em] align-middle" />}
                {(!signed || mark.named) && <span>{name}</span>}
              </button>
            );
          })}
        </div>
      )}
      {departments.length > 0 && (
        <Select
          aria-label={t('Department')}
          data-department-filter
          value={filter.department}
          onChange={(e) => onChange({ ...filter, department: e.target.value })}
          className={cn('h-9 w-auto min-w-0 max-w-full flex-1 rounded-full py-0 sm:flex-none', filter.department ? 'border-primary text-foreground ring-1 ring-primary' : 'text-muted')}
        >
          <option value="">{t('All departments')}</option>
          {departments.map((department) => <option key={department} value={department}>{department}</option>)}
        </Select>
      )}
    </div>
  );
}
