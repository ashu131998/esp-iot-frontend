'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ChevronRight, Download } from 'lucide-react';
import { useState } from 'react';

import { LoadProblem, MonthFilter, failureWords } from '@/components/attendance-app/parts';
import { MonthSkeleton } from '@/components/attendance-app/skeletons';
import { useTeam } from '@/components/attendance-app/team-context';
import { AppLink } from '@/components/ui/app-link';
import { Button } from '@/components/ui/button';
import { ListEmpty, ListGroup, NumberTile, NumberTiles } from '@/components/ui/simple';
import { api } from '@/lib/api';
import {
  attendanceKeys, monthCsvName, monthCsvRows, monthName, monthOfChoice, retryAttendance, totalHoursText, type MonthChoice, type MonthRow,
} from '@/lib/attendance';
import { workerHref } from '@/lib/attendance-app';
import { buildCsv, downloadCsv } from '@/lib/export-csv';
import { formatInt } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { JUST_FETCHED_MS } from '@/lib/query-freshness';
import { cn } from '@/lib/utils';

/**
 * The month's sheet (the Team app's fourth tab): pick a month, then one row per worker with the days they were
 * present and their hours, and the totals. A worker whose month has days that are not whole (an exit or an entry
 * missing) says so: those days are left out of the hours until someone completes them under To fix.
 *
 * Download makes a file of the same sheet. It is built from the answer of the download call alone, which is the
 * call the audit log records, so the file is the screen, figure for figure.
 */
export function TeamMonth() {
  const { factoryId, base } = useTeam();
  const { t, tn, locale } = useT();
  const [choice, setChoice] = useState<MonthChoice>({ kind: 'this' });
  const month = monthOfChoice(choice);
  const query = useQuery({
    queryKey: attendanceKeys.month(factoryId, month),
    queryFn: ({ signal }) => api.attendanceMonth(factoryId, month, { signal }),
    placeholderData: keepPreviousData,
    staleTime: JUST_FETCHED_MS,
    refetchOnWindowFocus: true,
    retry: retryAttendance,
  });
  const download = useMutation({
    mutationFn: () => api.attendanceMonthDownload(factoryId, month),
    onSuccess: (sheet) => {
      const headers = [t('Employee code'), t('Name'), t('Days present'), t('Hours'), t('Minutes'), t('Days not complete')];
      downloadCsv(buildCsv(headers, monthCsvRows(sheet, t('Total'))), monthCsvName(factoryId, sheet.month));
    },
  });
  const data = query.data;
  const stale = query.isPlaceholderData;
  return (
    <div className="space-y-5">
      <MonthFilter choice={choice} month={month} onChoose={(next) => { download.reset(); setChoice(next); }} />

      {!data && (query.isError
        ? <LoadProblem error={query.error} words={t('Could not load the month.')} onRetry={() => query.refetch()} />
        : <MonthSkeleton />)}

      {data && (
        <div className={cn('space-y-5 transition-opacity', stale && 'opacity-60')} aria-busy={stale}>
          <NumberTiles>
            <NumberTile label={t('Workers')} value={formatInt(data.totals.workers, locale)} />
            <NumberTile label={t('Days present')} value={formatInt(data.totals.days_present, locale)} />
            <NumberTile label={t('Hours')} value={totalHoursText(data.totals, t)} />
            {data.totals.incomplete_days > 0 && (
              <NumberTile label={t('Days not complete')} value={formatInt(data.totals.incomplete_days, locale)} tone="bad" hint={t('Left out of the hours')} />
            )}
          </NumberTiles>

          <ListGroup
            title={monthName(data.month, locale)}
            count={data.rows.length}
            action={(
              // Not on phones: a file is for a computer (as every other download here).
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="hidden sm:inline-flex"
                disabled={download.isPending || stale || data.rows.length === 0}
                onClick={() => download.mutate()}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {download.isPending ? t('Exporting…') : t('Download')}
              </Button>
            )}
          >
            {data.rows.length === 0
              ? <ListEmpty>{t('No workers yet.')}</ListEmpty>
              : data.rows.map((row) => <SheetRow key={row.worker_id} row={row} href={workerHref(base, row.worker_id, data.month)} />)}
            {data.rows.length > 0 && (
              <div className="flex items-center gap-3 bg-slate-50 px-4 py-3.5" data-total>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">{t('Total')}</p>
                  <p className="text-sm text-muted">{tn(data.totals.days_present, '{count} day present', '{count} days present')}</p>
                </div>
                <span className="shrink-0 pr-7 text-base font-semibold tabular-nums text-foreground">{totalHoursText(data.totals, t)}</span>
              </div>
            )}
          </ListGroup>
          {download.isError && <p className="text-sm text-red-600" role="alert">{failureWords(download.error, t('Could not make the file. Try again.'))}</p>}
        </div>
      )}
    </div>
  );
}

/** A worker's row of the month: days present, hours, and how many days are not whole; opens their month. */
function SheetRow({ row, href }: { row: MonthRow; href: string }) {
  const { t, tn } = useT();
  return (
    <AppLink href={href} className={cn('flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 active:bg-gray-100', row.status !== 'active' && 'opacity-60')} data-worker={row.worker_id}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground">
          {row.name}
          {row.employee_code && <span className="ml-2 text-sm font-normal text-muted">{row.employee_code}</span>}
        </p>
        <p className="truncate text-sm text-muted">
          {tn(row.days_present, '{count} day present', '{count} days present')}
          {row.incomplete_days > 0 && <span className="font-medium text-red-600"> · {tn(row.incomplete_days, '{count} day not complete', '{count} days not complete')}</span>}
          {row.status !== 'active' && <span> · {t('Left the factory')}</span>}
        </p>
      </div>
      <span className="shrink-0 text-base font-semibold tabular-nums text-foreground">{totalHoursText(row, t)}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
    </AppLink>
  );
}
