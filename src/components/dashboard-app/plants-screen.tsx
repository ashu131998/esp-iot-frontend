'use client';

import { useQueries, useQuery } from '@tanstack/react-query';
import { ChevronRight, Factory as FactoryIcon, Layers } from 'lucide-react';
import { useState } from 'react';

import { DashboardAppMark } from '@/components/dashboard-app/app-mark';
import { APP_LOOK } from '@/components/dashboard-app/app-look';
import { AppSkeleton, AppSwitchCover, AppSwitchLink } from '@/components/dashboard-app/app-switch';
import { tileGrid } from '@/components/dashboard-app/home-screen';
import { LanguageToggle } from '@/components/ui/language-toggle';
import { ListEmpty, ListGroup, NumberTile, NumberTiles, SummaryCard } from '@/components/ui/simple';
import { alertsApi } from '@/lib/alerts-app/api';
import { api } from '@/lib/api';
import { attendanceKeys, retryAttendance, sumTodayCounts } from '@/lib/attendance';
import { APP_HOME, TILE_HREF, overallHref, plantsHref, type AppTile } from '@/lib/dashboard-app';
import { formatInt } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { imsApi, retryImsCall } from '@/lib/ims/api';
import { qtyText } from '@/lib/ims/stock-view';
import { useNavigate } from '@/lib/navigation-context';
import { openPlant } from '@/lib/plant-switch';
import { overallFigures, plantFigures, sumByUnit, type Plant } from '@/lib/plants';
import { currentShiftWindow } from '@/lib/shifts';
import type { Shift } from '@/lib/types';
import { cn, formatPercent } from '@/lib/utils';

/** How often an Overall page asks again for each plant's figures. */
export const OVERALL_REFRESH_MS = 60_000;

/** A plant with its shifts (lib/server/plants.ts): the dashboard's Overall figures are for each plant's own shift now. */
export interface ShiftPlant extends Plant {
  shifts: Shift[];
}

/** Each app by its name on the cards and Overall pages. */
function useAppName(app: AppTile): string {
  const { t } = useT();
  return app === 'alerts' ? t('Alerts') : app === 'dashboard' ? t('Dashboard') : app === 'stock' ? t('Stock') : t('Team');
}

/**
 * Opening a plant from a card or a row: at once for the plant the session is at; for another, the app's skeleton
 * covers the screen while the session moves there (lib/plant-switch.ts). `failed`: the plant could not be opened.
 */
function useOpenPlant(app: AppTile, sessionPlant: string) {
  const navigate = useNavigate();
  const [opening, setOpening] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const open = (plantId: string) => {
    if (opening) return;
    setFailed(false);
    setOpening(plantId);
    openPlant(plantId, TILE_HREF[app], { sessionPlant, go: navigate }).catch(() => {
      setOpening(null);
      setFailed(true);
    });
  };
  // another plant: the app as it loads, over the whole screen, until the new page is here
  const cover = opening && opening !== sessionPlant ? (
    <div className="fixed inset-0 z-[70] overflow-hidden bg-background" aria-busy="true" role="status" data-plant-opening={opening}>
      <AppSkeleton app={app} />
    </div>
  ) : null;
  return { open, opening, failed, cover };
}

/** The page's heading: the company's logo or our mark, the way back, and what the page is. */
function Heading({ title, companyName, logoSrc, back, backLabel }: { title: string; companyName: string; logoSrc: string | null; back: string; backLabel: string }) {
  return (
    <header className="flex items-center gap-3">
      {logoSrc ? (
        // eslint-disable-next-line @next/next/no-img-element -- small same-origin logo, no optimiser on Workers
        <img src={logoSrc} alt="" height={40} className="h-10 max-w-[8rem] object-contain" />
      ) : (
        <DashboardAppMark className="h-10 w-10" />
      )}
      <div className="min-w-0 flex-1">
        <AppSwitchLink href={back} className="text-xs font-medium uppercase tracking-wide text-primary hover:underline">‹ {backLabel}</AppSwitchLink>
        <h1 className="truncate text-xl font-semibold text-foreground">{title}</h1>
      </div>
      {companyName && <p className="hidden min-w-0 max-w-[40%] truncate text-sm text-muted sm:block">{companyName}</p>}
    </header>
  );
}

