'use client';

import { Boxes, House, PackagePlus } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { ImsAppMark } from '@/components/ims-app/app-mark';
import { ImsLinksProvider } from '@/components/ims-app/ims-links';
import { ImsQueueBar } from '@/components/ims-app/queue-bar';
import { ImsQueueProvider } from '@/components/ims-app/queue-context';
import { ImsSignOut } from '@/components/ims-app/sign-out';
import { AppSwitchCover } from '@/components/dashboard-app/app-switch';
import { AppFrame, type FrameTab } from '@/components/layout/app-frame';
import { APP_HOME } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';
import { imsHref } from '@/lib/ims/tab';

/** Where the stock's screens are inside the FloorBeat app (dashboard.floorbeat.in/ims/stock…). */
export const IMS_IN_APP = '/ims';

/**
 * The page a bottom-bar tab stands for (plain addresses: /, /stock…), served from /ims-app/… inside; in the
 * FloorBeat app the same under /ims, or under the screens' `base` (our staff: /factories/<id>/ims).
 */
export function imsTabActive(tab: '/' | '/add' | '/stock', pathname: string, base = ''): boolean {
  const under = base !== '' && (pathname === base || pathname.startsWith(`${base}/`));
  const path = (under ? pathname.slice(base.length) : pathname.replace(/^\/(ims-app|ims)(?=\/|$)/, '')) || '/';
  return tab === '/' ? path === '/' : path === tab || path.startsWith(`${tab}/`);
}

/**
 * The signed-in app's frame: a slim top bar (with Sign out), what waits on the phone to be sent (on every
 * tab: sending goes on whichever is open), and a bottom bar with big tabs; on a computer the tabs are in a dark
 * sidebar instead, as the dashboard's (components/layout/app-frame.tsx; the owner, 2026-12-20).
 *
 * In the FloorBeat app (`inFloorBeat`) it is that app's Stock, looking like an app of its own beside the
 * dashboard, as its Alerts do (the owner, 2026-11-27: "similar to alerts, stock ims should also have separate
 * looking app, not inside dashboard"): the way back to the app's home screen and "Stock" on top, Add item and
 * Available stock below (the home screen is where the apps are picked: no home of its own), its screens under
 * /ims. Signing out is on the home screen there. Our staff have it for the factory they opened: its screens under
 * `base` (/factories/<id>/ims) and Home that factory's apps (`home`).
 */
export function ImsAppShell({
  factoryId,
  factoryName,
  inFloorBeat = false,
  base: baseIn,
  home = APP_HOME,
  children,
}: {
  factoryId: string;
  factoryName: string | null;
  inFloorBeat?: boolean;
  /** Where the screens are in the FloorBeat app (default /ims). */
  base?: string;
  /** Where its Home button goes in the FloorBeat app (default the app's home screen). */
  home?: string;
  children: React.ReactNode;
}) {
  const { t } = useT();
  const pathname = usePathname();
  const base = inFloorBeat ? (baseIn ?? IMS_IN_APP) : '';
  const tab = (to: '/' | '/add' | '/stock', label: string, Icon: FrameTab['Icon']): FrameTab => (
    { key: to, href: imsHref(base, to), label, Icon, active: imsTabActive(to, pathname, base) }
  );
  const tabs = [
    ...(inFloorBeat ? [] : [tab('/', t('Home'), House)]),
    tab('/add', t('Add item'), PackagePlus),
    tab('/stock', t('Available stock'), Boxes),
  ];

  return (
    <ImsQueueProvider factoryId={factoryId}>
      <ImsLinksProvider base={base}>
        {/* Home tapped (the FloorBeat app): its skeleton over the screen at once (app-switch.tsx). */}
        {inFloorBeat && <AppSwitchCover here="stock" />}
        <AppFrame
          app="stock"
          title={inFloorBeat ? t('Stock') : 'FloorBeat IMS'}
          subtitle={factoryName}
          home={inFloorBeat ? home : null}
          mark={<ImsAppMark className="h-8 w-8" />}
          headerEnd={(
            <>
              {factoryName && <p className="ml-auto min-w-0 truncate text-sm text-muted">{factoryName}</p>}
              {!inFloorBeat && <ImsSignOut className={factoryName ? '-mr-2' : '-mr-2 ml-auto'} />}
            </>
          )}
          tabs={tabs}
          tabSize="large"
          width="max-w-lg"
          wide
          factoryId={factoryId}
          devicesHref={inFloorBeat && home === APP_HOME ? '/devices' : undefined}
        >
          <ImsQueueBar />
          {children}
        </AppFrame>
      </ImsLinksProvider>
    </ImsQueueProvider>
  );
}
