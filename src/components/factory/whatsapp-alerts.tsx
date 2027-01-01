'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, MessageCircle } from 'lucide-react';
import { useState } from 'react';

import { ShiftSign } from '@/components/attendance-app/worker-details';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useT } from '@/lib/i18n/context';
import {
  alertsChanged, alertsFormOf, nobodyChosen, toldCount, truckAlertsQueryKey, withWorker, workerGroups,
  type AlertWorker, type AlertsForm, type WhatsAppAlerts,
} from '@/lib/whatsapp-alerts';
import { cn } from '@/lib/utils';

/** On, and how many workers get them; or off. */
function ToldWord({ alerts }: { alerts: WhatsAppAlerts }) {
  const { t, tn } = useT();
  return <span className={cn('font-semibold', alerts.on ? 'text-emerald-700' : 'text-muted')}>{alerts.on ? tn(toldCount(alerts), '{count} worker', '{count} workers') : t('Off')}</span>;
}

/**
 * A machine's WhatsApp alerts, at the top of its own page beside Calibrate (the owner, 2026-12-30: "give option to enable
 * alerts ... better on the individual machine page"): a button that says whether they are on, and the sheet that sets
 * them (lib/whatsapp-alerts.ts). For those who can change the factory, where messages go out from (`alerts`: null when the
 * server does not say, or not to this person).
 */