function OpenProblem() {
  const { t } = useT();
  return <p className="text-sm text-red-600" role="alert">{t('Could not open that plant. Try again.')}</p>;
}

/**
 * The page that comes after an app's tile for a client with several plants (the owner, 2026-12-20: "new pages: just
 * coming aftr the 4 apps, showing cards for different plants, and one card of overall summary"): an Overall card, then
 * a card for each plant that has the app, each an icon and a name as the app tiles are (no text under them). A plant's
 * card opens the app for that plant; Overall, every plant side by side.
 */
export function PlantsScreen({ app, companyName, logoSrc, plants, sessionPlant }: {
  app: AppTile;
  companyName: string;
  logoSrc: string | null;
  plants: Plant[];
  /** The plant the session is at: its card opens at once, another's moves the session there first. */
  sessionPlant: string;
}) {
  const { t } = useT();
  const name = useAppName(app);
  const { open, opening, failed, cover } = useOpenPlant(app, sessionPlant);
  const card = 'group flex min-h-28 w-full items-center gap-4 rounded-3xl bg-white p-5 text-left shadow-sm ring-1 ring-gray-100 transition hover:shadow-md active:scale-[0.99] disabled:opacity-60 md:min-h-52 md:flex-col md:items-start md:justify-between md:p-6';
  const icon = 'grid h-16 w-16 shrink-0 place-items-center rounded-2xl md:h-20 md:w-20';
  // a plant's name in full, on up to two lines inside its card (a long name never runs out of it: 2026-12-20)
  const label = 'min-w-0 flex-1 line-clamp-2 break-words text-xl font-semibold leading-tight text-foreground [overflow-wrap:anywhere] md:w-full md:flex-none md:text-2xl';
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <AppSwitchCover here="plants" />
      {cover}
      <Heading title={name} companyName={companyName} logoSrc={logoSrc} back={APP_HOME} backLabel={t('All apps')} />
      <nav aria-label={t('Plants')} className={cn('mt-6 grid gap-4', tileGrid(plants.length + 1))}>
        <AppSwitchLink href={overallHref(app)} data-plant="overall" className={card}>
          <span className={cn(icon, APP_LOOK[app].tint)}><Layers className="h-8 w-8 md:h-10 md:w-10" aria-hidden /></span>
          <span className={label}>{t('Overall')}</span>
        </AppSwitchLink>
        {plants.map((p) => (
          <button key={p.factory_id} type="button" data-plant={p.factory_id} disabled={opening !== null} onClick={() => open(p.factory_id)} className={card}>
            <span className={cn(icon, 'bg-slate-100 text-slate-700')}><FactoryIcon className="h-8 w-8 md:h-10 md:w-10" aria-hidden /></span>
            <span className={label}>{p.name}</span>
          </button>
        ))}
      </nav>
      {failed && <div className="mt-4"><OpenProblem /></div>}
      <div className="mt-auto flex justify-center pt-10">
        <LanguageToggle />
      </div>
    </div>
  );
}

/** What a plant's row of an Overall page says: a line under its name, a figure at its end, and whether it needs a look. */
interface RowFigures {
  line: string;
  value?: string;
  valueLabel?: string;
  bad?: boolean;
}

/**
 * An Overall page's frame: the heading, every plant together on top (`summary`), then one row per plant, which opens
 * the app for that plant. Only plant-wise and overall figures here: no lines, machines or people (the owner,
 * 2026-12-20: "only plant wise and overall data in that, no linewise machinewise in overall").
 */
