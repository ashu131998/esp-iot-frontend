'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ApiError, api } from '@/lib/api';
import { attendanceKeys, presenceWindow, remindMinutes, retryAttendance, type PresenceChecks } from '@/lib/attendance';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * A factory's presence punches (the owner, 2026-12-24: "keep it configurable from superadmin dashboard"; then "as
 * easy as possible"): on for every factory by default, a quarter of an hour for each, wherever its terminals know
 * them. Here our super admin changes the minutes a worker gets, chooses a WhatsApp reminder 15, 20 or 30 minutes
 * ahead of each (the owner, 2026-12-24: "window starts at the time of 15/20/30, and you have till (punchtime + Minutes
 * a worker gets for each) to punch"), or switches the factory off; other staff read it. How many a shift each worker is
 * asked for is the factory's own to set (Team app → a worker's page → Manage → Presence punches in a shift), once to
 * eight times.
 *
 * Staff only (English). Nothing is drawn for a factory whose Team app is off.
 */
export function PresenceCard({ factoryId }: { factoryId: string }) {
  const query = useQuery({
    queryKey: attendanceKeys.checks(factoryId),
    queryFn: ({ signal }) => api.attendanceChecks(factoryId, { signal }),
    retry: retryAttendance,
  });
  const data = query.data;
  // the Team app is off for this factory (404): presence punches are not this factory's yet
  if (query.error instanceof ApiError && query.error.status === 404) return null;
  if (!data) {
    return (
      <Card>
        <CardHeader title="Presence punches" />
        <p className="text-sm text-muted" role={query.isError ? 'alert' : undefined}>{query.isError ? 'Could not load them.' : 'Loading…'}</p>
      </Card>
    );
  }
  // a form of its own, made anew whenever the server holds something else: what is shown as chosen is what is kept
  return <PresenceForm key={`${data.minutes}-${remindMinutes(data)}`} factoryId={factoryId} data={data} />;
}

