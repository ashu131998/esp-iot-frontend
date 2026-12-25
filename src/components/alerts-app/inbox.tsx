'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BellOff, ChevronRight, CircleHelp } from 'lucide-react';

import { PushPrompt } from '@/components/alerts-app/push-prompt';
import { usePushSwitch } from '@/components/alerts-app/use-push-switch';
import { InboxSkeleton } from '@/components/alerts-app/skeletons';
import { AppLink } from '@/components/ui/app-link';
import { Button } from '@/components/ui/button';
import { ListGroup, SummaryCard, TONE_DOT } from '@/components/ui/simple';
import { alertsApi } from '@/lib/alerts-app/api';
import { ALERTS_QUERY_KEY, asksQuestion, dayKeyOf, dayLabel, factoriesIn, groupAlerts, severityTone, whereLabel } from '@/lib/alerts-app/model';
import { alertWords } from '@/lib/alerts-app/view';
import { useAppHref, useInboxPlant, useMyAlerts } from '@/lib/alerts-app/queries';
import type { MyAlert } from '@/lib/alerts-app/types';
import { dayKeyToDate, formatDayMonth, formatTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/locale';
import { useComputerScreen } from '@/lib/use-wide-screen';
import { cn } from '@/lib/utils';

/**
 * The inbox: how many are new, the open questions first, then every alert by day. On a computer (the owner,
 * 2026-12-25: "alert and stock app should also be made similar to dashboard and teams on desktop") each list is a
 * table: the alert, its machine, its time.
 */
export function AlertsInbox() {
  const { t, tn, locale } = useT();
  const href = useAppHref();
  const queryClient = useQueryClient();
  const alerts = useMyAlerts();
  const plant = useInboxPlant();
  const push = usePushSwitch();
  const computer = useComputerScreen();
  const readAll = useMutation({
    mutationFn: () => alertsApi.markAllRead(plant),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY }),
  });

  if (alerts.isPending) return <InboxSkeleton />;
  if (alerts.isError) {
    return (
      <div className="rounded-2xl bg-white px-5 py-8 text-center shadow-sm ring-1 ring-gray-100">
        <p className="font-medium text-foreground">{t('Could not load your alerts.')}</p>
        <Button variant="secondary" className="mt-4" onClick={() => alerts.refetch()}>{t('Try again')}</Button>
      </div>
    );
  }

  const { items } = alerts.data;
  const unread = alerts.data.unread_here ?? alerts.data.unread;
  const groups = groupAlerts(items);
  const many = factoriesIn(items) > 1;
  const now = new Date();
  /** A day by its name: Today, Yesterday, else its date ("7 Dec"). */
  const dayWords = (key: string, at: Date) => {
    const label = dayLabel(key, at);
    return label === 'Today' ? t('Today') : label === 'Yesterday' ? t('Yesterday') : formatDayMonth(dayKeyToDate(key), locale);
  };

  return (
    <div className="space-y-5">
      <PushPrompt state={push.state} busy={push.busy} failed={push.note === 'enable-failed'} onEnable={push.enable} installHref={href('/install')} />

      {unread > 0 ? (
        <SummaryCard tone="bad" badge={unread} title={tn(unread, '{count} new alert', '{count} new alerts')} subtitle={t('Tap an alert to read it.')} />
      ) : (
        <SummaryCard tone="good" title={t('All caught up')} subtitle={push.state === 'on' ? t('New alerts show here and ring your phone.') : t('New alerts show here.')} />
      )}

      {unread > 0 && (
        <div className="-mt-2 flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => readAll.mutate()} disabled={readAll.isPending}>
            {t('Mark all as read')}
          </Button>
        </div>
      )}

      {items.length === 0 && (
        <div className="rounded-2xl bg-white px-5 py-10 text-center shadow-sm ring-1 ring-gray-100">
          <BellOff className="mx-auto h-8 w-8 text-gray-300" aria-hidden="true" />
          <p className="mt-3 font-medium text-foreground">{t('No alerts yet')}</p>
          <p className="mt-1 text-sm text-muted">{t('When a machine stops or a shift starts, you will see it here.')}</p>
        </div>
      )}

      {groups.needsAnswer.length > 0 && (
        <ListGroup title={t('Needs your answer')} count={groups.needsAnswer.length}>
          {/* questions from any day: each says its day too (the owner, 2026-12-21: "i need date also, not just time") */}
          {computer && <AlertTableHead />}
          {groups.needsAnswer.map((a) => {
            const props = { alert: a, href: href(`/alerts/${encodeURIComponent(a.notification_id)}`), many, locale, day: dayWords(dayKeyOf(a.created_at), now) };
            return computer ? <AlertTableRow key={a.notification_id} {...props} /> : <AlertRow key={a.notification_id} {...props} />;
          })}
        </ListGroup>
      )}

      {groups.days.map((day) => {
        const title = dayWords(day.key, now);
        return (
          <ListGroup key={day.key} title={title} count={day.items.length}>
            {computer && <AlertTableHead />}
            {day.items.map((a) => {
              const props = { alert: a, href: href(`/alerts/${encodeURIComponent(a.notification_id)}`), many, locale };
              return computer ? <AlertTableRow key={a.notification_id} {...props} /> : <AlertRow key={a.notification_id} {...props} />;
            })}
          </ListGroup>
        );
      })}
    </div>
  );
}

