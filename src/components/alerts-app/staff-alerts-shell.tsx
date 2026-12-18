'use client';

import { BellRing, ClipboardList, LayoutGrid, Settings as SettingsIcon } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { AppLink } from '@/components/ui/app-link';
import { staffAlertsHref, staffAppsHref, type StaffAlertsPage } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';
import { AppSwitchCover, AppSwitchLink } from '@/components/dashboard-app/app-switch';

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
  const tabs: Array<{ key: StaffAlertsPage; href: string; label: string; Icon: typeof BellRing }> = [
    { key: 'alerts', href: staffAlertsHref(factoryId), label: t('Alerts'), Icon: BellRing },
    { key: 'stops', href: staffAlertsHref(factoryId, 'stops'), label: t('Stop summary'), Icon: ClipboardList },
    { key: 'settings', href: staffAlertsHref(factoryId, 'settings'), label: t('Settings'), Icon: SettingsIcon },
  ];
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <AppSwitchCover here="alerts" />
      <header className="sticky top-0 z-30 border-b bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4">
          <AppSwitchLink href={staffAppsHref(factoryId)} aria-label={t('Home')} className="-ml-2 grid h-10 w-10 place-items-center rounded-xl text-foreground hover:bg-slate-100">
            <LayoutGrid className="h-5 w-5" aria-hidden />
          </AppSwitchLink>
          <p className="text-base font-semibold text-foreground">{t('Alerts')}</p>
          <p className="ml-auto min-w-0 truncate text-sm text-muted">{factoryName}</p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 pb-24 pt-4">{children}</main>

      <nav aria-label={t('Main pages')} className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto flex max-w-2xl">
          {tabs.map(({ key, href, label, Icon }) => (
            <li key={key} className="min-w-0 flex-1">
              <AppLink
                href={href}
                aria-current={tab === key ? 'page' : undefined}
                className={cn('flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium', tab === key ? 'text-primary' : 'text-muted')}
              >
                <Icon className="h-5 w-5" />
                <span className="max-w-full truncate px-1">{label}</span>
              </AppLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
