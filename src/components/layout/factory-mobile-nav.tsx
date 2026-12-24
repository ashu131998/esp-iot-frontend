'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { LayoutGrid, Menu, MoreHorizontal, X } from 'lucide-react';

import { SignOutButton } from '@/components/auth/sidebar-user-footer';
import { BrandMark } from '@/components/layout/brand-mark';
import { FactoryPlatformBack } from '@/components/layout/factory-platform-back';
import { tabIcon } from '@/components/layout/factory-sidebar';
import { LanguageToggle } from '@/components/ui/language-toggle';
import { useAuth } from '@/lib/auth-context';
import { APP_HOME, staffAppsHref } from '@/lib/dashboard-app';
import { tabsFor } from '@/lib/display';
import { useSharedAddress } from '@/lib/factory-links-context';
import { useT } from '@/lib/i18n/context';
import { PlantSwitcher } from '@/components/layout/plant-switcher';
import { holdBackOnce } from '@/lib/alerts-app/native';
import type { Display } from '@/lib/display';
import { bottomBarTabs, moreTabs, shortLabel } from '@/lib/mobile-nav';
import { usePrefetchPages } from '@/lib/prefetch-pages';
import { useNavigate } from '@/lib/navigation-context';
import { cn } from '@/lib/utils';
import type { Shift } from '@/lib/types';
import { AppSwitchLink } from '@/components/dashboard-app/app-switch';

type Tab = { slug: string; label: string; href: string };

/** The screens the bottom bar is shown on (it is `lg:hidden`). */
const BAR_SCREENS = '(max-width: 1023.98px)';

type Sheet = 'pages' | 'account';

/**
 * Phones (below lg), in place of the sidebar: a slim top bar whose menu holds the shifts, the
 * language, the way back and sign-out; a bottom bar with the main pages (lib/mobile-nav.ts) whose
 * "More" holds only the other pages.
 */
