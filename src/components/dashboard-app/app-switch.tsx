'use client';

import type { ComponentProps } from 'react';

import { InboxSkeleton } from '@/components/alerts-app/skeletons';
import { TodaySkeleton } from '@/components/attendance-app/skeletons';
import { AppLink } from '@/components/ui/app-link';
import { FactoryPageSkeleton } from '@/components/ui/page-skeletons';
import { Skeleton } from '@/components/ui/skeleton';
import { screenOfPath, type ScreenKind } from '@/lib/dashboard-app';
import { usePendingPath } from '@/lib/navigation-context';

/**
 * Moving between the FloorBeat app's apps: a home screen tile, an app's Home button. Each app is a page frame of its
 * own that the server draws, so before this a tap showed nothing until the server had drawn the app (the owner,
 * 2026-12-18: "as soon as i click, at least i should see loading skeleton"). Now the tap is answered on its own
 * frame: AppSwitchLink says where it goes (navigate(), lib/navigation-context.tsx), and the AppSwitchCover of the
 * app being left draws the app asked for as its skeleton over the whole screen until it is here. Going back to an
 * app seen in the last two minutes takes no server at all (next.config.ts staleTimes).
 *
 * A client with several plants: a tile opens its page of plant cards, which has its own skeleton, shown on the frame of
 * the tap like an app's, as is the Overall page's (the owner, 2026-12-21: "as soon as i click on any app, i should
 * redirect to plant selection page, call the api async but atleast show skeleton"); their loading pages draw the same
 * (app/dashboard-app/plants|overall/[app]/loading.tsx) while the plants are looked up.
 */

type LinkProps = Omit<ComponentProps<typeof AppLink>, 'switchesApp'>;

/** A link to another of the app's apps: through navigate(), so the cover shows on the frame of the tap. Fetches nothing before. */
export function AppSwitchLink(props: LinkProps) {
  return <AppLink {...props} switchesApp />;
}

/** Which screen a cover shows: the one asked for, while it is on its way, when it is another than `here`; else none. */
export function switchingTo(pendingPath: string | null, here: ScreenKind): ScreenKind | null {
  const to = pendingPath === null ? null : screenOfPath(pendingPath);
  return to && to !== here ? to : null;
}

/** In each app and screen (`here`): the one being moved to, as its skeleton over the whole screen, until it is here. */
export function AppSwitchCover({ here }: { here: ScreenKind }) {
  const to = switchingTo(usePendingPath(), here);
  if (!to) return null;
  return (
    <div className="fixed inset-0 z-[70] overflow-hidden bg-background" aria-busy="true" role="status" data-app-switch={to}>
      <AppSkeleton app={to} />
    </div>
  );
}

/** An app (or a client's plant cards or Overall page) as it looks while it loads: its frame, its first screen's shape. */
export function AppSkeleton({ app }: { app: ScreenKind }) {
  if (app === 'home') return <HomeSkeleton />;
  if (app === 'plants') return <PlantCardsSkeleton />;
  if (app === 'overall') return <OverallSkeleton />;
  if (app === 'alerts') return <PhoneAppSkeleton><InboxSkeleton /></PhoneAppSkeleton>;
  if (app === 'stock') return <PhoneAppSkeleton><StockSkeleton /></PhoneAppSkeleton>;
  if (app === 'attendance') return <PhoneAppSkeleton><TodaySkeleton /></PhoneAppSkeleton>;
  return <DashboardSkeleton />;
}

/** The home screen: the factory's name, then a tile for each app. */
function HomeSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col px-4 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-5 w-44" />
        </div>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 w-full rounded-3xl md:h-52" />)}
      </div>
    </div>
  );
}

/** The heading of the plant cards and Overall pages: the logo, the way back above the title, the company on the right. */
function PlantPageHeading() {
  return (
    <div className="flex items-center gap-3">
      <Skeleton className="h-10 w-10 rounded-xl" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-5 w-36" />
      </div>
      <Skeleton className="hidden h-4 w-28 sm:block" />
    </div>
  );
}

/** A client's page of plant cards (components/dashboard-app/plants-screen.tsx PlantsScreen): the Overall card and the plants'. */
function PlantCardsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col px-4 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6" data-skeleton="plants">
      <PlantPageHeading />
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 w-full rounded-3xl md:h-52" />)}
      </div>
    </div>
  );
}

/** An Overall page (plants-screen.tsx OverallFrame): every plant together on top, then a row for each plant. */
function OverallSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6" data-skeleton="overall">
      <PlantPageHeading />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-20" />
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
      </div>
    </div>
  );
}

/**
 * The alerts, the stock and the Team apps as they load: on a phone a top bar, a column and a bottom bar of tabs; on a
 * computer the dark sidebar and the column, no bottom bar (components/layout/app-frame.tsx, 2026-12-20).
 */
function PhoneAppSkeleton({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full">
      <div className="hidden w-64 shrink-0 bg-slate-900 lg:block" data-skeleton="sidebar" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b bg-white pt-[env(safe-area-inset-top)] lg:hidden">
          <div className="mx-auto flex h-14 max-w-lg items-center gap-3 px-4">
            <Skeleton className="h-8 w-8 rounded-xl" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 lg:max-w-3xl lg:px-8 lg:pt-8">{children}</div>
        <div className="border-t bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          <div className="mx-auto flex h-14 max-w-lg items-center justify-around">
            <Skeleton className="h-6 w-14" />
            <Skeleton className="h-6 w-14" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Available stock: a search, then rows. */
function StockSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-11 w-full rounded-xl" />
      {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 w-full rounded-2xl" />)}
    </div>
  );
}

/** The dashboard: its dark menu on a computer, its top bar on a phone, a page of figures. */
function DashboardSkeleton() {
  return (
    <div className="flex h-full">
      <div className="hidden w-64 shrink-0 bg-slate-900 lg:block" />
      <div className="min-w-0 flex-1">
        <div className="flex h-14 items-center gap-3 border-b bg-white px-4 lg:hidden">
          <Skeleton className="h-8 w-8 rounded-xl" />
          <Skeleton className="h-4 w-32" />
        </div>
        <FactoryPageSkeleton />
      </div>
    </div>
  );
}
