'use client';

import { useMutation, useQueryClient, useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { Check, CheckCircle2, ImageOff, MinusCircle } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { LoadMore, ScrollTable } from '@/components/ui/load-more';
import { TableSkeleton } from '@/components/ui/page-skeletons';
import { QuerySuspense } from '@/components/ui/query-suspense';
import { Sheet } from '@/components/ui/sheet';
import { PhoneRows } from '@/components/ui/simple';
import { TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  blockKey, blocksQueryKey, gateWord, noSizeWord, photoWord, producedOf, type Block, type BlockState,
} from '@/lib/blocks';
import { inches, outlinePoints, pictureUrl, sizesWord } from '@/lib/cameras';
import { formatDateTime, formatDayMonth, formatFullDate, formatTime, formatTimeWithSeconds } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { SCROLL_STEP, nextOffset } from '@/lib/infinite';
import { useRefetchInterval } from '@/lib/refresh-context';
import { cn } from '@/lib/utils';

const REFRESH_MS = 30_000;

/**
 * A gangsaw's blocks, on its machine page (the owner, 2026-12-28: "i need table, showing its production, in queue block,
 * produced block, time of picture clicked and picture used for measurement"): the blocks waiting, the first that came
 * first, then what it has produced, the latest first. Each with the photo its size was measured from, when that was
 * taken, and its size in inches. A block opens its photo, large; the factory's admin or operator says there, or in the
 * row, that it is produced.
 */
export function GangsawBlocks({ factoryId, machineId }: { factoryId: string; machineId: string }) {
  return (
    <QuerySuspense fallback={<TableSkeleton rows={4} cols={6} />}>
      <BlocksCard factoryId={factoryId} machineId={machineId} />
    </QuerySuspense>
  );
}

/** What a row and the pop-up need to show a block and change what is said of it. */
interface Doing {
  factoryId: string;
  canWrite: boolean;
  /** The block something is being said of right now. */
  busy: string | null;
  say: (block: Block, state: BlockState) => void;
  open: (block: Block) => void;
}

export function BlocksCard({ factoryId, machineId }: { factoryId: string; machineId: string }) {
  const { t, tn, locale } = useT();
  const { canWriteFactory } = useAuth();
  const queryClient = useQueryClient();
  const refetchInterval = useRefetchInterval(REFRESH_MS);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useSuspenseInfiniteQuery({
    queryKey: blocksQueryKey(factoryId, machineId),
    queryFn: ({ pageParam, signal }) => api.machineBlocks(factoryId, machineId, { limit: SCROLL_STEP, offset: pageParam }, { signal }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => nextOffset(pages.reduce((n, p) => n + p.produced.length, 0), last.produced_total, last.produced.length),
    refetchInterval,
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: ({ block, state }: { block: Block; state: BlockState }) => api.setBlockState(factoryId, machineId, block, state),
    // waits for the table as it is now, so the row never shows the old state again; its pop-up closes (not another
    // block's, opened meanwhile)
    onSuccess: async (_, { block }) => {
      await queryClient.invalidateQueries({ queryKey: blocksQueryKey(factoryId, machineId) });
      setOpenKey((open) => (open === blockKey(block) ? null : open));
    },
  });

  const { queue, cameras, removed, removed_total: removedTotal } = data.pages[0];
  const produced = producedOf(data.pages);
  const producedTotal = data.pages.at(-1)?.produced_total ?? 0;
  const opened = openKey === null ? undefined : [...queue, ...produced, ...removed].find((b) => blockKey(b) === openKey);
  const gate = gateWord(cameras, t, (iso) => formatDateTime(iso, locale));
  const doing: Doing = {
    factoryId,
    canWrite: canWriteFactory,
    busy: save.isPending ? blockKey(save.variables.block) : null,
    say: (block, state) => save.mutate({ block, state }),
    open: (block) => { save.reset(); setOpenKey(blockKey(block)); },
  };

  return (
    <Card>
      <CardHeader
        title={t('Blocks')}
        description={`${tn(queue.length, '{count} block in the queue', '{count} blocks in the queue', { count: queue.length })} · ${t('{count} produced', { count: producedTotal })}`}
      />
      {gate && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{gate}</p>}
      {save.isError && !opened && <p className="mb-3 text-sm text-red-600">{(save.error as Error).message}</p>}

      <ScrollTable rowCount={queue.length + produced.length} className="hidden sm:block">
        <THead>
          <tr>
            <TH>{t('Photo')}</TH>
            <TH>{t('Photo taken')}</TH>
            <TH className="text-right">{t('Length (in)')}</TH>
            <TH className="text-right">{t('Width (in)')}</TH>
            <TH className="text-right">{t('Height (in)')}</TH>
            <TH>{t('Status')}</TH>
            {canWriteFactory && <TH />}
          </tr>
        </THead>
        <TBody>
          <GroupRow title={t('In queue')} count={queue.length} empty={t('No block is waiting.')} columns={canWriteFactory ? 7 : 6} />
          {queue.map((b, i) => <BlockRow key={blockKey(b)} block={b} place={i + 1} doing={doing} />)}
        </TBody>
        <TBody>
          <GroupRow title={t('Produced')} count={producedTotal} empty={t('Nothing produced yet.')} columns={canWriteFactory ? 7 : 6} />
          {produced.map((b) => <BlockRow key={blockKey(b)} block={b} doing={doing} />)}
        </TBody>
      </ScrollTable>

      <PhoneRows>
        <PhoneGroup title={t('In queue')} count={queue.length} empty={t('No block is waiting.')} />
        {queue.map((b, i) => <PhoneBlock key={blockKey(b)} block={b} place={i + 1} doing={doing} />)}
        <PhoneGroup title={t('Produced')} count={producedTotal} empty={t('Nothing produced yet.')} />
        {produced.map((b) => <PhoneBlock key={blockKey(b)} block={b} doing={doing} />)}
      </PhoneRows>

      <LoadMore
        shown={produced.length} total={producedTotal} hasMore={hasNextPage} loading={isFetchingNextPage}
        onMore={() => { if (!isFetchingNextPage) void fetchNextPage(); }}
      />

      {canWriteFactory && removedTotal > 0 && (
        <div className="mt-3 border-t border-gray-100 pt-3 text-sm">
          <button type="button" className="text-muted hover:underline" aria-expanded={showRemoved} onClick={() => setShowRemoved((v) => !v)}>
            {t('{count} taken out', { count: removedTotal })} · {showRemoved ? t('Hide') : t('Show')}
          </button>
          {showRemoved && (
            <ul className="mt-2 divide-y divide-gray-100">
              {removed.map((b) => (
                <li key={blockKey(b)} className="flex items-center gap-3 py-2">
                  <PhotoButton block={b} doing={doing} />
                  <BlockWords block={b} />
                  <Button size="sm" variant="secondary" disabled={doing.busy !== null} onClick={() => doing.say(b, 'queue')}>{t('Put back')}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {opened && (
        <Sheet title={t('Block')} size="lg" onClose={() => setOpenKey(null)}>
          <BlockDetails block={opened} place={queue.indexOf(opened) + 1} doing={doing} error={save.isError ? (save.error as Error).message : null} />
        </Sheet>
      )}
    </Card>
  );
}

/** The heading of a part of the table, and what stands there when it is empty. */
function GroupRow({ title, count, empty, columns }: { title: string; count: number; empty: string; columns: number }) {
  return (
    <>
      <tr>
        <th colSpan={columns} scope="colgroup" className="bg-slate-50 px-2 py-2 text-left text-sm font-semibold text-foreground sm:px-3">
          {title}<span className="font-normal text-muted"> · {count}</span>
        </th>
      </tr>
      {count === 0 && <tr><td colSpan={columns} className="px-2 py-4 text-sm text-muted sm:px-3">{empty}</td></tr>}
    </>
  );
}

function PhoneGroup({ title, count, empty }: { title: string; count: number; empty: string }) {
  return (
    <>
      <p className="bg-slate-50 px-4 py-2 text-sm font-semibold text-foreground">{title}<span className="font-normal text-muted"> · {count}</span></p>
      {count === 0 && <p className="px-4 py-4 text-sm text-muted">{empty}</p>}
    </>
  );
}

function BlockRow({ block, place, doing }: { block: Block; place?: number; doing: Doing }) {
  const { t } = useT();
  return (
    <TR data-block={blockKey(block)}>
      <TD><PhotoButton block={block} doing={doing} /></TD>
      <TD>{block.photo ? <When iso={block.photo.taken_at} /> : '—'}</TD>
      {block.measured ? (
        [block.length_mm, block.width_mm, block.height_mm].map((mm, i) => (
          <TD key={i} className="text-right font-medium tabular-nums">{inches(mm) ?? '—'}</TD>
        ))
      ) : (
        <td colSpan={3} className="px-2 py-3 text-center text-muted sm:px-3">{noSizeWord(block, t)}</td>
      )}
      <TD><Status block={block} place={place} /></TD>
      {doing.canWrite && (
        <TD className="text-right">
          {block.state === 'queue' && (
            <Button size="sm" variant="secondary" className="whitespace-nowrap" disabled={doing.busy !== null} onClick={() => doing.say(block, 'produced')}>
              {doing.busy === blockKey(block) ? t('Saving…') : t('Mark as produced')}
            </Button>
          )}
        </TD>
      )}
    </TR>
  );
}

/** On a phone: a block in one row; a tap opens its photo, where it is said to be produced. */
function PhoneBlock({ block, place, doing }: { block: Block; place?: number; doing: Doing }) {
  return (
    <button type="button" data-block={blockKey(block)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-gray-100" onClick={() => doing.open(block)}>
      <BlockPhoto factoryId={doing.factoryId} block={block} small />
      <BlockWords block={block} />
      <Status block={block} place={place} brief />
    </button>
  );
}

/** Its size, and when the photo was taken. */
function BlockWords({ block }: { block: Block }) {
  const { t, locale } = useT();
  const size = block.measured ? sizesWord(block, t) : null;
  return (
    <span className="min-w-0 flex-1">
      <span className={cn('block tabular-nums', size ? 'font-medium text-foreground' : 'text-muted')}>{size ?? noSizeWord(block, t)}</span>
      <span className="block text-sm text-muted">{block.photo ? formatDateTime(block.photo.taken_at, locale) : t('No photo')}</span>
    </span>
  );
}

/**
 * Its place in the queue, or that it is produced and since when. The part of the table it is in says "In queue" and
 * "Produced" already, so a row does not say it again. `brief`: on a phone, without the time (a tap tells it).
 */
function Status({ block, place, brief = false }: { block: Block; place?: number; brief?: boolean }) {
  const { t } = useT();
  if (block.state === 'queue') {
    return <Badge className="shrink-0 whitespace-nowrap bg-amber-50 text-amber-800">{t('No. {n}', { n: place ?? 0 })}</Badge>;
  }
  const Icon = block.state === 'produced' ? CheckCircle2 : MinusCircle;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <Icon
        className={cn('h-5 w-5 shrink-0', block.state === 'produced' ? 'text-emerald-600' : 'text-gray-400')} role="img"
        aria-label={block.state === 'produced' ? t('Produced') : t('Taken out')}
      />
      {!brief && block.state_at && <When iso={block.state_at} />}
    </span>
  );
}

/** A day and a time; where there is no room for both on one line (a small laptop), the time goes under the day. */
function When({ iso }: { iso: string }) {
  const { locale } = useT();
  return (
    <span>
      <span className="whitespace-nowrap">{formatDayMonth(iso, locale)},</span>{' '}
      <span className="whitespace-nowrap">{formatTime(iso, locale)}</span>
    </span>
  );
}

function PhotoButton({ block, doing }: { block: Block; doing: Doing }) {
  const { t } = useT();
  return (
    <button type="button" className="block shrink-0 rounded-md" aria-label={t('Open the photo')} onClick={() => doing.open(block)}>
      <BlockPhoto factoryId={doing.factoryId} block={block} small />
    </button>
  );
}

/** A block's photo, with the outline its size was measured by drawn on it. `small`: in a row, its small copy. */
export function BlockPhoto({ factoryId, block, small = false }: { factoryId: string; block: Block; small?: boolean }) {
  const { t } = useT();
  const { photo } = block;
  if (!photo) {
    return (
      <span className={cn('flex shrink-0 items-center justify-center bg-slate-100 text-muted', small ? 'h-12 w-16 rounded-md' : 'aspect-[4/3] w-full rounded-xl')}>
        <ImageOff className={small ? 'h-5 w-5' : 'h-8 w-8'} role="img" aria-label={t('No photo')} />
      </span>
    );
  }
  const outline = outlinePoints(photo);
  const [w, h] = [photo.width ?? 1600, photo.height ?? 1200];
  return (
    <span className={cn('relative block shrink-0 overflow-hidden bg-slate-900', small ? 'h-12 w-16 rounded-md' : 'w-full rounded-xl')}>
      {/* The JPEG is behind the sign-in on our own API: next/image's optimizer could not fetch it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={pictureUrl(factoryId, block.camera_id, photo.id, { small })}
        alt={small ? '' : t('The photo of the block')}
        width={w} height={h} loading="lazy"
        className={small ? 'h-full w-full' : 'block h-auto w-full'}
      />
      {outline && (
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon points={outline} fill="none" stroke="#22c55e" strokeWidth={Math.max(w, h) / (small ? 60 : 250)} strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

/** A block, opened: its photo large; beside it (on a phone under it) its size, when the photo was taken, and what can be said of it. */
export function BlockDetails({ block, place, doing, error }: { block: Block; place: number; doing: Doing; error: string | null }) {
  const { t, locale } = useT();
  const exactly = (iso: string) => `${formatFullDate(iso, locale)}, ${formatTimeWithSeconds(iso, locale)}`;
  const busy = doing.busy !== null;
  return (
    <div className="grid gap-5 text-sm sm:grid-cols-[3fr_2fr]">
      <figure>
        <BlockPhoto factoryId={doing.factoryId} block={block} />
        <figcaption className="mt-2 text-muted">{photoWord(block, t)}</figcaption>
      </figure>
      <div className="space-y-4">
        {block.measured && (
          <dl className="grid grid-cols-3 gap-2">
            {([[t('Length (in)'), block.length_mm], [t('Width (in)'), block.width_mm], [t('Height (in)'), block.height_mm]] as const).map(([label, mm]) => (
              <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums text-foreground">{inches(mm) ?? '—'}</dd>
              </div>
            ))}
          </dl>
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-muted">{t('Photo taken')}</dt>
          <dd>{block.photo ? exactly(block.photo.taken_at) : '—'}</dd>
          <dt className="text-muted">{t('Passed the gate')}</dt>
          <dd>{block.passed_at ? exactly(block.passed_at) : '—'}</dd>
          <dt className="text-muted">{block.state === 'produced' ? t('Produced') : block.state === 'removed' ? t('Taken out') : t('In queue')}</dt>
          <dd><Status block={block} place={place} /></dd>
        </dl>
        {doing.canWrite && (
          <div className="space-y-2 border-t border-gray-100 pt-4">
            {error && <p className="text-red-600">{error}</p>}
            <div className="flex flex-wrap gap-2">
              {block.state === 'queue' ? (
                <>
                  <Button disabled={busy} onClick={() => doing.say(block, 'produced')}>
                    <Check className="mr-1.5 h-4 w-4" />{busy ? t('Saving…') : t('Mark as produced')}
                  </Button>
                  <Button variant="ghost" disabled={busy} onClick={() => doing.say(block, 'removed')}>{t('Not a block: take it out')}</Button>
                </>
              ) : (
                <Button variant="secondary" disabled={busy} onClick={() => doing.say(block, 'queue')}>{busy ? t('Saving…') : t('Back to the queue')}</Button>
              )}
            </div>
            {block.state === 'queue' && (
              <p className="text-xs text-muted">{t('Take out a person, an empty trolley, or a block that went out again. It can be put back.')}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