function PresenceForm({ factoryId, data }: { factoryId: string; data: PresenceChecks }) {
  const { isSuperAdmin: owner } = useAuth();
  const queryClient = useQueryClient();
  const [minutes, setMinutes] = useState(data.minutes);
  const [remind, setRemind] = useState(remindMinutes(data));
  const save = useMutation({
    mutationFn: () => api.attendanceSetChecks(factoryId, { minutes, remind_min: minutes > 0 ? remind : 0 }),
    onSuccess: (saved) => {
      queryClient.setQueryData(attendanceKeys.checks(factoryId), saved);
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all(factoryId) });
    },
  });
  const dirty = minutes !== data.minutes || (minutes > 0 && remind !== remindMinutes(data));
  const remindChoices = data.remind_choices ?? [0, 15, 20, 30];
  const example = presenceWindow(remind, minutes);
  const choice = (chosen: boolean) => cn(
    'inline-flex h-10 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    chosen ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
  );
  return (
    <Card>
      <CardHeader
        title="Presence punches"
        description="On for every factory unless switched off here: a worker who is in is asked to touch the attendance terminal, to show they are present: once, in the middle of their shift, unless the factory sets more for them in the Team app (up to eight times, spread evenly). One they miss or make late is shown in the Team app with a penalty, counted from when it was due until they touch the terminal again; hours never change."
        action={<PresenceState data={data} />}
      />
      <div className="space-y-4" data-presence-card={data.minutes}>
        <div>
          <p className="mb-2 text-sm font-medium text-foreground">Minutes a worker gets for each</p>
          <div role="group" aria-label="Minutes a worker gets for each" className="flex flex-wrap gap-2">
            {[0, ...data.minutes_choices].map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={one === minutes}
                data-presence-minutes={one}
                disabled={!owner}
                className={choice(one === minutes)}
                onClick={() => setMinutes(one)}
              >
                {one === 0 ? 'Off' : one === data.default_minutes ? `${one} min (default)` : `${one} min`}
              </button>
            ))}
          </div>
          {data.minutes > 0 && data.refusal && <p className="mt-2 text-sm text-amber-700" data-presence-refusal>{data.refusal}</p>}
        </div>

        {minutes > 0 && (
          <div data-presence-remind={remind}>
            <p className="mb-2 text-sm font-medium text-foreground">WhatsApp reminder</p>
            <div role="group" aria-label="WhatsApp reminder" className="flex flex-wrap gap-2">
              {remindChoices.map((one) => (
                <button
                  key={one}
                  type="button"
                  aria-pressed={one === remind}
                  data-presence-remind-choice={one}
                  disabled={!owner}
                  className={choice(one === remind)}
                  onClick={() => setRemind(one)}
                >
                  {one === 0 ? 'Off' : `${one} min before`}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted" data-presence-window>
              {remind > 0
                ? `The punch opens when the reminder goes. For one due at ${example.due}: the message at ${example.opens}, and a touch from ${example.opens} to ${example.closes} counts.`
                : `No message. For one due at ${example.due}, a touch from ${example.opens} to ${example.closes} counts.`}
              {data.late_ready === true && ` After ${example.closes} it still counts, late, with a penalty from ${example.due}.`}
            </p>
            {data.late_ready === false && data.terminals.length > 0 && (
              <p className="mt-1 text-sm text-amber-700" data-presence-late-waiting>
                After {example.closes} a touch is an exit until every terminal runs firmware 2.11.2; from then on it still counts, late, with a penalty.
              </p>
            )}
            {remind > 0 && (
              <p className="mt-1 text-sm text-muted">
                Needs the template <code>{data.whatsapp.template}</code> approved in the WhatsApp account. Each message is paid for.
                {!data.whatsapp.available && ' WhatsApp is not set up on this server, so nothing can be sent from it.'}
              </p>
            )}
            {remind > 0 && data.remind_ready === false && data.terminals.length > 0 && (
              <p className="mt-1 text-sm text-amber-700" data-presence-remind-waiting>
                Waits for every terminal to run firmware 2.11.1: until then a punch opens two minutes early and no reminder goes.
              </p>
            )}
          </div>
        )}

        {minutes > 0 && data.counts_ready === false && data.terminals.length > 0 && (
          <p className="text-sm text-amber-700" data-presence-counts-waiting>
            Until every terminal runs firmware 2.11.3, a worker is asked only as often as comes to whole hours, three at the least: up to thrice in a
            12-hour shift. More, set for a worker, starts by itself with the update.
          </p>
        )}

        {minutes > 0 && data.hours_ready === false && data.counts_ready !== false && data.terminals.length > 0 && (
          <p className="text-sm text-amber-700" data-presence-hours-waiting>
            Until every terminal runs firmware 2.11.5, a worker with working hours of their own is asked over the whole shift.
          </p>
        )}

        {data.terminals.length > 0 && (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border text-sm">
            {data.terminals.map((one) => (
              <li key={one.board_id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2" data-presence-terminal={one.board_id}>
                <span className="font-medium text-foreground">{one.board_id}</span>
                <span className={cn(one.knows && (one.opens_early || remindMinutes(data) === 0) ? 'text-muted' : 'text-amber-700')}>
                  {one.fw ?? 'firmware not known'}
                  {!one.knows && ': needs 2.11.0 or later'}
                  {one.knows && remindMinutes(data) > 0 && one.opens_early === false && ': needs 2.11.1 for the reminder'}
                  {one.knows && data.minutes > 0 && (one.in_step ? ' · has the setting' : ' · waiting for the setting')}
                </span>
              </li>
            ))}
          </ul>
        )}

        {data.last && (
          <p className="text-sm text-muted" data-presence-last>
            Last message, for {formatDateTime(data.last.due_at)}: {data.last.sent} sent, {data.last.failed} not sent.
            {data.last.failed > 0 && data.last.error && <span className="block break-words text-xs text-amber-700">{data.last.error}</span>}
          </p>
        )}

        {save.isError && <p className="text-sm text-red-600" role="alert">{(save.error as Error).message}</p>}
        {owner ? (
          <Button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        ) : (
          <p className="text-sm text-muted">Only the super admin changes this.</p>
        )}
      </div>
    </Card>
  );
}

/** Where the factory's presence punches stand, in a few words. */
function PresenceState({ data }: { data: PresenceChecks }) {
  const state = data.minutes === 0 ? 'off' : data.live ? 'live' : 'waiting';
  const look = { live: 'bg-emerald-50 text-emerald-700', waiting: 'bg-amber-50 text-amber-800', off: 'bg-gray-100 text-muted' }[state];
  const words = { live: 'At work', waiting: 'On, not at the terminal yet', off: 'Switched off' }[state];
  return <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', look)} data-presence-state={state}>{words}</span>;
}
