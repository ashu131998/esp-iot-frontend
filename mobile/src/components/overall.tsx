/**
 * An app's Overall page for a client with several plants (/overall/<app>, the website's OverallScreen): every plant
 * together on top, then one row per plant, which opens the app for that plant. Only plant-wise and overall figures:
 * no lines, machines or people (the owner, 2026-12-20: "only plant wise and overall data in that, no linewise
 * machinewise in overall"). A total that would leave a plant out is never shown: it waits for every plant.
 */
import { Layers } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { sumTodayCounts } from '@/lib/attendance';
import { plantsHref, type AppTile } from '@/lib/dashboard-app';
import { formatInt, formatPercent } from '@/lib/format';
import { qtyText } from '@/lib/ims/stock-view';
import { overallFigures, plantFigures, sumByUnit, type AppPlant } from '@/lib/plants';

import { APP_NAME } from '~/lib/app-names';
import type { CompanyPlants } from '~/lib/company-plants';
import { useT } from '~/lib/i18n';
import { useAlertsOverall, useDashboardOverall, useStockOverall, useTeamOverall } from '~/lib/overall';

import { OpenProblem, PlantRows, PlantsHeading, useBack, useOpenPlant, type RowFigures } from './plants';
import { NumberTile, NumberTiles, SummaryCard } from './simple';
import { Screen } from './ui';

type OverallProps = { company: CompanyPlants & { sessionPlant: string } };

/** What a total says while a plant has not answered. */
function useWaitingWords(anyFailed: boolean): string {
  const { t } = useT();
  return anyFailed ? t('A plant did not answer. The total waits for it.') : t('Loading…');
}

function OverallFrame({ app, company, summary, row }: OverallProps & {
  app: AppTile;
  summary: ReactNode;
  row: (plant: AppPlant, index: number) => RowFigures | null | 'failed';
}) {
  const { t } = useT();
  const back = useBack(plantsHref(app));
  const { open, opening, failed, cover } = useOpenPlant(app, company.sessionPlant, company.plants);
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.page}>
        <PlantsHeading title={`${t(APP_NAME[app])} · ${t('Overall')}`} logo={company.logo} backLabel={t('Plants')} onBack={back} />
        <View accessibilityLabel={t('All plants')} style={{ gap: 12 }}>{summary}</View>
        <PlantRows plants={company.plants} row={(p, i) => row(p as AppPlant, i)} onOpen={open} opening={opening} />
        {failed ? <OpenProblem /> : null}
      </ScrollView>
      {cover}
    </Screen>
  );
}

