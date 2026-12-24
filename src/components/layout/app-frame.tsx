'use client';

import { LayoutGrid } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

import { SidebarUserFooter } from '@/components/auth/sidebar-user-footer';
import { APP_LOOK } from '@/components/dashboard-app/app-look';
import { AppSwitchLink } from '@/components/dashboard-app/app-switch';
import { SIDEBAR_PANEL, sidebarIconClass, sidebarItemClass } from '@/components/layout/sidebar-styles';
import { AppLink } from '@/components/ui/app-link';
import type { AppTile } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

/** One of an app's pages, as a tab of its bottom bar on a phone and a line of its sidebar on a computer. */
export interface FrameTab {
  key: string;
  href: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  active: boolean;
  /** Something waiting there: a count (To fix), or a dot (unread alerts); `label` is what a screen reader says. */
  badge?: { count: number; label: string } | { dot: true } | null;
}

/**
 * The frame of the FloorBeat app's own apps (Alerts, Stock, Team). On a phone: a slim bar on top (the way back to the
 * app's home screen, the app's name) and the app's pages as big tabs in a bar at the bottom. On a computer: the
 * dashboard's dark sidebar instead, and no bottom bar (the owner, 2026-12-20: "why to show bottom nav in desktop app?
 * why not sidebar similar to dashboard", "fix this in alerts also"): the app's own icon and name, the factory's name,
 * "All apps", the app's pages, then the language and the account, as the dashboard's sidebar has them.
 *
 * `app`: whose icon the sidebar wears. `home`: where the way back goes (null on an app's own address, which has its
 * mark there instead: `mark`). `headerEnd`: what the phone's top bar has on its right (an unread count, the factory).
 */
export function AppFrame({
  app, title, subtitle = null, home, mark = null, headerEnd = null, tabs, tabSize = 'normal', width = 'max-w-2xl', wide = false,
  factoryId, devicesHref, children,
}: {
  app: AppTile;
  title: string;
  /** The factory's name, under the app's name in the sidebar. */
  subtitle?: string | null;
  home: string | null;
  mark?: ReactNode;
  headerEnd?: ReactNode;
  tabs: FrameTab[];
  /** Stock's tabs are bigger (it is used with gloves on). */
  tabSize?: 'normal' | 'large';
  /** How wide the page is on a phone or a tablet (wider on a computer). */
  width?: string;
  /**
   * The computer's whole width for the page (the Team app: the owner, 2026-12-24, "for laptop/desktop, make better ui
   * similar to dashboard, i see mobile size pages in desktop too"), its pages laid out in columns there.
   */
  wide?: boolean;
  /** For signing out from the sidebar. */
  factoryId?: string;
  /** The devices page, in the FloorBeat app. */
  devicesHref?: string;
  children: ReactNode;
}) {
  const { t } = useT();
  const look = APP_LOOK[app];
  return (
    <div className="min-h-dvh bg-background text-foreground lg:flex">
      <aside data-frame="sidebar" className={cn('sticky top-0 hidden h-dvh w-64 shrink-0 flex-col lg:flex', SIDEBAR_PANEL)}>
        <div className="flex items-center gap-3 px-5 pb-3 pt-5">
          <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', look.tint)}>
            <look.Icon className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold leading-tight text-white">{title}</span>
            {subtitle && <span className="mt-0.5 block truncate text-xs leading-tight text-slate-400">{subtitle}</span>}
          </span>
        </div>

        {home && (
          <div className="px-3 pb-2">
            <AppSwitchLink href={home} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/[0.06] hover:text-white">
              <LayoutGrid className="h-4 w-4" aria-hidden />{t('All apps')}
            </AppSwitchLink>
          </div>
        )}

        <nav aria-label={t('Menu')} className="flex-1 overflow-y-auto px-3 pb-4 pt-3">
          <ul className="space-y-0.5">
            {tabs.map((tab) => (
              <li key={tab.key}>
                <AppLink href={tab.href} aria-current={tab.active ? 'page' : undefined} className={sidebarItemClass(tab.active)}>
                  <tab.Icon className={sidebarIconClass(tab.active)} />
                  <span className="min-w-0 flex-1 truncate">{tab.label}</span>
                  {tab.badge && 'count' in tab.badge && tab.badge.count > 0 && (
                    <span className="shrink-0 rounded-full bg-red-500 px-1.5 text-[11px] font-semibold leading-5 text-white" aria-label={tab.badge.label}>
                      {tab.badge.count > 99 ? '99+' : tab.badge.count}
                    </span>
                  )}
                  {tab.badge && 'dot' in tab.badge && <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" aria-hidden />}
                </AppLink>
              </li>
            ))}
          </ul>
        </nav>

        <SidebarUserFooter factoryId={factoryId} devicesHref={devicesHref} />
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
          <div className={cn('mx-auto flex h-14 items-center gap-3 px-4', width)}>
            {home ? (
              <AppSwitchLink href={home} aria-label={t('Home')} className="-ml-2 grid h-10 w-10 place-items-center rounded-xl text-foreground hover:bg-slate-100">
                <LayoutGrid className="h-5 w-5" aria-hidden />
              </AppSwitchLink>
            ) : mark}
            <p className="text-base font-semibold text-foreground">{title}</p>
            {headerEnd}
          </div>
        </header>

        <main className={cn('mx-auto w-full flex-1 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-8', width, wide ? 'lg:max-w-6xl' : 'lg:max-w-3xl')} data-frame-main={wide ? 'wide' : 'narrow'}>{children}</main>

        <nav aria-label={t('Main pages')} data-frame="bottom-bar" className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <ul className={cn('mx-auto flex', width)}>
            {tabs.map(({ key, href, label, Icon, active, badge }) => (
              <li key={key} className="min-w-0 flex-1">
                <AppLink
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex w-full flex-col items-center justify-center gap-0.5 font-medium',
                    tabSize === 'large' ? 'h-16 text-xs' : 'h-14 text-[11px]',
                    active ? 'text-primary' : 'text-muted',
                  )}
                >
                  <span className="relative">
                    <Icon className={tabSize === 'large' ? 'h-6 w-6' : 'h-5 w-5'} aria-hidden />
                    {badge && 'count' in badge && badge.count > 0 && (
                      <span
                        className="absolute -right-3 -top-1.5 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white ring-2 ring-white"
                        aria-label={badge.label}
                      >
                        {badge.count > 99 ? '99+' : badge.count}
                      </span>
                    )}
                    {badge && 'dot' in badge && <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
                  </span>
                  <span className="max-w-full truncate px-1">{label}</span>
                </AppLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
