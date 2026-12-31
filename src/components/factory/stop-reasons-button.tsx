'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ListChecks, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { alertsQueryKeys } from '@/lib/alerts-queries';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useT } from '@/lib/i18n/context';
import {
  REASONS_MAX, REASON_LENGTH, problemOf, reasonsChanged, reasonsToSave, rowsOf, withNewRow, type ReasonRow, type ReasonsProblem,
} from '@/lib/stop-reasons';
import type { DowntimeReason } from '@/lib/types';
import { cn } from '@/lib/utils';

/**
 * A machine's stop reasons, at the top of its own page (the owner, 2026-12-30: "in the machine page, i also need a place
 * where i can add/edit/delete stop reasons"): the ones its people pick from when it stops, in the app, on WhatsApp and
 * here. For those who can change the factory (`reasons`: empty when the server does not say).
 */
export function StopReasonsButton({ factoryId, machineId, machine, reasons }: { factoryId: string; machineId: string; machine: string; reasons: DowntimeReason[] }) {
  const { canWriteFactory } = useAuth();
  const { t } = useT();
  const [saved, setSaved] = useState<DowntimeReason[] | null>(null);
  const [open, setOpen] = useState(false);
  const now = saved ?? reasons;
  if (!canWriteFactory || now.length === 0) return null;
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} data-stop-reasons={now.length}>
        <ListChecks className="mr-1.5 h-4 w-4" aria-hidden="true" />
        {t('Stop reasons')}
      </Button>
      {open && (
        <StopReasonsSheet
          factoryId={factoryId} machineId={machineId} machine={machine} reasons={now}
          onSaved={(next) => { setSaved(next); setOpen(false); }} onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** Each reason in a box of its own: typed over to change it, its bin takes it out; one more is added before "Other". Saved together. */
export function StopReasonsSheet({ factoryId, machineId, machine, reasons, onSaved, onClose }: {
  factoryId: string;
  machineId: string;
  machine: string;
  reasons: DowntimeReason[];
  onSaved: (reasons: DowntimeReason[]) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<ReasonRow[]>(() => rowsOf(reasons, t));
  const [added, setAdded] = useState<number | null>(null);
  const save = useMutation({
    mutationFn: () => api.setStopReasons(factoryId, machineId, reasonsToSave(rows, t)),
    onSuccess: (machineNow) => {
      void queryClient.invalidateQueries({ queryKey: alertsQueryKeys.downtimeReasons(factoryId) });   // where a stop is given its reason
      onSaved(machineNow.reasons);
    },
  });
  const problem = problemOf(rows, t);
  const add = () => {
    const next = withNewRow(rows);
    setRows(next);
    setAdded(Math.max(...next.map((r) => r.key)));
  };
  return (
    <Sheet title={t('Stop reasons for {machine}', { machine })} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{t('When this machine stops, its workers pick one of these. A stop that already has a reason keeps it.')}</p>
        <ul className="space-y-2">
          {rows.map((row) => {
            const wrong = problem !== null && 'key' in problem && problem.key === row.key;
            return (
              <li key={row.key} className="flex items-center gap-2" data-reason={row.title ?? 'new'}>
                <Input
                  value={row.text}
                  maxLength={REASON_LENGTH.max}
                  disabled={save.isPending}
                  // one just added is ready to be typed in
                  autoFocus={row.key === added}
                  aria-label={row.title === null ? t('New reason') : t('Reason')}
                  aria-invalid={wrong || undefined}
                  placeholder={t('New reason')}
                  className={cn('h-11 scroll-mb-28 text-base sm:text-sm', wrong && 'border-amber-500')}
                  onChange={(e) => setRows(rows.map((r) => (r.key === row.key ? { ...r, text: e.target.value } : r)))}
                />
                <button
                  type="button"
                  disabled={save.isPending}
                  onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                  aria-label={t('Delete {reason}', { reason: row.text || t('New reason') })}
                  title={t('Delete')}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-slate-100 hover:text-red-600 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>

        {/* in view however long the list is: at the sheet's very bottom, over its padding (ui/sheet.tsx) */}
        <div
          className="sticky -bottom-[calc(1rem+env(safe-area-inset-bottom))] -mx-4 -mb-[calc(1rem+env(safe-area-inset-bottom))] border-t bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:rounded-b-2xl sm:px-6 sm:pb-3"
          data-sheet-foot
        >
          {save.isError && <p className="mb-2 text-sm text-red-600" role="alert">{t('Could not save. Try again.')}</p>}
          {problem && <p className="mb-2 text-sm text-amber-700">{problemWords(problem, t)}</p>}
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" className="-ml-2 mr-auto px-2" onClick={add} disabled={save.isPending || rows.length >= REASONS_MAX}>
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              {t('Add a reason')}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>{t('Cancel')}</Button>
            <Button type="button" onClick={() => save.mutate()} disabled={save.isPending || problem !== null || !reasonsChanged(rows, reasons, t)}>
              {save.isPending ? t('Saving…') : t('Save')}
            </Button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function problemWords(problem: ReasonsProblem, t: ReturnType<typeof useT>['t']): string {
  switch (problem.kind) {
    case 'none': return t('Keep at least one reason.');
    case 'many': return t('At most {count} reasons.', { count: REASONS_MAX });
    case 'twice': return t('The same reason is there twice.');
    default: return t('Write the reason, or delete it.');
  }
}