/** The Dashboard's Overall: every plant's machines now and this shift's availability, and all of them together. */
function DashboardOverall({ company }: OverallProps) {
  const { t, locale } = useT();
  const answers = useDashboardOverall(company.plants);
  const total = overallFigures(answers.map((a) => a.data));
  const waiting = useWaitingWords(answers.some((a) => a.isError));
  const machines = (running: number, all: number) => t('{running} of {total} machines running', { running: formatInt(running, locale), total: formatInt(all, locale) });
  return (
    <OverallFrame
      app="dashboard"
      company={company}
      summary={(
        <>
          <SummaryCard
            tone={!total ? 'idle' : total.stopped > 0 ? 'warn' : 'good'}
            icon={(c) => <Layers size={20} color={c} />}
            title={total ? machines(total.running, total.total) : t('All plants')}
            subtitle={total ? t('All plants, now') : waiting}
          />
          {total ? (
            <NumberTiles>
              <NumberTile label={t('Running')} value={formatInt(total.running, locale)} tone="good" />
              <NumberTile label={t('Stopped')} value={formatInt(total.stopped, locale)} tone={total.stopped > 0 ? 'bad' : 'idle'} />
              <NumberTile label={t('No signal')} value={formatInt(total.noSignal, locale)} tone={total.noSignal > 0 ? 'warn' : 'idle'} />
              <NumberTile label={t('Availability this shift')} value={formatPercent(total.availability, locale)} />
            </NumberTiles>
          ) : null}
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
function AlertsOverall({ company }: OverallProps) {
  const { t, tn, locale } = useT();
  const counts = useAlertsOverall();
  const of = (plantId: string) => counts.data?.plants.find((p) => p.factory_id === plantId) ?? { unread: 0, last_24h: 0 };
  const shown = company.plants.map((p) => of(p.factory_id));
  const unread = shown.reduce((s, p) => s + p.unread, 0);
  const lastDay = shown.reduce((s, p) => s + p.last_24h, 0);
  const waiting = useWaitingWords(counts.isError);
  return (
    <OverallFrame
      app="alerts"
      company={company}
      summary={(
        <>
          <SummaryCard
            tone={!counts.data ? 'idle' : unread > 0 ? 'bad' : 'good'}
            badge={counts.data && unread > 0 ? unread : undefined}
            title={!counts.data ? t('All plants') : unread > 0 ? tn(unread, '{count} new alert', '{count} new alerts') : t('No new alerts')}
            subtitle={counts.data ? t('All plants, now') : waiting}
          />
          {counts.data ? (
            <NumberTiles>
              <NumberTile label={t('New alerts')} value={formatInt(unread, locale)} tone={unread > 0 ? 'bad' : 'idle'} />
              <NumberTile label={t('Last 24 hours')} value={formatInt(lastDay, locale)} />
            </NumberTiles>
          ) : null}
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
function StockOverall({ company }: OverallProps) {
  const { t, locale } = useT();
  const answers = useStockOverall(company.plants);
  const ready = answers.length > 0 && answers.every((a) => a.data);
  const total = ready ? sumByUnit(answers.map((a) => a.data ?? [])) : null;
  const waiting = useWaitingWords(answers.some((a) => a.isError));
  const amount = (units: ReadonlyArray<{ unit: string; qty: number | null }>) => {
    const counted = units.filter((u) => u.qty !== null && u.qty > 0);
    return counted.length ? counted.map((u) => `${qtyText(u.qty, locale)} ${u.unit}`).join(' · ') : null;
  };
  const totalAmount = total ? amount(total) : null;
  return (
    <OverallFrame
      app="stock"
      company={company}
      summary={(
        <>
          <SummaryCard
            tone={!total ? 'idle' : 'good'}
            icon={(c) => <Layers size={20} color={c} />}
            title={!total ? t('All plants') : totalAmount ? t('In stock: {amount}', { amount: totalAmount }) : t('Nothing in stock yet.')}
            subtitle={total ? t('All plants, now') : waiting}
          />
          {total && total.length > 0 ? (
            <NumberTiles>
              {total.map((u) => <NumberTile key={u.unit} label={t('In stock ({unit})', { unit: u.unit })} value={qtyText(u.qty, locale)} />)}
            </NumberTiles>
          ) : null}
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
function TeamOverall({ company }: OverallProps) {
  const { t, tn, locale } = useT();
  const answers = useTeamOverall(company.plants);
  const ready = answers.length > 0 && answers.every((a) => a.data);
  const total = ready ? sumTodayCounts(answers.flatMap((a) => (a.data ? [a.data] : []))).counts : null;
  const waiting = useWaitingWords(answers.some((a) => a.isError));
  const inOf = (inside: number, all: number) => tn(all, '{in} of {count} worker is in', '{in} of {count} workers are in', { in: formatInt(inside, locale) });
  return (
    <OverallFrame
      app="attendance"
      company={company}
      summary={(
        <>
          <SummaryCard
            tone={!total ? 'idle' : total.exit_missing > 0 ? 'bad' : total.in > 0 ? 'good' : 'idle'}
            badge={total ? total.in : undefined}
            title={total ? inOf(total.in, total.total) : t('All plants')}
            subtitle={total ? t('All plants, now') : waiting}
          />
          {total ? (
            <NumberTiles>
              <NumberTile label={t('In now')} value={formatInt(total.in, locale)} tone="good" />
              <NumberTile label={t('Left')} value={formatInt(total.left, locale)} tone="idle" />
              <NumberTile label={t('Not come')} value={formatInt(total.not_come, locale)} tone={total.not_come > 0 ? 'warn' : 'idle'} />
              <NumberTile label={t('Exit missing')} value={formatInt(total.exit_missing, locale)} tone={total.exit_missing > 0 ? 'bad' : 'idle'} />
            </NumberTiles>
          ) : null}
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
export function OverallScreen({ app, company }: OverallProps & { app: AppTile }) {
  if (app === 'alerts') return <AlertsOverall company={company} />;
  if (app === 'stock') return <StockOverall company={company} />;
  if (app === 'attendance') return <TeamOverall company={company} />;
  return <DashboardOverall company={company} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: 20, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 32 },
});
