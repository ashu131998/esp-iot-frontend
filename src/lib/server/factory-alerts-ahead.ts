import 'server-only';

import { dehydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';

import { canTestAlerts } from '@/lib/alert-settings';
import { DOWNTIME_REPORTS_LIMIT, NOTIFICATIONS_LIMIT, TEST_WORKERS_LIMIT, alertsQueryKeys, stopFollowUpWindow } from '@/lib/alerts-queries';
import { serverApi } from '@/lib/server-api';
import type { AlertSettings } from '@/lib/types';

/**
 * A factory's alerts and their settings, fetched where our staff's Alerts app is drawn and sent with it (as the
 * dashboard's Alerts page fetches them: the same keys, windows and sizes, lib/alerts-queries.ts), so it shows at
 * once. A request that fails is left to its section, which asks again in the browser. Never throws.
 */

/** The alerts sent: what the feed starts with. */
export async function factoryFeedAhead(factoryId: string): Promise<DehydratedState> {
  const client = new QueryClient();
  await client.prefetchQuery({
    queryKey: alertsQueryKeys.notifications(factoryId),
    queryFn: () => serverApi.notifications(factoryId, NOTIFICATIONS_LIMIT),
  });
  return dehydrate(client);
}

/** Who gets push alerts and how (`mobile`), the downtime reasons (`downtime`): what those sections start with. */
export async function factorySettingsAhead(factoryId: string, { mobile, downtime }: { mobile: boolean; downtime: boolean }): Promise<DehydratedState> {
  const client = new QueryClient();
  const wanted: Array<Promise<unknown>> = [];
  if (mobile) {
    wanted.push((async () => {
      const key = alertsQueryKeys.settings(factoryId);
      await client.prefetchQuery({ queryKey: key, queryFn: () => serverApi.alertSettings(factoryId) });
      if (!canTestAlerts(client.getQueryData<AlertSettings>(key))) return;
      await client.prefetchQuery({
        queryKey: alertsQueryKeys.testWorkers(factoryId),
        queryFn: () => serverApi.workers(factoryId, TEST_WORKERS_LIMIT, 0, 'active'),
      });
    })());
  }
  if (downtime) {
    const followUp = stopFollowUpWindow();
    wanted.push(
      client.prefetchQuery({ queryKey: alertsQueryKeys.downtimeReports(factoryId), queryFn: () => serverApi.downtimeReports(factoryId, DOWNTIME_REPORTS_LIMIT) }),
      client.prefetchQuery({ queryKey: alertsQueryKeys.downtimeReasons(factoryId), queryFn: () => serverApi.downtimeReasons(factoryId) }),
      client.prefetchQuery({ queryKey: alertsQueryKeys.stopFollowUp(factoryId), queryFn: () => serverApi.stopFollowUp(factoryId, followUp.from, followUp.to) }),
    );
  }
  await Promise.all(wanted);
  return dehydrate(client);
}
