'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MonitorSmartphone } from 'lucide-react';
import { useEffect, useMemo } from 'react';

import { NotificationsGate } from '@/components/alerts-app/notifications-gate';
import { SwBoot } from '@/components/alerts-app/sw-boot';
import { SignOutButton } from '@/components/auth/sidebar-user-footer';
import { DashboardAppMark } from '@/components/dashboard-app/app-mark';
import { APP_LOOK } from '@/components/dashboard-app/app-look';
import { AppSwitchCover, AppSwitchLink } from '@/components/dashboard-app/app-switch';
import { AppLink } from '@/components/ui/app-link';
import { LanguageToggle } from '@/components/ui/language-toggle';
import { alertsApi } from '@/lib/alerts-app/api';
import { ALERTS_QUERY_KEY } from '@/lib/alerts-app/model';
import { followAlerts, keepSubscriptionFresh, setBadge } from '@/lib/alerts-app/push-client';
import { APP_HOME, TILE_HREF, inboxHref, plantsHref, staffTileHref, type AppTile } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';
import { useNavigate } from '@/lib/navigation-context';
import { cn } from '@/lib/utils';

/** How often the unread count on the bell is asked for again while the home screen is on screen. */
export const HOME_REFRESH_MS = 60_000;

/** The grid the tiles sit in from a tablet up: two side by side, three in a row, or four (two rows of two, then one row). */
export function tileGrid(count: number): string {
  if (count === 3) return 'md:grid-cols-3';
  return count >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-2';
}


/**
 * The FloorBeat app's home screen (the owner, 2026-11-27: "when user open that app, i want to show three apps inside
 * it: alerts, dashboard, IMS", "like making ps5 homescreen having multiple apps", "same in pwa and desktop"): a big
 * tile for each of the person's apps, each saying something live (new alerts, machines running now, what is in stock,
 * who is in: the Team app, 2026-12-18),
 * the same on a phone and a computer. In the installed app it opens only once the phone rings (the alerts' own rule:
 * NotificationsGate installedOnly). A tapped notification that opened the app here still lands on its alert.
 */
export function AppHomeScreen({ factoryId, factoryName, logoSrc, tiles, staff = false, plantCards = false }: {
  factoryId: string;
  factoryName: string;
  logoSrc: string | null;
  tiles: AppTile[];
  /** A client with several plants: each tile opens its page of plant cards first (lib/dashboard-app.ts plantsHref). */
  plantCards?: boolean;
  /**
   * Our staff, for the factory they picked (lib/dashboard-app.ts staffTileHref): the apps at the factory's long
   * addresses and the way back to the factories; no alerts of their own (no push, no unread count, no ringing gate).
   */
  staff?: boolean;
}) {
  const hasAlerts = tiles.includes('alerts') && !staff;
  const screen = <HomeTiles factoryId={factoryId} factoryName={factoryName} logoSrc={logoSrc} tiles={tiles} staff={staff} plantCards={plantCards} />;
  return hasAlerts ? <NotificationsGate installedOnly>{screen}</NotificationsGate> : screen;
}

