/**
 * The factory's alert log (components/alerts/notification-feed.tsx): the WhatsApp messages to a machine's workers
 * (the owner, 2026-12-28) are named, with whom they went to and what became of each.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { alertsQueryKeys } from '@/lib/alerts-queries';
import { LocaleProvider } from '@/lib/i18n/context';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import type { NotificationItem } from '@/lib/types';

vi.mock('@/lib/refresh-context', () => ({ useRefetchInterval: () => false }));
const { NotificationFeed } = await import('@/components/alerts/notification-feed');

const sent = (over: Partial<NotificationItem>) => ({
  notification_id: 'n1', factory_id: 'inani', type: 'whatsapp_machine_stopped', recipient_role: 'worker', worker_id: 'ravi', recipient_name: 'Ravi', phone: '919800000001',
  machine_id: 'cutter-1', message: 'Machine stopped: Cutter 1 at Inani Marbles, since 3:15 pm.', channel: 'whatsapp', status: 'sent', error: null, payload: {},
  created_at: '2026-12-28T09:47:00.000Z', ...over,
}) as NotificationItem;

function feed(notifications: NotificationItem[], messages: Record<string, string> | null = null, locale: 'en' | 'hi' | 'gu' = messages ? 'hi' : 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(alertsQueryKeys.notifications('inani'), { notifications, total: notifications.length, limit: 50, offset: 0 });
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={locale} messages={messages}><NotificationFeed factoryId="inani" /></LocaleProvider>
    </QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}

describe('the WhatsApp messages of a machine in the alert log', () => {
  it('stopped and running again, by name, with the worker, their number and the words', () => {
    const html = feed([
      sent({ notification_id: 'n2', type: 'whatsapp_machine_running', message: 'Running again: Cutter 1 at Inani Marbles, from 3:38 pm. It was stopped for 23 minutes.' }),
      sent({}),
    ]);
    expect(html).toContain('WhatsApp · machine running again');
    expect(html).toContain('WhatsApp · machine stopped');
    expect(html).toContain('Machine stopped: Cutter 1 at Inani Marbles, since 3:15 pm.');
    expect(html).toContain('Ravi · 919800000001');
  });

  it('one WhatsApp refused says why; one still on its way is neither good nor bad', () => {
    expect(feed([sent({ status: 'failed', error: '(#131026) Message undeliverable' })])).toContain('Error: (#131026) Message undeliverable');
    const dot = (html: string) => /rounded-full (bg-[a-z]+-\d+)/.exec(html.slice(html.indexOf('Latest')))?.[1];
    const [good, bad, going] = (['sent', 'failed', 'sending'] as const).map((status) => dot(feed([sent({ status: status as NotificationItem['status'] })])));
    expect(new Set([good, bad, going]).size).toBe(3);
  });

  it('a truck that came in, told to a worker: by name, with no machine', () => {
    const html = feed([sent({ type: 'whatsapp_truck_entry', machine_id: null, message: 'Truck entry: a truck came in at the gate, Inani Marbles, at 8:12 pm.' })]);
    expect(html).toContain('WhatsApp · truck entry');
    expect(html).toContain('Truck entry: a truck came in at the gate, Inani Marbles, at 8:12 pm. · Ravi · 919800000001 · ');
    expect(feed([sent({ type: 'whatsapp_truck_entry' })], hi)).toContain('WhatsApp · ट्रक एंट्री');
  });

  it('somebody new, told that they were added', () => {
    expect(feed([sent({ type: 'whatsapp_worker_added', machine_id: null, message: 'Told that they were added: Ravi.' })])).toContain('WhatsApp · worker added');
    expect(feed([sent({ type: 'whatsapp_worker_added' })], hi)).toContain('WhatsApp · कारीगर जोड़ा गया');
    expect(feed([sent({ type: 'whatsapp_worker_added' })], gu, 'gu')).toContain('WhatsApp · કારીગર ઉમેરાયા');
  });

  it('in Hindi and Gujarati', () => {
    expect(feed([sent({})], hi)).toContain('WhatsApp · मशीन रुकी');
    expect(feed([sent({ type: 'whatsapp_machine_running' })], gu, 'gu')).toContain('WhatsApp · મશીન ફરી ચાલુ');
  });
});
