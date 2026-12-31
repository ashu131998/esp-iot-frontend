'use client';

import { useMutation, useQueryClient, useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { Check, CheckCircle2, ImageOff, Pencil, Plus, Trash2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LoadMore, ScrollTable } from '@/components/ui/load-more';
import { TableSkeleton } from '@/components/ui/page-skeletons';
import { QuerySuspense } from '@/components/ui/query-suspense';
import { Sheet } from '@/components/ui/sheet';
import { PhoneRows } from '@/components/ui/simple';
import { TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  addProblem, asksTime, atBox, blockChange, blockCut, blockKey, blocksQueryKey, cameByHand, checkWords, cutWord, formOf, formProblem, gateWord, loadWord, newBlock, newForm, noSizeWord, photoWord,
  producedOf, questionOf, queueOf, sizeBoxes, sizeOf, startsTrolley, trolleyOf, trolleyWord, type AddForm, type Block, type BlockChange, type BlockForm, type NewBlock,
} from '@/lib/blocks';
import { inches, outlinePoints, pictureUrl, sizesWord } from '@/lib/cameras';
import { formatDateTime, formatDayMonth, formatFullDate, formatTime, formatTimeWithSeconds } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import type { Translate } from '@/lib/i18n/translate';
import { newClientId } from '@/lib/ims/client-id';
import { SCROLL_STEP, nextOffset } from '@/lib/infinite';
import { useRefetchInterval } from '@/lib/refresh-context';
import { cn } from '@/lib/utils';

const REFRESH_MS = 30_000;

/**
 * A gangsaw's blocks, on its machine page (the owner, 2026-12-28: "i need table, showing its production, in queue block,
 * produced block, time of picture clicked and picture used for measurement"): the blocks waiting, the first that came
 * first, then what it has produced, the latest first. Each with the photo its size was measured from, when that was
 * taken, and its size in inches. A block opens its photo, large. The factory's admin or operator says there, or in the
 * row, that it is produced, edits it and deletes it ("add option to delete, edit in each row"); a deleted one can be put
 * back from the end of the table. Cut marble never belongs in the queue (the owner, 2026-12-30): where the count is not sure
 * of it the row asks, with one tap to answer; and all that were taken for it are listed at the end, so that a mistake is
 * seen and put back. And a block can be added by hand ("we cant always rely on automation"): from above the table one no
 * camera told of, and from an opened block one more of its trolley.
 */
export function GangsawBlocks({ factoryId, machineId }: { factoryId: string; machineId: string }) {
  return (
    <QuerySuspense fallback={<TableSkeleton rows={4} cols={6} />}>
      <BlocksCard factoryId={factoryId} machineId={machineId} />
    </QuerySuspense>
  );
}

/** The pop-up over the table: a block's photo, its edit form, or whether to delete it. */
type Popup = 'photo' | 'edit' | 'delete';

/** What a row and the pop-up need to show a block and change it. */
interface Doing {
  factoryId: string;
  canWrite: boolean;
  /** The block being changed right now. */
  busy: string | null;
  change: (block: Block, change: BlockChange) => void;
  open: (block: Block, popup: Popup) => void;
  /** One more block of this one's trolley: the form for it. */
  addTo: (block: Block) => void;
}

export function BlocksCard({ factoryId, machineId }: { factoryId: string; machineId: string }) {
  const { t, tn, locale } = useT();
  const { canWriteFactory } = useAuth();
  const queryClient = useQueryClient();
  const refetchInterval = useRefetchInterval(REFRESH_MS);
  const [popup, setPopup] = useState<{ key: string; is: Popup } | null>(null);
  // the form a block is added with, and at which block it was opened (one more of its trolley); null: at none
  const [adding, setAdding] = useState<{ on: Block | null } | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useSuspenseInfiniteQuery({
    queryKey: blocksQueryKey(factoryId, machineId),
    queryFn: ({ pageParam, signal }) => api.machineBlocks(factoryId, machineId, { limit: SCROLL_STEP, offset: pageParam }, { signal }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => nextOffset(pages.reduce((n, p) => n + p.produced.length, 0), last.produced_total, last.produced.length),
    refetchInterval,
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: ({ block, change }: { block: Block; change: BlockChange }) => api.changeBlock(factoryId, machineId, block, change),
    // waits for the table as it is now, so the row never shows the old state again; its pop-up closes (not another
    // block's, opened meanwhile)
    onSuccess: async (_, { block }) => {
      await queryClient.invalidateQueries({ queryKey: blocksQueryKey(factoryId, machineId) });
      setPopup((open) => (open?.key === blockKey(block) ? null : open));
    },
  });

  const add = useMutation({
    mutationFn: (block: NewBlock) => api.addBlock(factoryId, machineId, block),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: blocksQueryKey(factoryId, machineId) });
      setAdding(null);
    },
  });
  const openAdd = (on: Block | null) => { add.reset(); setPopup(null); setAdding({ on }); };

  const { cameras, deleted = [], deleted_total: deletedTotal = 0, cut = [], cut_total: cutTotal = 0 } = data.pages[0];
  const { rows: queue, count: waiting, passing } = queueOf(data.pages[0].queue);
  const produced = producedOf(data.pages);
  const producedTotal = data.pages.at(-1)?.produced_total ?? 0;
  const opened = popup === null ? undefined : [...queue.map((r) => r.block), ...produced, ...deleted, ...cut].find((b) => blockKey(b) === popup.key);
  const close = () => setPopup(null);
  const gate = gateWord(cameras, t, (iso) => formatDateTime(iso, locale));
  const doing: Doing = {
    factoryId,
    canWrite: canWriteFactory,
    busy: save.isPending ? blockKey(save.variables.block) : null,
    change: (block, change) => save.mutate({ block, change }),
    open: (block, is) => { save.reset(); setPopup({ key: blockKey(block), is }); },
    addTo: openAdd,
  };
  const error = save.isError ? (save.error as Error).message : null;

  return (
    <Card>
      <CardHeader
        title={t('Blocks')}
        description={`${tn(waiting, '{count} block in the queue', '{count} blocks in the queue', { count: waiting })} · ${t('{count} produced', { count: producedTotal })}`}
        action={canWriteFactory && <Button onClick={() => openAdd(null)}><Plus className="mr-1.5 h-4 w-4" aria-hidden />{t('Add block')}</Button>}
      />
      {passing > 0 && (
        <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-muted" data-passing>
          {tn(passing, 'A trolley has passed. Its photos are being read, which takes a few minutes.', '{count} trolleys have passed. Their photos are being read, which takes a few minutes.', { count: passing })}
        </p>
      )}
      {gate && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{gate}</p>}
      {error && !opened && <p className="mb-3 text-sm text-red-600">{error}</p>}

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
          <GroupRow title={t('In queue')} count={waiting} empty={queue.length === 0 && t('No block is waiting.')} columns={canWriteFactory ? 7 : 6} />
          {queue.map(({ block, place, first }) => <BlockRow key={blockKey(block)} block={block} place={place} first={first} doing={doing} />)}
        </TBody>
        <TBody>
          <GroupRow title={t('Produced')} count={producedTotal} empty={producedTotal === 0 && t('Nothing produced yet.')} columns={canWriteFactory ? 7 : 6} />
          {produced.map((b, i) => <BlockRow key={blockKey(b)} block={b} load={startsTrolley(produced, i)} doing={doing} />)}
        </TBody>
      </ScrollTable>

      <PhoneRows>
        <PhoneGroup title={t('In queue')} count={waiting} empty={queue.length === 0 && t('No block is waiting.')} />
        {queue.map(({ block, place, first }) => <PhoneBlock key={blockKey(block)} block={block} place={place} first={first} doing={doing} />)}
        <PhoneGroup title={t('Produced')} count={producedTotal} empty={producedTotal === 0 && t('Nothing produced yet.')} />
        {produced.map((b, i) => <PhoneBlock key={blockKey(b)} block={b} load={startsTrolley(produced, i)} doing={doing} />)}
      </PhoneRows>

      <LoadMore
        shown={produced.length} total={producedTotal} hasMore={hasNextPage} loading={isFetchingNextPage}
        onMore={() => { if (!isFetchingNextPage) void fetchNextPage(); }}
      />

      {canWriteFactory && deletedTotal + cutTotal > 0 && (
        <div className="mt-3 border-t border-gray-100 pt-3 text-sm">
          <button type="button" className="text-muted hover:underline" aria-expanded={showDeleted} onClick={() => setShowDeleted((v) => !v)}>
            {[deletedTotal > 0 && t('{count} deleted', { count: deletedTotal }), cutTotal > 0 && t('Cut marble, last 7 days: {count}', { count: cutTotal }), showDeleted ? t('Hide') : t('Show')].filter(Boolean).join(' · ')}
          </button>
          {showDeleted && (
            <ul className="mt-2 divide-y divide-gray-100">
              {cut.map((b) => (
                <li key={`cut/${blockKey(b)}`} className="flex items-center gap-3 py-2" data-cut={blockKey(b)}>
                  <PhotoButton block={b} doing={doing} whole />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground">{t('Cut marble')}</span>
                    <span className="block text-sm text-muted">{cutWord(b, t)} · {(b.passed_at ?? b.photo?.taken_at) ? formatDateTime(b.passed_at ?? b.photo!.taken_at, locale) : t('No photo')}</span>
                    <TrolleyNote block={b} which={false} />
                  </span>
                  <Button size="sm" variant="secondary" disabled={doing.busy !== null} onClick={() => doing.change(b, { cut: false })}>{t('Put back')}</Button>
                </li>
              ))}
              {deleted.map((b) => (
                <li key={blockKey(b)} className="flex items-center gap-3 py-2">
                  <PhotoButton block={b} doing={doing} />
                  <BlockWords block={b} />
                  <Button size="sm" variant="secondary" disabled={doing.busy !== null} onClick={() => doing.change(b, { deleted: false })}>{t('Put back')}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {opened && popup?.is === 'photo' && (
        <Sheet title={leftAsCut(opened) ? t('Cut marble') : trolleyWord(opened, t) ?? t('Block')} size="lg" onClose={close}>
          <BlockDetails block={opened} place={queue.find((r) => r.block === opened)?.place ?? null} doing={doing} error={error} />
        </Sheet>
      )}
      {opened && popup?.is === 'edit' && (
        <Sheet title={t('Edit block')} onClose={close}>
          <BlockEdit key={popup.key} block={opened} doing={doing} error={error} onCancel={close} />
        </Sheet>
      )}
      {opened && popup?.is === 'delete' && (
        <Sheet title={t('Delete this block?')} onClose={close}>
          <BlockDelete block={opened} doing={doing} error={error} onCancel={close} />
        </Sheet>
      )}
      {adding && (
        <Sheet title={adding.on ? t('Add a block to this trolley') : t('Add block')} onClose={() => setAdding(null)}>
          <BlockAdd on={adding.on} doing={doing} saving={add.isPending} error={add.isError ? (add.error as Error).message : null} onAdd={add.mutate} onCancel={() => setAdding(null)} />
        </Sheet>
      )}
    </Card>
  );
}

/** Is it out of the queue because its trolley was taken for cut marble? (One that was produced or deleted before that is where it was.) */
const leftAsCut = (block: Block) => Boolean(block.cut_at) && block.state === 'queue' && !block.deleted_at;

/** The heading of a part of the table, and what stands there when nothing is in it (`empty`). */
function GroupRow({ title, count, empty, columns }: { title: string; count: number; empty: string | false; columns: number }) {
  return (
    <>
      <tr>
        <th colSpan={columns} scope="colgroup" className="bg-slate-50 px-2 py-2 text-left text-sm font-semibold text-foreground sm:px-3">
          {title}<span className="font-normal text-muted"> · {count}</span>
        </th>
      </tr>
      {empty && <tr><td colSpan={columns} className="px-2 py-4 text-sm text-muted sm:px-3">{empty}</td></tr>}
    </>
  );
}

function PhoneGroup({ title, count, empty }: { title: string; count: number; empty: string | false }) {
  return (
    <>
      <p className="bg-slate-50 px-4 py-2 text-sm font-semibold text-foreground">{title}<span className="font-normal text-muted"> · {count}</span></p>
      {empty && <p className="px-4 py-4 text-sm text-muted">{empty}</p>}
    </>
  );
}

/**
 * `first`: the first of its trolley. The reason to check stands there once, and what the whole trolley is asked; the others
 * only say that they are to be checked. `load`: how large the whole load is stands here (once for a trolley too).
 */
function BlockRow({ block, place = null, first = true, load = first, doing }: { block: Block; place?: number | null; first?: boolean; load?: boolean; doing: Doing }) {
  const { t } = useT();
  return (
    <TR data-block={blockKey(block)}>
      <TD><PhotoButton block={block} doing={doing} /></TD>
      <TD>{block.photo ? <When iso={block.photo.taken_at} /> : block.by_hand && block.passed_at ? <><span className="block text-xs text-muted">{t('Came on')}</span><When iso={block.passed_at} /></> : '—'}</TD>
      {sizeOf(block) ? (
        [block.length_mm, block.width_mm, block.height_mm].map((mm, i) => (
          <TD key={i} className="whitespace-nowrap text-right font-medium tabular-nums">{block.about && mm !== null && '≈ '}{inches(mm) ?? '—'}</TD>
        ))
      ) : (
        <td colSpan={3} className="px-2 py-3 text-center text-muted sm:px-3">{noSizeWord(block, t)}</td>
      )}
      <TD>
        <span className="flex flex-wrap items-center gap-x-1.5">
          <Status block={block} place={place} />
          {handWord(block, t) && <span className="whitespace-nowrap text-xs text-muted">{handWord(block, t)}</span>}
        </span>
        <TrolleyNote block={block} why={first} load={load} />
        {first && <TrolleyQuestion block={block} doing={doing} />}
      </TD>
      {doing.canWrite && <TD><RowButtons block={block} doing={doing} /></TD>}
    </TR>
  );
}

/** What of it is by somebody's hand: the block itself, or its size; null: nothing. */
const handWord = (block: Block, t: Translate) => (block.by_hand ? t('Added by hand') : block.edited ? t('Edited') : null);

/**
 * Which of several on its trolley it is (`which`), and how large they are together (`load`); and, where the count is not
 * sure, that somebody should look, and why (`why`).
 */
function TrolleyNote({ block, which: sayWhich = true, why: sayWhy = true, load: sayLoad = false }: { block: Block; which?: boolean; why?: boolean; load?: boolean }) {
  const { t } = useT();
  const which = sayWhich ? trolleyWord(block, t) : null;
  const load = sayLoad ? loadWord(block, t) : null;
  const why = checkWords(block, t);
  if (!which && why.length === 0) return null;
  return (
    <span className="mt-1 block max-w-64 text-xs text-muted" data-trolley-note>
      {which}
      {load && <span className="block tabular-nums" data-whole-load>{t('Whole load: {size}', { size: load })}</span>}
      {why.length > 0 && (
        <span className="block text-amber-800" data-please-check>
          <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-0.15em]" aria-hidden="true" />
          <span className="font-semibold">{t('Please check')}</span>{sayWhy && `: ${why.join(' ')}`}
        </span>
      )}
    </span>
  );
}

/** What the count could not tell of a trolley: block or cut marble? Did it go in? One tap answers, for the whole trolley. */
function TrolleyQuestion({ block, doing }: { block: Block; doing: Doing }) {
  const { t } = useT();
  const answers = doing.canWrite ? questionOf(block, t) : null;
  if (!answers) return null;
  return (
    <span className="mt-2 flex flex-wrap gap-2" data-cut-question>
      {answers.map(({ word, change }) => (
        <Button key={word} size="sm" variant="secondary" disabled={doing.busy !== null} onClick={() => doing.change(block, change)}>{word}</Button>
      ))}
    </span>
  );
}

/**
 * What can be done with a row: produced (in the queue), edit, delete. On a small laptop the first is its tick alone. A
 * trolley on which nothing was counted is no block to be produced: a block is added to it, or its question is answered.
 */
function RowButtons({ block, doing }: { block: Block; doing: Doing }) {
  const { t } = useT();
  const busy = doing.busy !== null;
  return (
    <div className="flex items-center justify-end gap-1">
      {block.state === 'queue' && block.empty && !questionOf(block, t) && (
        <Button size="sm" variant="secondary" className="whitespace-nowrap px-2 xl:px-3" title={t('Add a block to this trolley')} disabled={busy} onClick={() => doing.addTo(block)}>
          <Plus className="h-4 w-4 xl:mr-1" aria-hidden />
          <span className="sr-only xl:not-sr-only xl:whitespace-nowrap">{t('Add block')}</span>
        </Button>
      )}
      {block.state === 'queue' && !block.empty && (
        <Button
          size="sm" variant="secondary" className="whitespace-nowrap px-2 xl:px-3" title={t('Mark as produced')} disabled={busy}
          onClick={() => doing.change(block, { state: 'produced' })}
        >
          <Check className="h-4 w-4 xl:hidden" aria-hidden />
          <span className="sr-only xl:not-sr-only xl:whitespace-nowrap">{doing.busy === blockKey(block) ? t('Saving…') : t('Mark as produced')}</span>
        </Button>
      )}
      <IconButton icon={Pencil} label={t('Edit')} disabled={busy} onClick={() => doing.open(block, 'edit')} />
      <IconButton icon={Trash2} label={t('Delete')} disabled={busy} onClick={() => doing.open(block, 'delete')} />
    </div>
  );
}

function IconButton({ icon: Icon, label, disabled, onClick }: { icon: LucideIcon; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className="shrink-0 rounded-lg p-2 text-muted transition-colors hover:bg-slate-100 hover:text-foreground disabled:opacity-50"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/** On a phone: a block in one row; a tap opens its photo, and under it what can be done with the block. What its trolley is asked is answered under the row. */
function PhoneBlock({ block, place = null, first = true, load = first, doing }: { block: Block; place?: number | null; first?: boolean; load?: boolean; doing: Doing }) {
  const { t } = useT();
  const row = (
    <button type="button" data-block={blockKey(block)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-gray-100" onClick={() => doing.open(block, 'photo')}>
      <BlockPhoto factoryId={doing.factoryId} block={block} small />
      <BlockWords block={block} why={first} load={load} />
      <Status block={block} place={place} brief />
    </button>
  );
  if (!first || !doing.canWrite || !questionOf(block, t)) return row;
  return <div>{row}<div className="-mt-1 pb-3 pl-[5.75rem] pr-4"><TrolleyQuestion block={block} doing={doing} /></div></div>;
}

/** Its size, when the photo was taken (when it came, of one added by hand without one), and what of it is by hand. */
function BlockWords({ block, why, load }: { block: Block; why?: boolean; load?: boolean }) {
  const { t, locale } = useT();
  const size = sizesWord(block, t);
  return (
    <span className="min-w-0 flex-1">
      <span className={cn('block tabular-nums', size ? 'font-medium text-foreground' : 'text-muted')}>{size && block.about && '≈ '}{size ?? noSizeWord(block, t)}</span>
      <span className="block text-sm text-muted">
        {[block.photo ? formatDateTime(block.photo.taken_at, locale) : block.by_hand && block.passed_at ? formatDateTime(block.passed_at, locale) : t('No photo'), handWord(block, t)].filter(Boolean).join(' · ')}
      </span>
      <TrolleyNote block={block} why={why} load={load} />
    </span>
  );
}

/**
 * Its place in the queue (nothing for a row without one), or that it is produced and since when. The part of the table it
 * is in says "In queue" and "Produced" already, so a row does not say it again. `brief`: on a phone, without the time (a
 * tap tells it).
 */
function Status({ block, place, brief = false }: { block: Block; place: number | null; brief?: boolean }) {
  const { t } = useT();
  if (block.state === 'queue') {
    return place === null ? null : <Badge className="shrink-0 whitespace-nowrap bg-amber-50 text-amber-800">{t('No. {n}', { n: place })}</Badge>;
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" role="img" aria-label={t('Produced')} />
      {!brief && block.produced_at && <When iso={block.produced_at} />}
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

function PhotoButton({ block, doing, whole }: { block: Block; doing: Doing; whole?: boolean }) {
  const { t } = useT();
  return (
    <button type="button" className="block shrink-0 rounded-md" aria-label={t('Open the photo')} onClick={() => doing.open(block, 'photo')}>
      <BlockPhoto factoryId={doing.factoryId} block={block} small whole={whole} />
    </button>
  );
}

/**
 * A block's photo, with the outline its size was measured by drawn on it. `small`: in a row, its small copy. On its
 * trolley's joined picture the block is cut out, so each row shows its own; `whole`: the whole trolley all the same.
 */
export function BlockPhoto({ factoryId, block, small = false, whole = false }: { factoryId: string; block: Block; small?: boolean; whole?: boolean }) {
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
  const cut = whole ? null : blockCut(photo);
  const share = (v: number) => `${(v * 100).toFixed(2)}%`;
  // the line is as thick on the screen whichever part of the picture is shown
  const line = (cut ? Math.max(w / cut.width, h / cut.height) : Math.max(w, h)) / (small ? 60 : 250);
  const picture = (
    <>
      {/* The JPEG is behind the sign-in on our own API: next/image's optimizer could not fetch it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={pictureUrl(factoryId, photo.camera_id ?? block.camera_id, photo.id, { small })}
        alt={small ? '' : whole ? t('The whole trolley') : t('The photo of the block')}
        width={w} height={h} loading="lazy"
        className={cut ? 'h-full w-full max-w-none' : small ? 'h-full w-full object-contain' : 'block h-auto w-full'}
      />
      {outline && (
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon points={outline} fill="none" stroke="#22c55e" strokeWidth={line} strokeLinejoin="round" />
        </svg>
      )}
    </>
  );
  return (
    <span className={cn('relative block shrink-0 overflow-hidden bg-slate-900', small ? 'h-12 w-16 rounded-md' : 'w-full rounded-xl', cut && !small && 'aspect-[4/3]')}>
      {cut ? <span className="absolute block" data-block-cut style={{ left: share(cut.left), top: share(cut.top), width: share(cut.width), height: share(cut.height) }}>{picture}</span> : picture}
    </span>
  );
}

/** A block, opened: its photo large; beside it (on a phone under it) its size, when the photo was taken, and what can be said of it. */
export function BlockDetails({ block, place, doing, error }: { block: Block; place: number | null; doing: Doing; error: string | null }) {
  const { t, locale } = useT();
  const exactly = (iso: string) => `${formatFullDate(iso, locale)}, ${formatTimeWithSeconds(iso, locale)}`;
  const busy = doing.busy !== null;
  const asCut = leftAsCut(block);
  // added by hand, to no trolley: there is no photo, so no place for one
  const bare = block.by_hand === true && !block.photo;
  const trolley = trolleyOf(block);
  // nothing was counted on this trolley: there is no block to be produced yet
  const nothing = block.empty === true && block.state === 'queue';
  const addToIt = trolley && (
    <Button variant={nothing ? 'primary' : 'secondary'} disabled={busy} onClick={() => doing.addTo(block)}><Plus className="mr-1.5 h-4 w-4 shrink-0" />{t('Add a block to this trolley')}</Button>
  );
  return (
    <div className={cn('grid gap-5 text-sm', !bare && 'sm:grid-cols-[3fr_2fr]')}>
      {bare ? <p className="text-muted">{photoWord(block, t)}</p> : (
        <figure>
          <BlockPhoto factoryId={doing.factoryId} block={block} />
          {blockCut(block.photo) && (
            <div className="mt-2">
              <BlockPhoto factoryId={doing.factoryId} block={block} whole />
              <p className="mt-1 text-xs text-muted">{t('The whole trolley')}</p>
            </div>
          )}
          <figcaption className="mt-2 text-muted">{photoWord(block, t)}</figcaption>
        </figure>
      )}
      <div className="space-y-4">
        {(block.check ?? []).length > 0 && (
          <div>
            <TrolleyNote block={block} which={false} />
            {!asCut && !block.deleted_at && <TrolleyQuestion block={block} doing={doing} />}
          </div>
        )}
        {sizeOf(block) && (
          <dl className="grid grid-cols-3 gap-2">
            {([[t('Length (in)'), block.length_mm], [t('Width (in)'), block.width_mm], [t('Height (in)'), block.height_mm]] as const).map(([label, mm]) => (
              <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums text-foreground">{block.about && mm !== null && '≈ '}{inches(mm) ?? '—'}</dd>
              </div>
            ))}
          </dl>
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          {!bare && (
            <>
              <dt className="text-muted">{t('Photo taken')}</dt>
              <dd>{block.photo ? exactly(block.photo.taken_at) : '—'}</dd>
            </>
          )}
          <dt className="text-muted">{trolley ? t('Passed the gate') : t('Came on')}</dt>
          <dd>{block.passed_at ? (trolley ? exactly(block.passed_at) : `${formatFullDate(block.passed_at, locale)}, ${formatTime(block.passed_at, locale)}`) : '—'}</dd>
          {loadWord(block, t) && (
            <>
              <dt className="text-muted">{t('Whole load')}</dt>
              <dd className="tabular-nums" data-whole-load>{loadWord(block, t)}</dd>
            </>
          )}
          {(block.state === 'produced' || (place !== null && !block.deleted_at)) && (
            <>
              <dt className="text-muted">{block.state === 'produced' ? t('Produced') : t('In queue')}</dt>
              <dd><Status block={block} place={place} /></dd>
            </>
          )}
          {block.deleted_at && (
            <>
              <dt className="text-muted">{t('Deleted')}</dt>
              <dd>{formatDateTime(block.deleted_at, locale)}</dd>
            </>
          )}
          {asCut && block.cut_at && (
            <>
              <dt className="text-muted">{t('Cut marble')}</dt>
              <dd>{cutWord(block, t)}{(block.cut_how ?? 'said') === 'said' && `, ${formatDateTime(block.cut_at, locale)}`}</dd>
            </>
          )}
        </dl>
        {doing.canWrite && (
          <div className="space-y-2 border-t border-gray-100 pt-4">
            {error && <p className="text-red-600">{error}</p>}
            <div className="flex flex-wrap gap-2">
              {block.deleted_at || asCut ? (
                <Button disabled={busy} onClick={() => doing.change(block, asCut ? { cut: false } : { deleted: false })}>{busy ? t('Saving…') : t('Put back')}</Button>
              ) : (
                <>
                  {nothing ? addToIt : block.state === 'queue' ? (
                    <Button disabled={busy} onClick={() => doing.change(block, { state: 'produced' })}>
                      <Check className="mr-1.5 h-4 w-4" />{busy ? t('Saving…') : t('Mark as produced')}
                    </Button>
                  ) : (
                    <Button variant="secondary" disabled={busy} onClick={() => doing.change(block, { state: 'queue' })}>{busy ? t('Saving…') : t('Back to the queue')}</Button>
                  )}
                  <Button variant="secondary" disabled={busy} onClick={() => doing.open(block, 'edit')}><Pencil className="mr-1.5 h-4 w-4" />{t('Edit')}</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => doing.open(block, 'delete')}><Trash2 className="mr-1.5 h-4 w-4" />{t('Delete')}</Button>
                  {!nothing && addToIt}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** The three boxes of a size, in inches. */
function SizeInputs({ form, set }: { form: Pick<BlockForm, 'length' | 'width' | 'height'>; set: (part: Partial<Pick<BlockForm, 'length' | 'width' | 'height'>>) => void }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-3 gap-3">
      {([['length', t('Length (in)')], ['width', t('Width (in)')], ['height', t('Height (in)')]] as const).map(([k, label]) => (
        <label key={k} className="space-y-1">
          <span className="block font-medium text-foreground">{label}</span>
          <Input type="number" inputMode="decimal" min="0.4" max="393.7" step="any" value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
        </label>
      ))}
    </div>
  );
}

/** A day and a time, by the factory's clock, that is over. */
function TimeInput({ label, value, min, max, onChange }: { label: string; value: string; min?: string; max: string; onChange: (value: string) => void }) {
  return (
    <label className="block space-y-1">
      <span className="block font-medium text-foreground">{label}</span>
      <Input type="datetime-local" className="sm:w-64" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/**
 * Adding a block by hand: its size in inches (it can wait), whether it waits or is produced already, and since when; one
 * more of a trolley that passed (`on`: the block it was opened at) came with that, so only when it was produced is asked.
 */
export function BlockAdd({ on, doing, saving, error, onAdd, onCancel }: { on: Block | null; doing: Doing; saving: boolean; error: string | null; onAdd: (block: NewBlock) => void; onCancel: () => void }) {
  const { t } = useT();
  const [opened] = useState(() => atBox(new Date().toISOString()));
  // this block's own: should the answer get lost and it be sent again, it is there once
  const [key] = useState(newClientId);
  const [form, setForm] = useState<AddForm>(() => newForm(on, opened));
  const set = (part: Partial<AddForm>) => setForm((f) => ({ ...f, ...part }));
  const problem = addProblem(form, on, t);
  return (
    <form className="space-y-4 text-sm" onSubmit={(e) => { e.preventDefault(); if (!problem && !saving) onAdd(newBlock(form, on, key, opened)); }}>
      {on && <WhichTrolley block={on} doing={doing} />}
      <div className="space-y-1.5">
        <SizeInputs form={form} set={set} />
        <p className="text-muted">{t('The size can be filled in later.')}</p>
      </div>
      <div className="space-y-1">
        <span className="block font-medium text-foreground">{t('Status')}</span>
        <div role="group" aria-label={t('Status')} className="flex gap-2">
          {([['queue', t('In queue')], ['produced', t('Produced')]] as const).map(([state, word]) => (
            <button
              key={state} type="button" aria-pressed={form.state === state} onClick={() => set({ state })}
              className={cn('inline-flex h-10 items-center rounded-lg border px-4 font-medium transition-colors', form.state === state ? 'border-primary text-foreground ring-1 ring-primary' : 'text-muted hover:text-foreground')}
            >
              {word}
            </button>
          ))}
        </div>
      </div>
      {asksTime(form, on) && (
        <TimeInput label={form.state === 'produced' ? t('Produced on') : t('Came on')} value={form.time} max={opened} onChange={(time) => set({ time })} />
      )}
      {(problem ?? error) && <p className="text-red-600" role="alert">{problem ?? error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={problem !== null || saving}>{saving ? t('Saving…') : t('Add block')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}

/** Its photo, small, with its size and when it was taken: which block the pop-up is about. */
function WhichBlock({ block, doing }: { block: Block; doing: Doing }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
      <BlockPhoto factoryId={doing.factoryId} block={block} small />
      <BlockWords block={block} />
    </div>
  );
}

/** Which trolley a block is added to, and when that passed. Its joined picture, wide and low, is shown large: the blocks are counted on it by eye. */
function WhichTrolley({ block, doing }: { block: Block; doing: Doing }) {
  const { t, locale } = useT();
  const large = block.photo?.joined === true;
  const when = block.passed_at ?? block.photo?.taken_at;
  return (
    <div className={cn('rounded-xl bg-slate-50 p-3', !large && 'flex items-center gap-3')} data-trolley>
      <BlockPhoto factoryId={doing.factoryId} block={block} small={!large} whole />
      <p className={cn('min-w-0', large && 'mt-2')}>
        <span className="font-medium text-foreground">{t('The whole trolley')}</span> <span className="text-muted">· {when ? formatDateTime(when, locale) : t('No photo')}</span>
      </p>
    </div>
  );
}

/**
 * Editing a block: its size, typed in by hand in inches (the camera's own stays kept, and is one tap away), of a produced
 * one the day and time it was produced, and of one added by hand when it came.
 */
export function BlockEdit({ block, doing, error, onCancel }: { block: Block; doing: Doing; error: string | null; onCancel: () => void }) {
  const { t } = useT();
  const [form, setForm] = useState<BlockForm>(() => formOf(block));
  const [latest] = useState(() => atBox(new Date().toISOString()));
  const set = (part: Partial<BlockForm>) => setForm((f) => ({ ...f, ...part }));
  const problem = formProblem(block, form, t);
  const change = problem ? null : blockChange(block, form);
  const busy = doing.busy !== null;
  const own = block.camera_size;
  const ownBoxes = sizeBoxes(own);
  const isOwn = form.length === ownBoxes.length && form.width === ownBoxes.width && form.height === ownBoxes.height;
  return (
    <form className="space-y-4 text-sm" onSubmit={(e) => { e.preventDefault(); if (change && !busy) doing.change(block, change); }}>
      <WhichBlock block={block} doing={doing} />
      <SizeInputs form={form} set={set} />
      {own && (
        <p className="text-muted">
          {t('The lidar monitor measured {size}.', { size: sizesWord(own, t) ?? '' })}
          {!isOwn && <button type="button" className="ml-1.5 font-medium text-primary hover:underline" onClick={() => set(ownBoxes)}>{t('Use it')}</button>}
        </p>
      )}
      {block.state === 'produced' && <TimeInput label={t('Produced on')} min={atBox(block.passed_at) || undefined} max={latest} value={form.at} onChange={(at) => set({ at })} />}
      {cameByHand(block) && <TimeInput label={t('Came on')} max={latest} value={form.came} onChange={(came) => set({ came })} />}
      {(problem ?? error) && <p className="text-red-600">{problem ?? error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={!change || busy}>{busy ? t('Saving…') : t('Save')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}

/** Whether to delete a block: which one, and what that does. */
export function BlockDelete({ block, doing, error, onCancel }: { block: Block; doing: Doing; error: string | null; onCancel: () => void }) {
  const { t } = useT();
  const busy = doing.busy !== null;
  return (
    <div className="space-y-4 text-sm">
      <WhichBlock block={block} doing={doing} />
      <p className="text-muted">{t('It leaves the table and is no longer counted. It can be put back from the end of the table.')}</p>
      {error && <p className="text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button variant="danger" disabled={busy} onClick={() => doing.change(block, { deleted: true })}>{busy ? t('Deleting…') : t('Delete')}</Button>
        <Button variant="ghost" onClick={onCancel}>{t('Cancel')}</Button>
      </div>
    </div>
  );
}
