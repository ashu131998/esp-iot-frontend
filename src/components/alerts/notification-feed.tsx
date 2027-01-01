'use client';

import { useQuery } from '@tanstack/react-query';

import { ListEmpty, ListGroup, ListRow, SummaryCard } from '@/components/ui/simple';
import { NOTIFICATIONS_LIMIT, alertsQueryKeys } from '@/lib/alerts-queries';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/locale';
import type { Translate } from '@/lib/i18n/translate';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { useRefetchInterval } from '@/lib/refresh-context';
import type { NotificationItem } from '@/lib/types';

const REFRESH_MS = 30_000;

const TYPE_LABEL: Record<string, string> = {
  shift_reminder: 'Shift reminder',
  machine_down: 'Machine stopped',
  owner_machine_down: 'Owner · machine stopped',
  machine_up_config: 'Machine running again',
  whatsapp_machine_stopped: 'WhatsApp · machine stopped',
  whatsapp_machine_running: 'WhatsApp · machine running again',
  whatsapp_truck_entry: 'WhatsApp · truck entry',
  whatsapp_worker_added: 'WhatsApp · worker added',
  owner_machine_up: 'Owner · machine running',
  downtime_reason_reply: 'Reason from worker',
  config_selection_reply: 'Config from worker',
  test: 'Test message',
  test_push: 'Test push',
  board_offline: 'Machines stopped reporting (email)',
  board_online: 'Machines reporting again (email)',
  board_power_cut: 'Machines lost power (email)',
};

function rowTitle(n: NotificationItem, t: Translate) {
  const label = TYPE_LABEL[n.type];
  return label ? t(label) : n.type.replace(/_/g, ' ');
}

function rowDetail(n: NotificationItem, t: Translate, locale: Locale) {
  const who = [n.recipient_name, n.phone].filter(Boolean).join(' · ');
  const when = formatDateTime(n.created_at, locale);
  const from = typeof n.payload?.from_email === 'string' ? n.payload.from_email : null;
  const resendId = typeof n.payload?.email_id === 'string' ? n.payload.email_id : null;
  const bits = [
    who,
    from ? t('from {email}', { email: from }) : null,
    n.machine_id,
    when,
    n.status === 'sent' && n.channel === 'email' ? t('accepted by Resend (check spam if missing)') : null,
    resendId ? `id ${resendId.slice(0, 8)}…` : null,
    n.status === 'simulated' ? t('simulated') : null,
    n.status === 'failed' && n.error ? t('Error: {error}', { error: n.error }) : null,
  ].filter(Boolean);
  const msg = n.message?.trim();
  return msg ? `${msg.slice(0, 120)}${msg.length > 120 ? '…' : ''} · ${bits.join(' · ')}` : bits.join(' · ');
}

export function NotificationFeed({ factoryId }: { factoryId: string }) {
  const { t, locale } = useT();
  const refetchInterval = useRefetchInterval(REFRESH_MS);
  const { data, isLoading } = useQuery({
    queryKey: alertsQueryKeys.notifications(factoryId),
    queryFn: ({ signal }) => api.notifications(factoryId, { limit: NOTIFICATIONS_LIMIT }, { signal }),
    refetchInterval,
    staleTime: JUST_FETCHED_MS,
  });

  const notifications = data?.notifications ?? [];

  if (isLoading) {
    return <p className="text-sm text-muted">{t('Loading notification history…')}</p>;
  }

  return (
    <div className="space-y-6">
      <SummaryCard
        tone={notifications.length === 0 ? 'idle' : 'good'}
        title={notifications.length === 0 ? t('No notifications yet') : t('Notification history')}
        subtitle={
          data
            ? t('{recent} recent · {total} total', { recent: notifications.length, total: data.total })
            : t('Reminders, mobile alerts, and alert emails')
        }
      />

      <ListGroup title={t('Latest')} count={notifications.length}>
        {notifications.length === 0 ? (
          <ListEmpty>{t('Shift reminders and alerts will appear here as they are sent.')}</ListEmpty>
        ) : (
          notifications.map((n) => (
            <ListRow
              key={n.notification_id}
              tone={n.status === 'failed' ? 'bad' : n.status === 'simulated' || n.status === 'sending' ? 'idle' : 'good'}
              title={rowTitle(n, t)}
              detail={rowDetail(n, t, locale)}
            />
          ))
        )}
      </ListGroup>
    </div>
  );
}