export function FactoryMobileNav({
  factoryId,
  factoryName,
  logoSrc,
  location,
  shifts,
  tabs: allTabs,
  display,
}: {
  factoryId: string;
  factoryName: string;
  logoSrc?: string | null;
  location?: string | null;
  shifts: Shift[];
  tabs: Tab[];
  /** The factory's switches: which pages our staff put on the bottom bar (lib/mobile-nav.ts). */
  display?: Display | null;
}) {
  const pathname = usePathname();
  const navigate = useNavigate();
  const { canWriteFactory, canManagePeople, isInternalStaff } = useAuth();
  const { t } = useT();
  const tabs = tabsFor(allTabs, { canWrite: canWriteFactory, staff: isInternalStaff, people: canManagePeople });
  // Both belong to the page they were set on, so arriving on another page clears them.
  const [pending, setPending] = useState<{ href: string; on: string } | null>(null);
  const [sheetOn, setSheetOn] = useState<{ on: string; sheet: Sheet } | null>(null);
  const sheet: Sheet | null = sheetOn?.on === pathname ? sheetOn.sheet : null;
  const menuOpen = sheet !== null;
  const openSheet = (which: Sheet) => setSheetOn({ on: pathname, sheet: which });
  const setMenuOpen = (open: boolean) => { if (!open) setSheetOn(null); };

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOn(null);
    };
    window.addEventListener('keydown', onKey);
    // Inside the Android app the phone's back button closes the menu before it leaves the page.
    const release = holdBackOnce(() => setSheetOn(null));
    return () => {
      window.removeEventListener('keydown', onKey);
      release();
    };
  }, [menuOpen]);

  const current = pending?.on === pathname ? pending.href : pathname;
  const go = (href: string) => {
    setMenuOpen(false);
    if (pathname !== href) {
      setPending({ href, on: pathname });
      navigate(href);
    }
  };
  const bar = bottomBarTabs(tabs, display);
  const more = moreTabs(tabs, display);
  const onBar = bar.some((t) => t.href === current);
  // The bar's other pages are fetched ahead, so a tap on one shows it at once: on the screens that show the bar
  // (below Tailwind's lg), not on a computer, where this component is mounted but hidden.
  usePrefetchPages(bar.map((t) => t.href), pathname, 1500, BAR_SCREENS);
  const inFloorBeat = useSharedAddress();

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-white/95 px-4 backdrop-blur lg:hidden print:hidden">
        {/* in the FloorBeat app: back to its home screen of apps (our staff: this factory's) */}
        {inFloorBeat && (
          <AppSwitchLink href={isInternalStaff ? staffAppsHref(factoryId) : APP_HOME} aria-label={t('Home')} className="-ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-foreground hover:bg-slate-100">
            <LayoutGrid className="h-5 w-5" aria-hidden />
          </AppSwitchLink>
        )}
        {logoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- small same-origin logo, no optimiser on Workers
          <img src={logoSrc} alt="" className="h-8 w-8 shrink-0 rounded-lg object-contain" />
        ) : (
          <BrandMark className="h-8 w-8" />
        )}
        <PlantSwitcher factoryId={factoryId} factoryName={factoryName} subtitle={location} tone="light" />
        <button
          type="button"
          aria-label={t('Menu')}
          aria-haspopup="dialog"
          onClick={() => openSheet('account')}
          className="-mr-2 rounded-lg p-2 text-muted hover:bg-slate-100 hover:text-foreground"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      <nav
        aria-label={t('Main pages')}
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden"
      >
        <ul className="flex">
          {bar.map((tab) => {
            const Icon = tabIcon(tab.slug);
            const active = current === tab.href;
            return (
              <li key={tab.href} className="min-w-0 flex-1">
                <BarButton active={active} onClick={() => go(tab.href)} label={t(shortLabel(tab))}>
                  <Icon className="h-5 w-5" />
                </BarButton>
              </li>
            );
          })}
          {more.length > 0 && (
            <li className="min-w-0 flex-1">
              <BarButton active={!onBar} onClick={() => openSheet('pages')} label={t('More')} popup>
                <MoreHorizontal className="h-5 w-5" />
              </BarButton>
            </li>
          )}
        </ul>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={sheet === 'pages' ? t('More pages') : t('Menu')}>
          <button
            type="button"
            aria-label={t('Close menu')}
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b bg-white px-4 py-3">
              <p className="truncate text-sm font-semibold">{sheet === 'pages' ? t('More pages') : factoryName}</p>
              <button
                type="button"
                aria-label={t('Close')}
                onClick={() => setMenuOpen(false)}
                className="-mr-2 rounded-lg p-2 text-muted hover:bg-slate-100 hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {sheet === 'pages' && (
            <ul className="grid grid-cols-3 gap-2 p-3">
              {more.map((tab) => {
                const Icon = tabIcon(tab.slug);
                const active = current === tab.href;
                return (
                  <li key={tab.href}>
                    <button
                      type="button"
                      onClick={() => go(tab.href)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex h-20 w-full flex-col items-center justify-center gap-1.5 rounded-xl border px-1 text-center text-xs font-medium',
                        active ? 'border-primary bg-primary/5 text-primary' : 'text-foreground active:bg-slate-50',
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="leading-tight">{t(tab.label)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            )}

            {sheet === 'account' && shifts.length > 0 && (
              <div className="border-t px-4 py-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('Shifts')}</p>
                <ul className="space-y-1 text-sm">
                  {shifts.map((s) => (
                    <li key={s.shift_id} className="flex justify-between gap-2">
                      <span>{t(s.name)}</span>
                      <span className="text-muted">{s.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {sheet === 'account' && (
              <>
                <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
                  <span className="text-xs text-muted">{t('Language')}</span>
                  <LanguageToggle />
                </div>
                <div className="flex items-center justify-between border-t px-4 py-4">
                  <FactoryPlatformBack factoryId={factoryId} />
                  <SignOutButton factoryId={factoryId} />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function BarButton({
  active,
  onClick,
  label,
  popup,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  popup?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active && !popup ? 'page' : undefined}
      aria-haspopup={popup ? 'dialog' : undefined}
      className={cn(
        'flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
        active ? 'text-primary' : 'text-muted',
      )}
    >
      {children}
      <span className="max-w-full truncate px-1">{label}</span>
    </button>
  );
}
