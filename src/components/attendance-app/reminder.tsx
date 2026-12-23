'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BellRing, ChevronRight } from 'lucide-react';
import { useState } from 'react';

import { failureWords } from '@/components/attendance-app/parts';
import { useTeam } from '@/components/attendance-app/team-context';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { attendanceKeys, reminderOn, reminderReach, reminderWaits, type PunchReminder, type ReminderLanguage } from '@/lib/attendance';
import { formatDateTime, formatInt } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { LOCALE_NAMES } from '@/lib/i18n/locale';
import { cn } from '@/lib/utils';

/**
 * The reminder to punch (the owner, 2026-12-24: "i need to send remider to each worker 15/20 or maybe 30 min
 * before to punch"): each worker of a shift gets a WhatsApp message a little before it starts. Here an admin
 * switches it on: how long before (15, 20 or 30 minutes) and in which language (lib/attendance.ts PunchReminder;
 * the sending is the server's: query-api attendance-reminder.js). Off until somebody does.
 */

/** How long before a shift, in words: "Off", "15 min before". */
function useWaitWords(): (minutes: number) => string {
  const { t, locale } = useT();
  return (minutes) => (minutes > 0 ? t('{count} min before', { count: formatInt(minutes, locale) }) : t('Off'));
}

/** The reminder on one quiet line at the end of Workers, for the factory's admins: what it is set to; a tap changes it. */
export function ReminderLine({ reminder, onOpen }: { reminder: PunchReminder; onOpen: () => void }) {
  const { t } = useT();
  const wait = useWaitWords();
  const on = reminderOn(reminder);
  return (
    <button
      type="button"
      className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left text-sm shadow-sm ring-1 ring-gray-100 hover:bg-gray-50"
      data-reminder={on ? 'on' : 'off'}
      onClick={onOpen}
    >
      <BellRing className={cn('h-4 w-4 shrink-0', on ? 'text-emerald-600' : 'text-gray-400')} aria-hidden="true" />
      <span className="min-w-0 flex-1 text-muted">{t('Reminder to punch')}</span>
      <span className={cn('shrink-0 font-medium', on ? 'text-foreground' : 'text-muted')}>{wait(reminder.minutes)}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </button>
  );
}

/**
 * Setting it: how long before each shift (one tap: Off, 15, 20, 30 minutes), then the message's language. Under
 * them, in one sentence, whom it reaches (a worker with no mobile number gets nothing), how the last one went,
 * and, on a server with no WhatsApp, that nothing can be sent from it.
 */
export function ReminderSheet({ reminder, onClose }: { reminder: PunchReminder; onClose: () => void }) {
  const { factoryId } = useTeam();
  const { t, tn, locale } = useT();
  const wait = useWaitWords();
  const queryClient = useQueryClient();
  const [minutes, setMinutes] = useState(reminder.minutes);
  const [language, setLanguage] = useState<ReminderLanguage>(reminder.language);
  const save = useMutation({
    mutationFn: () => api.attendanceSetReminder(factoryId, { minutes, language }),
    onSuccess: (saved) => {
      queryClient.setQueryData(attendanceKeys.reminder(factoryId), saved);
      onClose();
    },
  });
  const choice = (chosen: boolean) => cn(
    'inline-flex h-11 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors',
    chosen ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
  );
  const reach = reminderReach(reminder.reach);
  const last = reminder.last;
  return (
    <Sheet title={t('Reminder to punch')} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-sm text-muted">{t('Each worker gets a WhatsApp message before their shift starts, to remind them to punch in at the gate.')}</p>

        <div role="group" aria-label={t('Reminder to punch')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {reminderWaits(reminder).map((one) => (
            <button key={one} type="button" aria-pressed={one === minutes} data-reminder-wait={one} className={choice(one === minutes)} onClick={() => setMinutes(one)}>
              {wait(one)}
            </button>
          ))}
        </div>

        {minutes > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">{t('Language of the message')}</p>
            <div role="group" aria-label={t('Language of the message')} className="flex flex-wrap gap-2">
              {reminder.choices.languages.map((one) => (
                <button key={one} type="button" aria-pressed={one === language} data-reminder-language={one} className={choice(one === language)} onClick={() => setLanguage(one)}>
                  {LOCALE_NAMES[one]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5 text-sm text-muted" data-reminder-notes>
          <p data-reminder-reach={reach.kind}>
            {reach.kind === 'nobody'
              ? t('No worker is on a shift yet, so nobody would get it.')
              : reach.kind === 'all'
                ? tn(reach.count, '{count} worker gets it.', '{count} workers get it.')
                : t('{reachable} of {count} workers on a shift have a mobile number. The others get nothing until theirs is added.', {
                  reachable: formatInt(reach.reachable, locale), count: formatInt(reach.count, locale),
                })}
          </p>
          {last && (
            <p data-reminder-last>
              {t('For the shift of {time}: {sent} sent, {failed} not sent.', {
                time: formatDateTime(last.shift_start, locale), sent: formatInt(last.sent, locale), failed: formatInt(last.failed, locale),
              })}
              {last.failed > 0 && last.error && <span className="block break-words text-xs text-amber-700">{last.error}</span>}
            </p>
          )}
          {!reminder.available && (
            <p className="text-amber-700" data-reminder-unavailable>{t('WhatsApp is not set up on this server, so nothing can be sent from it.')}</p>
          )}
        </div>

        {save.isError && <p className="text-sm text-red-600" role="alert">{failureWords(save.error, t('Could not save it. Try again.'))}</p>}
        <div className="flex gap-2">
          <Button type="button" className="h-12 flex-1 text-base" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? t('Saving…') : t('Save')}
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={onClose}>{t('Cancel')}</Button>
        </div>
      </div>
    </Sheet>
  );
}
