'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { CameraUseField } from '@/components/factory/camera-use-field';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { isCamera, type AdminBoard } from '@/lib/board-status';
import type { CameraUse } from '@/lib/camera-use';
import { camerasQueryKey } from '@/lib/cameras';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';

/** Where a new board reports until it is claimed into a factory. */
export const UNCLAIMED = 'unclaimed';
/** How often the form looks for a monitor just switched on. */
export const NEW_MONITORS_REFRESH_MS = 10_000;
/** A board heard from within this long is on air (its heartbeat comes every minute). */
export const ON_AIR_MS = 3 * 60_000;

/** Was a board on air at `nowMs` (when the list was fetched)? Never heard from: no. */
export function onAir(b: Pick<AdminBoard, 'last_beat_at'>, nowMs: number): boolean {
  return b.last_beat_at !== null && nowMs - new Date(b.last_beat_at).getTime() < ON_AIR_MS;
}

/** The new lidar monitors waiting to be added: camera boards not in any factory yet, the one heard from last first. */
export function newMonitors(boards: AdminBoard[]): AdminBoard[] {
  return boards
    .filter((b) => b.factory_id === UNCLAIMED && isCamera(b))
    .sort((a, b) => String(b.last_beat_at ?? '').localeCompare(String(a.last_beat_at ?? '')) || a.board_id.localeCompare(b.board_id));
}

/** Which of the waiting monitors is added: the one picked while it still waits, else the only one there is, else none. */
export function pickedMonitor(waiting: AdminBoard[], picked: string): string {
  if (waiting.some((b) => b.board_id === picked)) return picked;
  return waiting.length === 1 ? waiting[0].board_id : '';
}

/**
 * Add a lidar monitor to this factory (the owner, 2026-12-29: "there can be multiple lidar monitor which can be
 * added"): a new one, switched on, reports as not claimed; picked here, it gets this factory and a login of its own
 * (the Boards page's claim) once it is said what it is for, and shows on the page. Our super admin's: the claim is a
 * staff route.
 */
export function AddMonitorSheet({ factoryId, onClose }: { factoryId: string; onClose: () => void }) {
  const { t } = useT();
  return (
    <Sheet title={t('Add a lidar monitor')} onClose={onClose}>
      <AddMonitorForm factoryId={factoryId} onClose={onClose} />
    </Sheet>
  );
}

export function AddMonitorForm({ factoryId, onClose }: { factoryId: string; onClose: () => void }) {
  const { t, locale } = useT();
  const queryClient = useQueryClient();
  const boards = useQuery({
    queryKey: ['admin-boards'],
    queryFn: ({ signal }) => api.adminBoards({ signal }),
    refetchInterval: NEW_MONITORS_REFRESH_MS,
    retry: false,
  });
  const waiting = newMonitors(boards.data?.boards ?? []);
  const [picked, setPicked] = useState('');
  const [use, setUse] = useState<CameraUse | null>(null);
  const boardId = pickedMonitor(waiting, picked);
  const add = useMutation({
    mutationFn: () => api.adminBoardClaim(boardId, { factory_id: factoryId, use }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: camerasQueryKey(factoryId) });
      queryClient.invalidateQueries({ queryKey: ['admin-boards'] });
      onClose();
    },
  });

  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted">
        {t('Switch the new lidar monitor on and let it join the WiFi: within a minute it shows here. Added, it gets this factory and a login of its own.')}
      </p>
      {boards.isPending && <p className="text-muted">{t('Loading…')}</p>}
      {boards.isError && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
          {t('New boards cannot be listed here. A lidar monitor is added from our staff address.')}
        </p>
      )}
      {boards.isSuccess && waiting.length === 0 && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-muted">{t('No new lidar monitor is waiting. This looks again every few seconds.')}</p>
      )}
      {waiting.length > 0 && (
        <div className="divide-y divide-gray-100 overflow-hidden rounded-xl ring-1 ring-gray-200">
          {waiting.map((b) => {
            const live = onAir(b, boards.dataUpdatedAt);
            return (
              <label key={b.board_id} className="flex cursor-pointer items-center gap-3 px-3 py-3">
                <input type="radio" name="new-monitor" checked={boardId === b.board_id} onChange={() => setPicked(b.board_id)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{b.board_id}</span>
                  <span className="block truncate text-xs text-muted">
                    {live
                      ? t('Online')
                      : b.last_beat_at ? t('Offline since {time}', { time: formatDateTime(b.last_beat_at, locale) }) : t('Never heard from')}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      )}
      {waiting.length > 0 && <CameraUseField value={use} onChange={setUse} t={t} />}
      {add.isError && <p className="text-red-600">{(add.error as Error).message}</p>}
      <div className="flex gap-2">
        <Button disabled={!boardId || !use || add.isPending} onClick={() => add.mutate()}>{add.isPending ? t('Adding…') : t('Add')}</Button>
        <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </div>
  );
}