function OverallFrame({ app, companyName, logoSrc, plants, sessionPlant, summary, row }: {
  app: AppTile;
  companyName: string;
  logoSrc: string | null;
  plants: Plant[];
  sessionPlant: string;
  summary: React.ReactNode;
  /** A plant's figures (null: on their way; 'failed': it did not answer). */
  row: (plant: Plant, index: number) => RowFigures | null | 'failed';
}) {
  const { t } = useT();
  const name = useAppName(app);
  const { open, opening, failed, cover } = useOpenPlant(app, sessionPlant);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <AppSwitchCover here="overall" />
      {cover}
      <Heading title={`${name} · ${t('Overall')}`} companyName={companyName} logoSrc={logoSrc} back={plantsHref(app)} backLabel={t('Plants')} />
      <section aria-label={t('All plants')} className="space-y-3">{summary}</section>
      <ListGroup title={t('Plants')} count={plants.length}>
        {plants.length === 0 && <ListEmpty>{t('No plant has this app yet.')}</ListEmpty>}
        {plants.map((plant, i) => {
          const figures = row(plant, i);
          const known = figures && figures !== 'failed' ? figures : null;
          return (
            <button
              key={plant.factory_id}
              type="button"
              data-plant={plant.factory_id}
              disabled={opening !== null}
              onClick={() => open(plant.factory_id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-gray-50 active:bg-gray-100 disabled:opacity-60"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                <FactoryIcon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground">{plant.name}</span>
                <span className={cn('block truncate text-sm', known?.bad ? 'text-red-600' : 'text-muted')}>
                  {known ? known.line : figures === 'failed' ? t('Could not load this plant.') : t('Loading…')}
                </span>
              </span>
              {known?.value !== undefined && (
                <span className="shrink-0 text-right">
                  <span className="block text-base font-semibold tabular-nums text-foreground">{known.value}</span>
                  {known.valueLabel && <span className="block text-[11px] text-muted">{known.valueLabel}</span>}
                </span>
              )}
              <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden />
            </button>
          );
        })}
      </ListGroup>
      {failed && <OpenProblem />}
    </div>
  );
}

type OverallProps = { companyName: string; logoSrc: string | null; plants: ShiftPlant[]; sessionPlant: string };

/** What a total says while a plant has not answered: a total that leaves a plant out is never shown. */
function useWaitingWords(anyFailed: boolean): string {
  const { t } = useT();
  return anyFailed ? t('A plant did not answer. The total waits for it.') : t('Loading…');
}

/** The Dashboard's Overall: every plant's machines now and this shift's availability, and all of them together. */
function DashboardOverall(props: OverallProps) {
  const { t, locale } = useT();
  const answers = useQueries({
    queries: props.plants.map((p) => ({
      queryKey: ['overall-dashboard', p.factory_id],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        // each plant's own shift now (plants can work different shifts)
        const now = new Date();
        const shift = currentShiftWindow(p.shifts, now);
        const a = await api.availability(p.factory_id, { from: shift.from.toISOString(), to: now.toISOString() }, { signal });
        return a.machines;
      },
      refetchInterval: OVERALL_REFRESH_MS,
      retry: 1,
    })),
  });
  const total = overallFigures(answers.map((a) => a.data));
  const waiting = useWaitingWords(answers.some((a) => a.isError));
  const machines = (running: number, all: number) => t('{running} of {total} machines running', { running: formatInt(running, locale), total: formatInt(all, locale) });
  return (
    <OverallFrame
      app="dashboard"
      {...props}
      summary={(
        <>
          <SummaryCard
            tone={!total ? 'idle' : total.stopped > 0 ? 'warn' : 'good'}
            icon={<Layers className="h-5 w-5" aria-hidden />}
            title={total ? machines(total.running, total.total) : t('All plants')}
            subtitle={total ? t('All plants, now') : waiting}
          />
          {total && (
            <NumberTiles>
              <NumberTile label={t('Running')} value={formatInt(total.running, locale)} tone="good" />
              <NumberTile label={t('Stopped')} value={formatInt(total.stopped, locale)} tone={total.stopped > 0 ? 'bad' : 'idle'} />
              <NumberTile label={t('No signal')} value={formatInt(total.noSignal, locale)} tone={total.noSignal > 0 ? 'warn' : 'idle'} />
              <NumberTile label={t('Availability this shift')} value={formatPercent(total.availability, locale)} />
            </NumberTiles>
          )}
        </>
      )}
      row={(_plant, i) => {
        const figures = plantFigures(answers[i]?.data);
        if (!figures) return answers[i]?.isError ? 'failed' : null;
        let line = machines(figures.running, figures.total);
        if (figures.stopped > 0) line += ` · ${t('{count} stopped', { count: formatInt(figures.stopped, locale) })}`;
        if (figures.noSignal > 0) line += ` · ${t('{count} no signal', { count: formatInt(figures.noSignal, locale) })}`;
        return { line, value: formatPercent(figures.availability, locale), valueLabel: t('Availability'), bad: figures.stopped > 0 };
      }}
    />
  );
}

