'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarDays, LayoutGrid, Users, Wrench } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { TeamMonth } from '@/components/attendance-app/month';
import { TodaySkeleton } from '@/components/attendance-app/skeletons';
import { TeamProvider } from '@/components/attendance-app/team-context';
import { TeamToFix } from '@/components/attendance-app/to-fix';
import { TeamToday } from '@/components/attendance-app/today';
import { WorkerMonth } from '@/components/attendance-app/worker-month';
import { TeamWorkers } from '@/components/attendance-app/workers';
import { AppSwitchCover, AppSwitchLink } from '@/components/dashboard-app/app-switch';
import { AppLink } from '@/components/ui/app-link';
import { api } from '@/lib/api';
import { TO_FIX_REFRESH_MS, attendanceKeys, retryAttendance } from '@/lib/attendance';
import { teamHref, teamPageOf, teamTabOf, type TeamTab } from '@/lib/attendance-app';
import { APP_HOME } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';
import { PageSwap, PageSwapScope } from '@/lib/navigation-context';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { cn } from '@/lib/utils';

/**
 * The Team app's frame (the owner, 2026-12-18: "one more app for attendance and team management"): an app of its
 * own in the FloorBeat app, beside Alerts, Dashboard and Stock, built phone first as Stock is. On top, the way
 * back to the app's home screen and "Team"; below, a bottom bar with Attendance (today), Workers, To fix (with
 * how many things wait) and Month. The same pages on a computer.
 *
 * A tap on a tab or a row draws the page asked for on the same frame (PageAhead): each page is one component fed
 * by what the phone already holds, so nothing has to come back from the server first.
 *
 * `base`: where its screens are (lib/attendance-app.ts): /attendance for the factory's people, the factory's long
 * address for our staff. `home`: where its Home button goes (the app's home screen; our staff: that factory's apps).
 */
export function TeamAppShell({ factoryId, factoryName = null, base, home = APP_HOME, children }: {
  factoryId: string;
  /** Shown beside the title for our staff, who look at one factory among many. */
  factoryName?: string | null;
  base: string;
  home?: string;
  children: React.ReactNode;
}) {
  const { t } = useT();
  const tab = teamTabOf(teamPageOf(usePathname()));
  // how many things wait under To fix: the tab's badge
  const toFix = useQuery({
    queryKey: attendanceKeys.toFix(factoryId),
    queryFn: ({ signal }) => api.attendanceToFix(factoryId, { signal }),
    staleTime: JUST_FETCHED_MS,
    refetchInterval: TO_FIX_REFRESH_MS,
    retry: retryAttendance,
  });
  const waiting = toFix.data?.total ?? 0;
  const tabs: Array<{ key: TeamTab; href: string; label: string; Icon: typeof Users; badge?: number }> = [
    { key: 'today', href: teamHref(base, '/'), label: t('Attendance'), Icon: CalendarCheck },
    { key: 'workers', href: teamHref(base, '/workers'), label: t('Workers'), Icon: Users },
    { key: 'to-fix', href: teamHref(base, '/to-fix'), label: t('To fix'), Icon: Wrench, badge: waiting },
    { key: 'month', href: teamHref(base, '/month'), label: t('Month'), Icon: CalendarDays },
  ];
  return (
    <TeamProvider factoryId={factoryId} base={base}>
      <PageSwapScope>
        {/* Home tapped: the home screen's skeleton over the screen at once (app-switch.tsx). */}
        <AppSwitchCover here="attendance" />
        <div className="flex min-h-dvh flex-col bg-background text-foreground">
          <header className="sticky top-0 z-30 border-b bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
            <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4">
              <AppSwitchLink href={home} aria-label={t('Home')} className="-ml-2 grid h-10 w-10 place-items-center rounded-xl text-foreground hover:bg-slate-100">
                <LayoutGrid className="h-5 w-5" aria-hidden />
              </AppSwitchLink>
              <p className="text-base font-semibold text-foreground">{t('Team')}</p>
              {factoryName && <p className="ml-auto min-w-0 truncate text-sm text-muted">{factoryName}</p>}
            </div>
          </header>

          <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-24 pt-4">
            <PageSwap skeleton={<TodaySkeleton />} ahead={(path) => <PageAhead path={path} />}>{children}</PageSwap>
          </main>

          <nav aria-label={t('Main pages')} className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
            <ul className="mx-auto flex max-w-2xl">
              {tabs.map(({ key, href, label, Icon, badge }) => {
                const active = tab === key;
                return (
                  <li key={key} className="min-w-0 flex-1">
                    <AppLink
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      className={cn('flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium', active ? 'text-primary' : 'text-muted')}
                    >
                      <span className="relative">
                        <Icon className="h-5 w-5" aria-hidden />
                        {badge !== undefined && badge > 0 && (
                          <span
                            className="absolute -right-3 -top-1.5 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white ring-2 ring-white"
                            aria-label={t('{count} to fix', { count: badge })}
                          >
                            {badge > 99 ? '99+' : badge}
                          </span>
                        )}
                      </span>
                      <span className="max-w-full truncate px-1">{label}</span>
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </PageSwapScope>
    </TeamProvider>
  );
}

/** The page at `path`, drawn at once while the app moves there; the skeleton for an address that is none of them. */
function PageAhead({ path }: { path: string }) {
  const page = teamPageOf(path);
  if (page?.page === 'today') return <TeamToday />;
  if (page?.page === 'workers') return <TeamWorkers />;
  if (page?.page === 'worker') return <WorkerMonth workerId={page.workerId} />;
  if (page?.page === 'to-fix') return <TeamToFix />;
  if (page?.page === 'month') return <TeamMonth />;
  return <TodaySkeleton />;
}