export function MachineAlertsButton({ factoryId, machineId, machine, alerts }: { factoryId: string; machineId: string; machine: string; alerts: WhatsAppAlerts | null }) {
  const { canWriteFactory } = useAuth();
  const { t } = useT();
  const [saved, setSaved] = useState<WhatsAppAlerts | null>(null);
  const [open, setOpen] = useState(false);
  const now = saved ?? alerts;
  if (!canWriteFactory || !now?.available) return null;
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} data-whatsapp-alerts={now.on ? 'on' : 'off'}>
        <MessageCircle className={cn('mr-1.5 h-4 w-4', now.on ? 'text-emerald-600' : 'text-gray-400')} aria-hidden="true" />
        <span className="mr-1.5">{t('WhatsApp alerts')}</span>
        <ToldWord alerts={now} />
      </Button>
      {open && (
        <WhatsAppAlertsSheet
          title={t('WhatsApp alerts for {machine}', { machine })}
          when={t('When this machine stops for 2 minutes, and when it runs again. The worker can give the reason from the message itself.')}
          alerts={now}
          save={(form) => api.setMachineAlerts(factoryId, machineId, form)}
          onSaved={(next) => { setSaved(next); setOpen(false); }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/**
 * The same of the trucks a lidar monitor sees ("also, i need alert for truck entry"): the first row of its list of them,
 * on the Lidar monitoring page.
 */
export function TruckAlertsRow({ factoryId, boardId, monitor }: { factoryId: string; boardId: string; monitor: string }) {
  const { canWriteFactory } = useAuth();
  const { t } = useT();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: alerts } = useQuery({
    queryKey: truckAlertsQueryKey(factoryId, boardId),
    queryFn: ({ signal }) => api.truckAlerts(factoryId, boardId, { signal }),
    enabled: canWriteFactory,
    staleTime: 60_000,
  });
  if (!canWriteFactory || !alerts?.available) return null;
  const when = t('When a truck comes in. The message has a link to give its details.');
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-whatsapp-alerts={alerts.on ? 'on' : 'off'} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
        <MessageCircle className={cn('h-5 w-5 shrink-0', alerts.on ? 'text-emerald-600' : 'text-gray-400')} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-foreground">{t('WhatsApp alerts')}</span>
          <span className="block text-sm text-muted">{when}</span>
        </span>
        <span className="shrink-0 text-sm"><ToldWord alerts={alerts} /></span>
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
      </button>
      {open && (
        <WhatsAppAlertsSheet
          title={t('WhatsApp alerts for {machine}', { machine: monitor })}
          when={when}
          alerts={alerts}
          save={(form) => api.setTruckAlerts(factoryId, boardId, form)}
          onSaved={(next) => { queryClient.setQueryData(truckAlertsQueryKey(factoryId, boardId), next); setOpen(false); }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** On or off and, once on, who gets them: ticked, then saved together. `when`: what they are told of. */
export function WhatsAppAlertsSheet({ title, when, alerts, save: send, onSaved, onClose }: {
  title: string;
  when: string;
  alerts: WhatsAppAlerts;
  save: (form: AlertsForm) => Promise<WhatsAppAlerts>;
  onSaved: (alerts: WhatsAppAlerts) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [form, setForm] = useState<AlertsForm>(() => alertsFormOf(alerts));
  const save = useMutation({ mutationFn: () => send(form), onSuccess: onSaved });
  const { here, others, named } = workerGroups(alerts.workers);
  const list = (workers: AlertWorker[], heading: string | null) => workers.length > 0 && (
    <div>
      {heading && <p className="mb-2 text-xs font-medium text-muted">{heading}</p>}
      <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border">
        {workers.map((w) => (
          <WorkerTick key={w.worker_id} worker={w} chosen={form.workers.includes(w.worker_id)} disabled={save.isPending} onChange={(chosen) => setForm(withWorker(form, w.worker_id, chosen))} />
        ))}
      </div>
    </div>
  );
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-medium text-foreground">{t('Send WhatsApp alerts')}</p>
            <p className="mt-0.5 text-sm text-muted">{when}</p>
          </div>
          <div className="pt-1"><Switch checked={form.on} disabled={save.isPending} onChange={(on) => setForm({ ...form, on })} label={t('Send WhatsApp alerts')} /></div>
        </div>

        {form.on && (alerts.workers.length === 0 ? (
          <p className="text-sm text-muted">{t('No workers yet. Add them in the Team app first.')}</p>
        ) : (
          <div className="space-y-4" role="group" aria-label={t('Who gets them')}>
            <div>
              <p className="font-medium text-foreground">{t('Who gets them')}</p>
              <p className="mt-0.5 text-sm text-muted">{t('Each one gets them only during their own shift.')}</p>
            </div>
            {list(here, named ? t('Works on this machine') : null)}
            {list(others, named ? t('Other workers') : null)}
          </div>
        ))}

        {/* in view however long the list is: at the sheet's very bottom, over its padding (ui/sheet.tsx) */}
        <div
          className="sticky -bottom-[calc(1rem+env(safe-area-inset-bottom))] -mx-4 -mb-[calc(1rem+env(safe-area-inset-bottom))] border-t bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:rounded-b-2xl sm:px-6 sm:pb-3"
          data-sheet-foot
        >
          {save.isError && <p className="mb-2 text-sm text-red-600" role="alert">{t('Could not save. Try again.')}</p>}
          <div className="flex items-center justify-end gap-2">
            {nobodyChosen(form) && alerts.workers.length > 0 && <p className="mr-auto text-sm text-amber-700">{t('Choose at least one worker.')}</p>}
            <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>{t('Cancel')}</Button>
            <Button type="button" onClick={() => save.mutate()} disabled={save.isPending || nobodyChosen(form) || !alertsChanged(form, alerts)}>
              {save.isPending ? t('Saving…') : t('Save')}
            </Button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

/** One worker: a tick, their name, their shift and department. One with no number WhatsApp can dial cannot be ticked, and says why. */
function WorkerTick({ worker, chosen, disabled, onChange }: { worker: AlertWorker; chosen: boolean; disabled: boolean; onChange: (chosen: boolean) => void }) {
  const { t } = useT();
  const { shift } = worker;
  // one who was ticked before their number went can still be taken off
  const cannot = !worker.number_ok && !chosen;
  return (
    <label className={cn('flex min-h-12 items-center gap-3 px-3 py-2.5', cannot ? 'cursor-not-allowed bg-gray-50' : 'cursor-pointer hover:bg-gray-50')} data-alert-worker={worker.worker_id}>
      <input
        type="checkbox"
        className="h-5 w-5 shrink-0 accent-primary"
        checked={chosen}
        disabled={disabled || cannot}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm font-medium', cannot ? 'text-muted' : 'text-foreground')}>{worker.name}</span>
        {!worker.number_ok && <span className="block text-xs text-amber-700">{t('No mobile number WhatsApp can use')}</span>}
      </span>
      {(shift || worker.department) && (
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
          {worker.department}
          {shift && <ShiftSign byDay={shift.by_day} name={t(shift.name)} className="h-4 w-4" />}
        </span>
      )}
    </label>
  );
}