/** The Alerts' Overall: how many new alerts each plant has for this person, and how many came in the last 24 hours. */
function AlertsOverall(props: OverallProps) {
  const { t, tn, locale } = useT();
  const counts = useQuery({
    queryKey: ['overall-alerts'],
    queryFn: ({ signal }) => alertsApi.byPlant(signal),
    refetchInterval: OVERALL_REFRESH_MS,
    retry: 1,
  });
  const of = (plantId: string) => counts.data?.plants.find((p) => p.factory_id === plantId) ?? { unread: 0, last_24h: 0 };
  const shown = props.plants.map((p) => of(p.factory_id));
  const unread = shown.reduce((s, p) => s + p.unread, 0);
  const lastDay = shown.reduce((s, p) => s + p.last_24h, 0);
  const waiting = useWaitingWords(counts.isError);
  return (
    <OverallFrame
      app="alerts"
      {...props}
      summary={(
        <>
          <SummaryCard
            tone={!counts.data ? 'idle' : unread > 0 ? 'bad' : 'good'}
            badge={counts.data && unread > 0 ? unread : undefined}
            title={!counts.data ? t('All plants') : unread > 0 ? tn(unread, '{count} new alert', '{count} new alerts') : t('No new alerts')}
            subtitle={counts.data ? t('All plants, now') : waiting}
          />
          {counts.data && (
            <NumberTiles>
              <NumberTile label={t('New alerts')} value={formatInt(unread, locale)} tone={unread > 0 ? 'bad' : 'idle'} />
              <NumberTile label={t('Last 24 hours')} value={formatInt(lastDay, locale)} />
            </NumberTiles>
          )}
        </>
      )}
      row={(plant) => {
        if (!counts.data) return counts.isError ? 'failed' : null;
        const c = of(plant.factory_id);
        return {
          line: tn(c.last_24h, '{count} alert in the last 24 hours', '{count} alerts in the last 24 hours'),
          value: formatInt(c.unread, locale),
          valueLabel: t('New'),
          bad: c.unread > 0,
        };
      }}
    />
  );
}

/** The Stock's Overall: what each plant has in stock by unit, and the same units added up. Units are never added to each other. */
function StockOverall(props: OverallProps) {
  const { t, locale } = useT();
  const answers = useQueries({
    queries: props.plants.map((p) => ({
      queryKey: ['overall-stock', p.factory_id],
      queryFn: async ({ signal }: { signal: AbortSignal }) => (await imsApi.stock(p.factory_id, 'limit=1', null, signal)).totals.by_unit,
      refetchInterval: OVERALL_REFRESH_MS,
      retry: retryImsCall,
    })),
  });
  const ready = answers.length > 0 && answers.every((a) => a.data);
  const total = ready ? sumByUnit(answers.map((a) => a.data ?? [])) : null;
  const waiting = useWaitingWords(answers.some((a) => a.isError));
  const amount = (units: ReadonlyArray<{ unit: string; qty: number | null }>) => {
    const counted = units.filter((u) => u.qty !== null && u.qty > 0);
    return counted.length ? counted.map((u) => `${qtyText(u.qty, locale)} ${u.unit}`).join(' · ') : null;
  };
  return (
    <OverallFrame
      app="stock"
      {...props}
      summary={(
        <>
          <SummaryCard
            tone={!total ? 'idle' : 'good'}
            icon={<Layers className="h-5 w-5" aria-hidden />}
            title={!total ? t('All plants') : (amount(total) ? t('In stock: {amount}', { amount: amount(total) as string }) : t('Nothing in stock yet.'))}
            subtitle={total ? t('All plants, now') : waiting}
          />
          {total && total.length > 0 && (
            <NumberTiles>
              {total.map((u) => <NumberTile key={u.unit} label={t('In stock ({unit})', { unit: u.unit })} value={qtyText(u.qty, locale)} />)}
            </NumberTiles>
          )}
        </>
      )}
      row={(_plant, i) => {
        const units = answers[i]?.data;
        if (!units) return answers[i]?.isError ? 'failed' : null;
        return { line: amount(units) ?? t('Nothing in stock yet.') };
      }}
    />
  );
}

