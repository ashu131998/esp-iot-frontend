'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarDays, CalendarOff, Users, Wrench } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { TeamLeaves } from '@/components/attendance-app/leaves';
import { TeamMonth } from '@/components/attendance-app/month';
import { TodaySkeleton } from '@/components/attendance-app/skeletons';
import { TeamProvider } from '@/components/attendance-app/team-context';
import { TeamToFix } from '@/components/attendance-app/to-fix';
import { TeamToday } from '@/components/attendance-app/today';
import { WorkerMonth } from '@/components/attendance-app/worker-month';
import { TeamWorkers } from '@/components/attendance-app/workers';
import { AppSwitchCover } from '@/components/dashboard-app/app-switch';
import { AppFrame, type FrameTab } from '@/components/layout/app-frame';
import { api } from '@/lib/api';
import { TO_FIX_REFRESH_MS, attendanceKeys, retryAttendance } from '@/lib/attendance';
import { teamHref, teamPageOf, teamTabOf, type TeamTab } from '@/lib/attendance-app';
import { useAuth } from '@/lib/auth-context';
import { APP_HOME } from '@/lib/dashboard-app';
import { useT } from '@/lib/i18n/context';
import { PageSwap, PageSwapScope } from '@/lib/navigation-context';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';

/**
 * The Team app's frame (the owner, 2026-12-18: "one more app for attendance and team management"): an app of its
 * own in the FloorBeat app, beside Alerts, Dashboard and Stock, built phone first as Stock is. On a phone: on top,
 * the way back to the app's home screen and "Team"; below, a bottom bar with Attendance (today), Workers, To fix
 * (with how many things wait), Month and, for the factory's admins and operators (and our staff), Leaves (the
 * owner, 2026-12-24: "add one more tab: Leaves, this can be accessed by operator and admin"). On a computer the
 * same pages are in a dark sidebar, as the dashboard's (components/layout/app-frame.tsx; the owner, 2026-12-20).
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
  const { canWriteFactory, isInternalStaff } = useAuth();
  const current = teamTabOf(teamPageOf(usePathname()));
  // how many things wait under To fix: the tab's badge
  const toFix = useQuery({
    queryKey: attendanceKeys.toFix(factoryId),
    queryFn: ({ signal }) => api.attendanceToFix(factoryId, { signal }),
    staleTime: JUST_FETCHED_MS,
    refetchInterval: TO_FIX_REFRESH_MS,
    retry: retryAttendance,
  });
  const waiting = toFix.data?.total ?? 0;
  const tab = (key: TeamTab, to: string, label: string, Icon: FrameTab['Icon'], badge: FrameTab['badge'] = null): FrameTab => (
    { key, href: teamHref(base, to), label, Icon, active: current === key, badge }
  );
  const tabs = [
    tab('today', '/', t('Attendance'), CalendarCheck),
    tab('workers', '/workers', t('Workers'), Users),
    tab('to-fix', '/to-fix', t('To fix'), Wrench, { count: waiting, label: t('{count} to fix', { count: waiting }) }),
    tab('month', '/month', t('Month'), CalendarDays),
    // who is on leave is the admins' and operators' to see and to set (our staff read it): not in a worker's bar
    ...(canWriteFactory || isInternalStaff ? [tab('leaves', '/leaves', t('Leaves'), CalendarOff)] : []),
  ];
  return (
    <TeamProvider factoryId={factoryId} base={base}>
      <PageSwapScope>
        {/* Home tapped: the home screen's skeleton over the screen at once (app-switch.tsx). */}
        <AppSwitchCover here="attendance" />
        <AppFrame
          app="attendance"
          title={t('Team')}
          subtitle={factoryName}
          home={home}
          headerEnd={factoryName ? <p className="ml-auto min-w-0 truncate text-sm text-muted">{factoryName}</p> : null}
          tabs={tabs}
          wide
          factoryId={factoryId}
          devicesHref={home === APP_HOME ? '/devices' : undefined}
        >
          <PageSwap skeleton={<TodaySkeleton />} ahead={(path) => <PageAhead path={path} />}>{children}</PageSwap>
        </AppFrame>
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
  if (page?.page === 'leaves') return <TeamLeaves />;
  return <TodaySkeleton />;
}
