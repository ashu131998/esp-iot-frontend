'use client';

import { BellRing, ClipboardList, Settings as SettingsIcon } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { AppSwitchCover } from '@/components/dashboard-app/app-switch';
import { AppFrame, type FrameTab } from '@/components/layout/app-frame';
import { staffAlertsHref, staffAppsHref, type StaffAlertsPage } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';

/** Which of its pages an address is (the browser's /factories/<id>/inbox… or the inner /dashboard-app/alerts/<id>…). */
export function staffAlertsTab(pathname: string): StaffAlertsPage {
  if (/\/settings\/?$/.test(pathname)) return 'settings';
  return /\/stops\/?$/.test(pathname) ? 'stops' : 'alerts';
}

/**
 * The Alerts app for our staff, for the factory they picked (the owner, 2026-11-28: "click on alerts after
 * selecting factory ... instead of a separate app"): the factory people's Alerts app's own look (the way back to
 * the factory's apps and "Alerts" on top, the tabs below), with the factory's alerts (our staff have no inbox of
 * their own), a day's stops (the Stop summary, 2026-12-18) and their settings. No dashboard around it, as its Stock has none.
 */
export function StaffAlertsShell({ factoryId, factoryName, children }: { factoryId: string; factoryName: string; children: React.ReactNode }) {
  const { t } = useT();
  const tab = staffAlertsTab(usePathname() ?? '');
  const tabs: FrameTab[] = [
    { key: 'alerts', href: staffAlertsHref(factoryId), label: t('Alerts'), Icon: BellRing, active: tab === 'alerts' },
    { key: 'stops', href: staffAlertsHref(factoryId, 'stops'), label: t('Stop summary'), Icon: ClipboardList, active: tab === 'stops' },
    { key: 'settings', href: staffAlertsHref(factoryId, 'settings'), label: t('Settings'), Icon: SettingsIcon, active: tab === 'settings' },
  ];
  return (
    <>
      <AppSwitchCover here="alerts" />
      <AppFrame
        app="alerts"
        title={t('Alerts')}
        subtitle={factoryName}
        home={staffAppsHref(factoryId)}
        headerEnd={<p className="ml-auto min-w-0 truncate text-sm text-muted">{factoryName}</p>}
        tabs={tabs}
      >
        <div className="space-y-4">{children}</div>
      </AppFrame>
    </>
  );
}