/** The Team's Overall: how many workers are in at each plant now (and who left, has not come, or has an exit missing), and all plants together. */
function TeamOverall(props: OverallProps) {
  const { t, tn, locale } = useT();
  const answers = useQueries({
    queries: props.plants.map((p) => ({
      queryKey: attendanceKeys.today(p.factory_id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.attendanceToday(p.factory_id, { signal }),
      refetchInterval: OVERALL_REFRESH_MS,
      retry: retryAttendance,
    })),
  });
  const ready = answers.length > 0 && answers.every((a) => a.data);
  const total = ready ? sumTodayCounts(answers.flatMap((a) => (a.data ? [a.data] : []))).counts : null;
  const waiting = useWaitingWords(answers.some((a) => a.isError));
  const inOf = (inside: number, all: number) => tn(all, '{in} of {count} worker is in', '{in} of {count} workers are in', { in: formatInt(inside, locale) });
  return (
    <OverallFrame
      app="attendance"
      {...props}
      summary={(
        <>
          <SummaryCard
            tone={!total ? 'idle' : total.exit_missing > 0 ? 'bad' : total.in > 0 ? 'good' : 'idle'}
            badge={total ? total.in : undefined}
            title={total ? inOf(total.in, total.total) : t('All plants')}
            subtitle={total ? t('All plants, now') : waiting}
          />
          {total && (
            <NumberTiles>
              <NumberTile label={t('In now')} value={formatInt(total.in, locale)} tone="good" />
              <NumberTile label={t('Left')} value={formatInt(total.left, locale)} tone="idle" />
              <NumberTile label={t('Not come')} value={formatInt(total.not_come, locale)} tone={total.not_come > 0 ? 'warn' : 'idle'} />
              <NumberTile label={t('Exit missing')} value={formatInt(total.exit_missing, locale)} tone={total.exit_missing > 0 ? 'bad' : 'idle'} />
            </NumberTiles>
          )}
        </>
      )}
      row={(_plant, i) => {
        const today = answers[i]?.data;
        if (!today) return answers[i]?.isError ? 'failed' : null;
        const { counts } = today;
        if (counts.total === 0) return { line: today.terminals.length === 0 ? t('No terminal yet') : t('No worker registered yet') };
        let line = inOf(counts.in, counts.total);
        if (counts.not_come > 0) line += ` · ${tn(counts.not_come, '{count} has not come', '{count} have not come')}`;
        if (counts.exit_missing > 0) line += ` · ${tn(counts.exit_missing, '{count} exit is missing', '{count} exits are missing')}`;
        return { line, value: formatInt(counts.in, locale), valueLabel: t('In now'), bad: counts.exit_missing > 0 };
      }}
    />
  );
}

/** An app's Overall page: every plant side by side, and all of them together. */
export function OverallScreen({ app, ...props }: OverallProps & { app: AppTile }) {
  if (app === 'alerts') return <AlertsOverall {...props} />;
  if (app === 'stock') return <StockOverall {...props} />;
  if (app === 'attendance') return <TeamOverall {...props} />;
  return <DashboardOverall {...props} />;
}