/**
 * One alert: its colour, its title (bold while unread), where it is from, when (with its `day` where the list is not by
 * day: "7 Dec, 06:51 PM"); a question mark while it waits for an answer.
 */
function AlertRow({ alert, href, many, locale, day }: { alert: MyAlert; href: string; many: boolean; locale: Locale; day?: string }) {
  const tr = useT();
  const { t } = tr;
  const unread = !alert.read_at;
  const where = whereLabel(alert, many);
  const { title } = alertWords(alert, tr);
  return (
    <AppLink
      href={href}
      // A tap shows the alert's skeleton on the same frame (shell.tsx), then the alert, from the inbox's own copy
      // of it at once and checked with the server (alert-detail.tsx). Nothing is fetched ahead.
      className={cn('flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 active:bg-gray-100', unread && 'bg-orange-50/50')}
    >
      <span className={cn('mt-2 h-2.5 w-2.5 shrink-0 self-start rounded-full', TONE_DOT[severityTone(alert)])} />
      <div className="min-w-0 flex-1">
        {/* The whole title, on two lines if it needs them: a phone must never cut "Loom 3 is DOWN" short. */}
        <p className={cn('line-clamp-2 leading-snug text-foreground', unread ? 'font-semibold' : 'font-medium')}>
          {unread && <span className="sr-only">{t('Unread')}: </span>}
          {title}
        </p>
        <p className="mt-0.5 truncate text-sm text-muted">
          <span className="tabular-nums">{day ? `${day}, ` : ''}{formatTime(alert.created_at, locale)}</span>
          {where && <span> · {where}</span>}
        </p>
      </div>
      {asksQuestion(alert) && <CircleHelp className="h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />}
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </AppLink>
  );
}

/** The columns of the inbox's tables on a computer: the alert, its machine, its time, a mark for a question. */
const TABLE_COLUMNS = 'grid grid-cols-[minmax(0,1fr)_minmax(0,16rem)_10rem_2.25rem] items-center gap-4';

function AlertTableHead() {
  const { t } = useT();
  return (
    <div className={cn(TABLE_COLUMNS, 'px-5 py-2.5 text-xs font-medium text-muted')} aria-hidden="true" data-alert-table-head>
      <span className="pl-[22px]">{t('Alert')}</span>
      <span>{t('Machine')}</span>
      <span>{t('Time')}</span>
      <span />
    </div>
  );
}

/** One alert as a line of the table: the whole line opens it, as a row does on a phone. */
function AlertTableRow({ alert, href, many, locale, day }: { alert: MyAlert; href: string; many: boolean; locale: Locale; day?: string }) {
  const tr = useT();
  const { t } = tr;
  const unread = !alert.read_at;
  const where = whereLabel(alert, many);
  const { title } = alertWords(alert, tr);
  return (
    <AppLink
      href={href}
      className={cn(TABLE_COLUMNS, 'px-5 py-3 text-sm transition-colors hover:bg-gray-50 active:bg-gray-100', unread && 'bg-orange-50/50')}
      data-alert-table-row={alert.notification_id}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[severityTone(alert)])} />
        <span className={cn('line-clamp-2 leading-snug text-foreground', unread ? 'font-semibold' : 'font-medium')}>
          {unread && <span className="sr-only">{t('Unread')}: </span>}
          {title}
        </span>
      </span>
      <span className="truncate text-muted">{where || '—'}</span>
      <span className="whitespace-nowrap tabular-nums text-muted">{day ? `${day}, ` : ''}{formatTime(alert.created_at, locale)}</span>
      <span className="flex justify-end">
        {asksQuestion(alert) ? <CircleHelp className="h-5 w-5 text-amber-500" aria-label={t('Needs your answer')} /> : <ChevronRight className="h-4 w-4 text-gray-300" aria-hidden="true" />}
      </span>
    </AppLink>
  );
}
