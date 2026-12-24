'use client';

import { useQueryClient } from '@tanstack/react-query';
import { BellRing, ClipboardList, Settings as SettingsIcon } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { AlertsInbox } from '@/components/alerts-app/inbox';
import { AlertsSettings } from '@/components/alerts-app/settings';
import { AlertSkeleton, InboxSkeleton } from '@/components/alerts-app/skeletons';
import { AlertsStops } from '@/components/alerts-app/stops';
import { AppSwitchCover } from '@/components/dashboard-app/app-switch';
import { usePlants } from '@/components/factory/plant-field';
import { AppFrame, type FrameTab } from '@/components/layout/app-frame';
import { BrandMark } from '@/components/layout/brand-mark';
import { ALERTS_QUERY_KEY, appBase, appPageOf, appPath, tabActive, type AppTab } from '@/lib/alerts-app/model';
import { followAlerts, keepSubscriptionFresh, setBadge } from '@/lib/alerts-app/push-client';
import { useAppHref, useInboxPlant, useMyAlerts, useStopsTab } from '@/lib/alerts-app/queries';
import { useAuth } from '@/lib/auth-context';
import { APP_HOME } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';
import { PageSwap, PageSwapScope, useNavigate } from '@/lib/navigation-context';
import { isMultiPlant, plantName } from '@/lib/plants';
import { cn } from '@/lib/utils';

/**
 * The signed-in app's frame: on a phone a slim top bar with the unread count, the page, and a bottom bar with
 * Inbox, the Stop summary (the factory's admins) and Settings; on a computer the same pages in a dark sidebar, as the
 * dashboard's (components/layout/app-frame.tsx; the owner, 2026-12-20: "fix this in alerts also"). It also keeps the inbox fresh (a push arriving while the app is open refreshes
 * it), opens the alert of a tapped notification, keeps this phone's push subscription current, and
 * puts the unread count on the app icon.
 *
 * A tap on a row or a tab draws the page asked for on the same frame (PageAhead below): each of the
 * app's pages is one component fed by what the phone already holds, so nothing has to come back from
 * the server first, and no page is fetched before it is asked for. An alert is the exception: its
 * skeleton is drawn ahead, not the alert (the owner, 2026-12-25: opened, "it is rendering twice", "it
 * reloads"): drawn ahead and then by its own page, it was drawn twice and its picture loaded twice.
 */
export function AlertsAppShell({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  const { user } = useAuth();
  const pathname = usePathname();
  const navigate = useNavigate();
  const href = useAppHref();
  const queryClient = useQueryClient();
  const alerts = useMyAlerts();
  // inside a plant's Alerts (a company's admin): that plant's count here; the app's icon keeps every plant's
  const unread = alerts.data?.unread_here ?? alerts.data?.unread ?? 0;
  const unreadInAll = alerts.data?.unread ?? 0;
  // a company's admin with several plants came by a plant's card: which plant's alerts these are
  const plants = usePlants();
  const inboxPlant = useInboxPlant();
  const plant = isMultiPlant(plants) && inboxPlant ? plantName(plants, inboxPlant) || null : null;
  // inside the FloorBeat app (/inbox): its Alerts, with the way back to the app's home screen
  const inFloorBeat = appBase(pathname) === '/inbox';

  // A push refreshes the inbox; a tapped notification opens its alert, whatever the phone did with
  // the tap (lib/alerts-app/open.ts).
  useEffect(() => followAlerts({
    refresh: () => {
      void queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['me-alert'] });
    },
    go: (url) => navigate(href(url)),
    here: () => `${appPath(window.location.pathname)}${window.location.search}`,
  }), [queryClient, navigate, href]);

  useEffect(() => {
    void keepSubscriptionFresh();
  }, []);

  useEffect(() => {
    setBadge(unreadInAll);
  }, [unreadInAll]);

  const stops = useStopsTab();
  const tab = (key: AppTab, to: string, label: string, Icon: FrameTab['Icon'], badge: FrameTab['badge'] = null): FrameTab => (
    { key, href: href(to), label, Icon, active: tabActive(key, pathname), badge }
  );
  const tabs = [
    tab('inbox', '/', t('Inbox'), BellRing, unread > 0 ? { dot: true } : null),
    // a day's stops, for the factory's admins (the owner, 2026-12-18: "create new tab, Stop summary")
    ...(stops.show ? [tab('stops', '/stops', t('Stop summary'), ClipboardList)] : []),
    tab('settings', '/settings', t('Settings'), SettingsIcon),
  ];

  return (
    <PageSwapScope>
      {/* Home tapped (the FloorBeat app): its skeleton over the screen at once (app-switch.tsx). */}
      {inFloorBeat && <AppSwitchCover here="alerts" />}
      <AppFrame
        app="alerts"
        title={inFloorBeat ? t('Alerts') : t('FloorBeat Alerts')}
        home={inFloorBeat ? APP_HOME : null}
        mark={<BrandMark className="h-8 w-8" />}
        subtitle={plant}
        headerEnd={(
          <>
            {plant && <p className="ml-auto min-w-0 truncate text-sm text-muted">{plant}</p>}
            {unread > 0 && (
              <span className={cn('rounded-full bg-red-500 px-2 py-0.5 text-xs font-semibold text-white', !plant && 'ml-auto')} aria-label={t('{count} unread', { count: unread })}>
                {unread}
              </span>
            )}
          </>
        )}
        tabs={tabs}
        width="max-w-lg"
        wide
        factoryId={user?.factory_id ?? undefined}
        devicesHref={inFloorBeat ? '/devices' : undefined}
      >
        <PageSwap skeleton={<InboxSkeleton />} ahead={(path) => <PageAhead path={path} />}>{children}</PageSwap>
      </AppFrame>
    </PageSwapScope>
  );
}

/** The page at `path`, drawn at once while the app moves there; the skeleton for an address that is none of them. */
function PageAhead({ path }: { path: string }) {
  const page = appPageOf(path);
  if (page?.page === 'inbox') return <AlertsInbox />;
  if (page?.page === 'settings') return <AlertsSettings />;
  if (page?.page === 'stops') return <AlertsStops />;
  // the alert itself only once, by its own page: its skeleton meanwhile
  if (page?.page === 'alert') return <AlertSkeleton />;
  return <InboxSkeleton />;
}