function HomeTiles({ factoryId, factoryName, logoSrc, tiles, staff, plantCards }: {
  factoryId: string; factoryName: string; logoSrc: string | null; tiles: AppTile[]; staff: boolean; plantCards: boolean;
}) {
  const { t } = useT();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      {tiles.includes('alerts') && !staff && <AlertsWatch />}
      {/* A tile tapped: its app's skeleton over the screen at once, until the app is here (app-switch.tsx). */}
      <AppSwitchCover here="home" />
      <header className="flex items-center gap-3">
        {logoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- small same-origin logo, no optimiser on Workers
          <img src={logoSrc} alt="" height={40} className="h-10 max-w-[8rem] object-contain" />
        ) : (
          <DashboardAppMark className="h-10 w-10" />
        )}
        <div className="min-w-0 flex-1">
          {staff ? (
            // our staff: back to the factories, to pick another
            <AppLink href={APP_HOME} className="text-xs font-medium uppercase tracking-wide text-primary hover:underline">‹ {t('All factories')}</AppLink>
          ) : (
            <p className="text-xs font-medium uppercase tracking-wide text-muted">FloorBeat</p>
          )}
          <h1 className="truncate text-xl font-semibold text-foreground">{factoryName}</h1>
        </div>
        {/* the devices this account is signed in on (components/account/devices-screen.tsx) */}
        <AppLink href="/devices" className="flex shrink-0 items-center gap-1.5 text-sm text-muted hover:text-foreground">
          <MonitorSmartphone className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{t('Devices')}</span>
          <span className="sr-only sm:hidden">{t('Devices')}</span>
        </AppLink>
        <SignOutButton factoryId={factoryId} className="flex shrink-0 items-center gap-1.5 text-sm text-muted hover:text-foreground" />
      </header>

      <nav aria-label={t('Apps')} className={cn('mt-6 grid gap-4', tileGrid(tiles.length))}>
        {tiles.map((tile) => (
          <Tile key={tile} tile={tile} href={staff ? staffTileHref(tile, factoryId) : plantCards ? plantsHref(tile) : TILE_HREF[tile]} staff={staff} />
        ))}
      </nav>
      {/* a worker whose factory has neither their alerts nor the Team app on: said, not a blank page */}
      {tiles.length === 0 && (
        <p className="mt-6 rounded-2xl bg-white px-5 py-8 text-center text-sm text-muted shadow-sm ring-1 ring-gray-100" data-no-apps>
          {t('No app is switched on for you here yet. Ask your factory\'s admin.')}
        </p>
      )}

      <div className="mt-auto flex justify-center pt-10">
        <LanguageToggle />
      </div>
    </div>
  );
}

/**
 * One app's tile: its icon and its name, nothing more (the owner, 2026-12-20: "no need to show any information on the
 * cards, except number of alerts on bell icon, no need of sub text"). The bell carries the unread count.
 */
function Tile({ tile, href, staff }: { tile: AppTile; href: string; staff: boolean }) {
  const { t } = useT();
  const { Icon, tint } = APP_LOOK[tile];
  // each app by its own name: a tile this screen does not know yet would otherwise be called by another's
  const name = tile === 'alerts' ? t('Alerts') : tile === 'dashboard' ? t('Dashboard') : tile === 'stock' ? t('Stock') : t('Team');
  return (
    <AppSwitchLink
      href={href}
      data-tile={tile}
      className="group flex min-h-28 items-center gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-100 transition hover:shadow-md active:scale-[0.99] md:min-h-52 md:flex-col md:items-start md:justify-between md:p-6"
    >
      <span className={cn('relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl md:h-20 md:w-20', tint)}>
        <Icon className="h-8 w-8 md:h-10 md:w-10" aria-hidden />
        {tile === 'alerts' && !staff && <UnreadDot />}
      </span>
      <span className="min-w-0 flex-1 text-xl font-semibold text-foreground md:flex-none md:text-2xl">{name}</span>
    </AppSwitchLink>
  );
}

/** The person's alerts, shared with the inbox (the same query), kept fresh while the home screen shows. */
function useAlerts() {
  return useQuery({
    queryKey: ALERTS_QUERY_KEY,
    queryFn: ({ signal }) => alertsApi.alerts({ limit: 100 }, signal),
    refetchInterval: HOME_REFRESH_MS,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

function UnreadDot() {
  const { t } = useT();
  const unread = useAlerts().data?.unread ?? 0;
  if (unread <= 0) return null;
  return (
    <span className="absolute -right-1.5 -top-1.5 min-w-6 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-xs font-semibold text-white ring-2 ring-white" aria-label={t('{count} unread', { count: unread })}>
      {unread}
    </span>
  );
}

/**
 * The alerts' side of the home screen: the service worker (it shows the pushes in the person's language), the phone's
 * push registration kept fresh, the unread count on the app's icon, and a tapped notification that opened the app here
 * taken on to its alert (/inbox/alerts/<id>). A push arriving refreshes the alerts tile.
 */
function AlertsWatch() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const unread = useAlerts().data?.unread ?? 0;
  // Where this page is, in the alerts' own paths: none of them (not their inbox "/"), so a tap for any alert
  // page, the inbox too, moves on from the home screen.
  const here = useMemo(() => () => '/home', []);

  useEffect(() => followAlerts({
    refresh: () => { void queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY }); },
    go: (url) => navigate(inboxHref(url)),
    here,
  }), [queryClient, navigate, here]);
  useEffect(() => { void keepSubscriptionFresh(); }, []);
  useEffect(() => { setBadge(unread); }, [unread]);
  return <SwBoot />;
}
