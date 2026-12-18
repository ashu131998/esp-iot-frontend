'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { ALERTS_QUERY_KEY } from '@/lib/alerts-app/model';
import { reasonWords } from '@/lib/alerts-app/view';
import { alertsQueryKeys } from '@/lib/alerts-queries';
import { ApiError, api } from '@/lib/api';
import { useT } from '@/lib/i18n/context';
import { stopSummaryAllKey } from '@/lib/stop-summary';
import { cn } from '@/lib/utils';

export interface ReasonOption {
  /** What is sent when it is chosen (an alert's reply id, or a reason's code). */
  id: string;
  /** The reason in English, as the server names it (shown in the person's language). */
  label: string;
}

/**
 * Why a machine stopped: the reasons to pick from, then Submit. A stop's reason is given once, by anyone, and can
 * never be changed after (the owner, 2026-12-18: "give submit button, this reason cannot be changed later"), so
 * nothing is sent on a tap: the person picks, looks, and submits. The same on an alert's page, in the Stop
 * summary and on the dashboard's Alerts page.
 */
export function ReasonChoice({
  options,
  pending,
  onSubmit,
  className,
}: {
  options: ReasonOption[];
  /** The answer is being sent: nothing can be changed or sent again. */
  pending: boolean;
  onSubmit: (option: ReasonOption) => void;
  className?: string;
}) {
  const { t } = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = options.find((o) => o.id === picked) ?? null;
  return (
    <div className={className}>
      <div role="radiogroup" aria-label={t('Why did it stop?')} className="grid gap-2">
        {options.map((option) => {
          const on = option.id === picked;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={pending}
              onClick={() => setPicked(option.id)}
              className={cn(
                'flex h-12 w-full items-center gap-3 rounded-lg border px-4 text-left text-base font-medium transition-colors disabled:opacity-60',
                on ? 'border-primary bg-primary/5 text-foreground ring-1 ring-primary' : 'bg-card text-foreground hover:bg-slate-50',
              )}
            >
              <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full border-2', on ? 'border-primary' : 'border-gray-300')} aria-hidden="true">
                {on && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
              </span>
              <span className="min-w-0 truncate">{reasonWords(option.label, t)}</span>
            </button>
          );
        })}
      </div>
      <Button
        type="button"
        className="mt-4 h-12 w-full text-base"
        disabled={!chosen || pending}
        onClick={() => { if (chosen) onSubmit(chosen); }}
      >
        {pending ? t('Sending…') : t('Submit')}
      </Button>
      <p className="mt-2 text-center text-xs text-muted">{t('Check before you submit: the reason cannot be changed later.')}</p>
    </div>
  );
}

/** A stop the reason is asked for: what the sheet needs to name it. */
export interface ReasonStop {
  report_id: string;
  machine_id: string;
  machine_name: string | null;
}

/**
 * The reason for one stop, from a list of stops (the Stop summary, the dashboard's Alerts page): a sheet with the
 * factory's reasons and Submit. Given first somewhere else in the meantime (a worker's phone): it says so with
 * that reason, and nothing is changed.
 */
export function GiveReasonSheet({ factoryId, stop, when, onClose }: {
  factoryId: string;
  stop: ReasonStop;
  /** When it stopped and for how long, in words, under the title. */
  when?: string;
  onClose: () => void;
}) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const reasons = useQuery({
    queryKey: alertsQueryKeys.downtimeReasons(factoryId),
    queryFn: ({ signal }) => api.downtimeReasons(factoryId, { signal }),
    staleTime: Infinity,
  });
  /** Every list that shows this stop, or the alerts asking its reason, is asked for again. */
  const refreshStops = () => {
    void queryClient.invalidateQueries({ queryKey: stopSummaryAllKey(factoryId) });
    void queryClient.invalidateQueries({ queryKey: alertsQueryKeys.downtimeReports(factoryId) });
    void queryClient.invalidateQueries({ queryKey: alertsQueryKeys.stopFollowUpAll(factoryId) });
    void queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ['me-alert'] });
  };
  const give = useMutation({
    mutationFn: (option: ReasonOption) => api.setDowntimeReason(factoryId, stop.report_id, { reason_code: option.id }),
    onSuccess: () => {
      refreshStops();
      onClose();
    },
    onError: refreshStops,
  });
  const machine = stop.machine_name ?? stop.machine_id;
  const options: ReasonOption[] = (reasons.data?.reasons ?? []).map((r) => ({ id: r.code, label: r.title }));
  const given = alreadyGiven(give.error);

  return (
    <Sheet title={t('Why did {machine} stop?', { machine })} onClose={onClose}>
      {when && <p className="mb-4 text-sm text-muted">{when}</p>}
      {given !== null ? (
        <div className="space-y-4">
          <p className="text-sm text-foreground" role="status">
            {given
              ? t('Someone already gave this stop\'s reason: {reason}. It cannot be changed.', { reason: reasonWords(given, t) })
              : t('Someone already gave this stop\'s reason. It cannot be changed.')}
          </p>
          <Button type="button" variant="secondary" className="h-12 w-full text-base" onClick={onClose}>{t('Close')}</Button>
        </div>
      ) : reasons.isPending ? (
        <p className="py-6 text-center text-sm text-muted" role="status">{t('Loading…')}</p>
      ) : options.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t('Could not load the reasons. Try again.')}</p>
      ) : (
        <>
          <ReasonChoice options={options} pending={give.isPending} onSubmit={(option) => give.mutate(option)} />
          {give.isError && <p className="mt-2 text-center text-sm text-red-600" role="alert">{t('Could not save the reason. Try again.')}</p>}
        </>
      )}
    </Sheet>
  );
}

/**
 * The reason a stop already has, from the server's refusal to change it (HTTP 409): its English name, '' when the
 * refusal does not say, null for any other outcome.
 */
export function alreadyGiven(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const report = (error.body as { report?: { reason_label?: unknown } } | null)?.report;
  return typeof report?.reason_label === 'string' ? report.reason_label : '';
}
