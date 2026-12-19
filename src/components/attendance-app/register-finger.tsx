'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, Fingerprint } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { ApiError, api } from '@/lib/api';
import {
  REQUEST_POLL_MS, attendanceKeys, canCancel, refusalOf, registrationPhase, type RegistrationPhase, type RegistrationRefusal,
  type TeamWorker, type TerminalRequest,
} from '@/lib/attendance';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

/** Who a finger is registered for: what the sheet needs of the worker. */
export type RegisterFor = Pick<TeamWorker, 'worker_id' | 'name' | 'consent'>;

/**
 * Registering a worker's finger, in a sheet, with the terminal's progress as it happens:
 *
 *   before     the worker's consent (asked once, recorded with who confirmed it), then Start
 *   sending    "Sending to the terminal"; an offline terminal is said at once and nothing is kept for later
 *   touch      "Put the finger on the sensor. The ring breathes purple"
 *   reading    "Reading 2 of 6 taken. Lift the finger and touch again"
 *   saved      or why it did not work, in plain words (lib/attendance.ts registrationPhase)
 *
 * The app asks the server where the registration stands every 2 seconds (no sockets here). Cancel stops it on the
 * terminal. The fingerprint itself never leaves the terminal's sensor.
 */
export function RegisterFingerSheet({ worker, onClose }: { worker: RegisterFor; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t } = useT();
  const queryClient = useQueryClient();
  const [agreed, setAgreed] = useState(Boolean(worker.consent));
  const [started, setStarted] = useState<{ request: TerminalRequest; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const start = useMutation({
    mutationFn: () => api.attendanceRegisterFinger(factoryId, worker.worker_id, worker.consent ? {} : { consent: true }),
    onSuccess: ({ request }) => {
      setStarted({ request, at: Date.now() });
      setNow(Date.now());
    },
  });
  const requestId = started?.request.request_id ?? '';
  const poll = useQuery({
    queryKey: attendanceKeys.request(factoryId, requestId),
    queryFn: ({ signal }) => api.attendanceRequest(factoryId, requestId, { signal }),
    enabled: Boolean(started),
    refetchInterval: (q) => (q.state.data?.request.ended ? false : REQUEST_POLL_MS),
    refetchIntervalInBackground: true,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const request = poll.data?.request ?? started?.request ?? null;
  const ended = Boolean(request?.ended);

  // The seconds since the command went, for "the terminal did not answer": counted while it is still awaited.
  useEffect(() => {
    if (!started || ended) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [started, ended]);

  // Saved, failed or cancelled: the workers' fingers (and what the terminal holds) are read again.
  useEffect(() => {
    if (ended) void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
  }, [ended, queryClient, factoryId]);

  const cancel = useMutation({ mutationFn: () => api.attendanceCancelRequest(factoryId, requestId) });
  const phase = request && started ? registrationPhase(request, now - started.at) : null;

  return (
    <Sheet title={t('Register a finger: {name}', { name: worker.name })} onClose={onClose}>
      {phase ? (
        <RegistrationProgress
          phase={phase}
          cancelling={cancel.isPending}
          cancelFailed={cancel.isError}
          onCancel={() => cancel.mutate()}
          onClose={onClose}
          onAgain={() => {
            cancel.reset();
            setStarted(null);
            start.mutate();
          }}
        />
      ) : (
        <RegistrationStart
          needsConsent={!worker.consent}
          agreed={agreed}
          onAgree={setAgreed}
          pending={start.isPending}
          refusal={refusalOf(start.error)}
          refusalMessage={start.error instanceof ApiError ? start.error.message : null}
          onStart={() => start.mutate()}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}

/** Why a registration could not start, in plain words. */
function RefusalWords({ refusal, message }: { refusal: RegistrationRefusal | 'other'; message: string | null }) {
  const { t } = useT();
  switch (refusal) {
    case 'terminal_offline':
      return <>{t('The terminal is offline. Check its power and its WiFi, then try again.')}</>;
    case 'terminal_busy':
      return <>{t('The terminal is busy with another registration. Try again in a minute.')}</>;
    case 'no_free_place':
      return <>{t('The terminal is full: it has no place for another worker.')}</>;
    case 'consent_missing':
      return <>{t('The worker\'s consent is needed before a finger is registered.')}</>;
    case 'no_terminal':
      return <>{t('This factory has no attendance terminal yet.')}</>;
    case 'worker_left':
      return <>{t('This worker no longer works here.')}</>;
    case 'both_fingers':
      return <>{t('Both of this worker\'s fingers are registered already.')}</>;
    case 'subscription_ended':
      // the server's own words say when it ended and whom to write to
      return <>{message ?? t('Could not start the registration. Try again.')}</>;
    default:
      return <>{t('Could not start the registration. Try again.')}</>;
  }
}

/** Before it starts: the worker's consent when it is not on record yet, then Start; or why it could not start. */
export function RegistrationStart({ needsConsent, agreed, onAgree, pending, refusal, refusalMessage, onStart, onClose }: {
  needsConsent: boolean;
  agreed: boolean;
  onAgree: (agreed: boolean) => void;
  pending: boolean;
  refusal: RegistrationRefusal | 'other' | null;
  refusalMessage: string | null;
  onStart: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {t('Take the worker to the terminal. They will touch the sensor a few times; the app shows each step.')}
      </p>
      {needsConsent && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm text-foreground">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={agreed} onChange={(e) => onAgree(e.target.checked)} />
          <span>
            {t('The worker agrees to their fingerprint being registered')}
            <span className="mt-1 block text-xs text-muted">{t('The fingerprint stays inside the terminal\'s sensor. FloorBeat only keeps the times of their entries and exits.')}</span>
          </span>
        </label>
      )}
      {refusal && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" data-refusal={refusal}>
          <RefusalWords refusal={refusal} message={refusalMessage} />
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" className="h-12 flex-1 text-base" disabled={pending || (needsConsent && !agreed)} onClick={onStart}>
          {pending ? t('Sending to the terminal…') : refusal ? t('Try again') : t('Start')}
        </Button>
        <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </div>
  );
}

/** Why a registration failed, in plain words; "exists" names the worker who owns that finger. */
function FailureWords({ phase }: { phase: Extract<RegistrationPhase, { kind: 'failed' }> }) {
  const { t } = useT();
  switch (phase.why) {
    case 'no_finger':
      return <>{t('No finger came. Nothing was saved.')}</>;
    case 'unclear':
      return <>{t('The readings were not clear. Wipe the finger and the sensor, then try again.')}</>;
    case 'exists':
      return <>{phase.owner
        ? t('This finger is already registered for {name}.', { name: phase.owner })
        : t('This finger is already registered for another worker.')}</>;
    case 'busy':
      return <>{t('The terminal is busy with another registration. Try again in a minute.')}</>;
    case 'no_answer':
      return <>{t('The terminal did not answer.')}</>;
    case 'clock':
      return <>{t('The terminal has not got the time yet. Wait until it is online, then try again.')}</>;
    case 'sensor':
      return <>{t('The fingerprint sensor is not answering.')}</>;
    default:
      return <>{t('It did not work. Try again.')}</>;
  }
}

/** While it runs and when it ends: each step as the terminal reports it, then Saved or why not. */
export function RegistrationProgress({ phase, cancelling, cancelFailed, onCancel, onClose, onAgain }: {
  phase: RegistrationPhase;
  cancelling: boolean;
  cancelFailed: boolean;
  onCancel: () => void;
  onClose: () => void;
  onAgain: () => void;
}) {
  const { t } = useT();
  const running = canCancel(phase);
  const good = phase.kind === 'saved';
  const bad = phase.kind === 'failed' || phase.kind === 'silent';
  let title: string;
  let detail: React.ReactNode = null;
  switch (phase.kind) {
    case 'sending':
      title = t('Sending to the terminal');
      break;
    case 'silent':
      title = t('The terminal did not answer.');
      detail = t('Check that it is switched on and connected, then try again.');
      break;
    case 'touch':
      title = t('Put the finger on the sensor');
      detail = t('The ring breathes purple.');
      break;
    case 'reading':
      title = phase.of
        ? t('Reading {step} of {of} taken', { step: phase.step, of: phase.of })
        : t('Reading {step} taken', { step: phase.step });
      detail = t('Lift the finger and touch again.');
      break;
    case 'saved':
      title = t('Saved');
      detail = t('The finger is registered. The worker can punch with it now.');
      break;
    case 'cancelled':
      title = t('Cancelled');
      detail = t('Nothing was saved.');
      break;
    default:
      title = t('Not registered');
      detail = <FailureWords phase={phase} />;
  }
  return (
    <div className="space-y-5" data-phase={phase.kind}>
      <div className="flex flex-col items-center gap-3 py-4 text-center" role="status" aria-live="polite">
        {good ? (
          <CheckCircle2 className="h-14 w-14 text-emerald-500" aria-hidden="true" />
        ) : bad ? (
          <CircleAlert className="h-14 w-14 text-red-500" aria-hidden="true" />
        ) : (
          <Fingerprint className={cn('h-14 w-14', phase.kind === 'cancelled' ? 'text-gray-400' : 'animate-pulse text-violet-500')} aria-hidden="true" />
        )}
        <p className="text-lg font-semibold text-foreground">{title}</p>
        {detail && <p className="text-sm text-muted">{detail}</p>}
        {phase.kind === 'reading' && phase.of ? (
          <div className="flex gap-1.5" aria-hidden="true">
            {Array.from({ length: phase.of }, (_, i) => (
              <span key={i} className={cn('h-2 w-6 rounded-full', i < phase.step ? 'bg-violet-500' : 'bg-slate-200')} />
            ))}
          </div>
        ) : null}
      </div>
      {cancelFailed && running && (
        <p className="text-center text-sm text-red-600" role="alert">{t('Could not reach the terminal to cancel. It stops by itself if no finger comes.')}</p>
      )}
      {running ? (
        // Still awaited on the terminal: it can be told to stop. One that said nothing can also just be left
        // (the server gives it up by itself a little later, and the terminal ignores a command that comes late).
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="h-12 flex-1 text-base" disabled={cancelling} onClick={onCancel}>
            {cancelling ? t('Cancelling…') : t('Cancel')}
          </Button>
          {phase.kind === 'silent' && <Button type="button" variant="ghost" className="h-12 border" onClick={onClose}>{t('Close')}</Button>}
        </div>
      ) : (
        <div className="flex gap-2">
          {!good && <Button type="button" className="h-12 flex-1 text-base" onClick={onAgain}>{t('Try again')}</Button>}
          <Button type="button" variant={good ? 'primary' : 'secondary'} className="h-12 flex-1 text-base" onClick={onClose}>{good ? t('Done') : t('Close')}</Button>
        </div>
      )}
    </div>
  );
}
