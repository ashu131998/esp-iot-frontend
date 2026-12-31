'use client';

import { type QueryClient, useIsFetching, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Camera as CameraIcon, Plus, Radar, RefreshCw, Ruler, Settings2, Video } from 'lucide-react';
import { useState } from 'react';

import { LiveView } from '@/components/cam/live-view';
import { AddMonitorSheet } from '@/components/factory/add-monitor';
import { CameraSettingsSheet } from '@/components/factory/camera-settings';
import { TruckAlertsRow } from '@/components/factory/whatsapp-alerts';
import { Button } from '@/components/ui/button';
import { StatGridSkeleton } from '@/components/ui/page-skeletons';
import { QuerySuspense } from '@/components/ui/query-suspense';
import { Sheet } from '@/components/ui/sheet';
import { ListEmpty, ListGroup, SummaryCard, TONE_DOT, type Tone } from '@/components/ui/simple';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { cameraUseWord } from '@/lib/camera-use';
import {
  EVENT_TONE, cameraEventsQueryKey, cameraTitle, camerasQueryKey, eventWords, gateOf, laserWord, measureOf, measurementWords, outlinePoints,
  pictureKindWord, pictureUrl, summaryWords, type Camera, type CameraEvent,
} from '@/lib/cameras';
import { useLineName } from '@/lib/factory-refs-context';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import { useRefetchInterval, useSetRefreshInfo } from '@/lib/refresh-context';
import { truckLine } from '@/lib/truck-entry';
import { useCameraSnap } from '@/lib/use-camera-snap';
import { cn } from '@/lib/utils';

const REFRESH_MS = 15_000;

/**
 * Lidar monitoring (called Cameras until 2026-12-29): the factory's lidar monitors, each a camera and a laser in one
 * box. The sentence to read first, then a row a monitor: where it is and whether it is on. A row opens its monitor in
 * a pop-up: its live view, its last picture and (for admins) a picture now; its settings are a pop-up of their own.
 * Then what each saw (a truck) with the pictures. The owner, 2026-12-29: several monitors that can be added, and "no
 * need to showing full page camera, instead a modal for live monitoring". Adding one is claiming a new board into the
 * factory, which our super admin does (the staff routes answer at the staff addresses only).
 */
export function CamerasDashboard({ factoryId }: { factoryId: string }) {
  return (
    <QuerySuspense fallback={<StatGridSkeleton count={2} />}>
      <CamerasOverview factoryId={factoryId} />
    </QuerySuspense>
  );
}

export function CamerasOverview({ factoryId }: { factoryId: string }) {
  const { t, tn } = useT();
  const { isSuperAdmin } = useAuth();
  const [adding, setAdding] = useState(false);
  const refetchInterval = useRefetchInterval(REFRESH_MS);
  const { data, dataUpdatedAt } = useSuspenseQuery({
    queryKey: camerasQueryKey(factoryId),
    queryFn: ({ signal }) => api.cameras(factoryId, { signal }),
    refetchInterval,
    staleTime: 0,
  });
  useSetRefreshInfo(dataUpdatedAt, REFRESH_MS / 1000);
  const words = summaryWords(data.cameras, t, tn);

  return (
    <div className="space-y-6">
      <SummaryCard
        tone={words.tone}
        badge={words.badge}
        icon={words.badge === undefined && words.tone !== 'good' ? <Radar className="h-5 w-5" /> : undefined}
        title={words.title}
        subtitle={words.subtitle}
        action={
          <div className="flex gap-2">
            {isSuperAdmin && (
              <Button size="sm" onClick={() => setAdding(true)} aria-label={t('Add a lidar monitor')}>
                <Plus className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden sm:inline">{t('Add')}</span>
              </Button>
            )}
            <RefreshCameras factoryId={factoryId} />
          </div>
        }
      />
      {data.cameras.length > 0 && (
        <ListGroup title={t('Lidar monitors')} count={data.cameras.length}>
          {data.cameras.map((camera) => <MonitorRow key={camera.board_id} factoryId={factoryId} camera={camera} />)}
        </ListGroup>
      )}
      {data.cameras.filter(listsWhatItSaw).map((camera) => <CameraEvents key={camera.board_id} factoryId={factoryId} camera={camera} />)}
      {adding && <AddMonitorSheet factoryId={factoryId} onClose={() => setAdding(false)} />}
    </div>
  );
}

/**
 * Does a monitor's list of what it saw (a truck) belong on the page? By what it is for: trucks, not trolleys. Where nobody
 * has said: not for one above a gate with its alert off, which measures the trolleys that roll under it, and their blocks
 * are on its machine's page.
 */
export function listsWhatItSaw(camera: Pick<Camera, 'measure' | 'view_alert' | 'use'>): boolean {
  return camera.use ? camera.use === 'truck' : camera.view_alert || !gateOf(camera);
}

/** A row's dot: red with something in front of it, amber when it is off or its camera reports a fault, else green. */
export function monitorTone(camera: Pick<Camera, 'online' | 'view' | 'camera'>): Tone {
  if (!camera.online) return 'warn';
  if (camera.view === 'blocked') return 'bad';
  return camera.camera && camera.camera !== 'ok' ? 'warn' : 'good';
}

/**
 * Refresh: the cameras (their last pictures, online or not) and what each saw, fetched again now; it turns while that
 * runs. The page refreshes itself every REFRESH_MS too; this page has no date bar, so no countdown shows.
 */
function RefreshCameras({ factoryId }: { factoryId: string }) {
  const { t } = useT();
  const qc = useQueryClient();
  const busy = useIsFetching({ queryKey: camerasQueryKey(factoryId) }) + useIsFetching({ queryKey: ['camera-events', factoryId] }) > 0;
  return (
    <Button size="sm" variant="secondary" onClick={() => refreshCameras(qc, factoryId)} disabled={busy} aria-label={t('Refresh')}>
      <RefreshCw className={cn('h-4 w-4 sm:mr-1.5', busy && 'animate-spin')} />
      <span className="hidden sm:inline">{t('Refresh')}</span>
    </Button>
  );
}

/** A factory's cameras and every camera's events, fetched again (those on screen at once). */
export function refreshCameras(qc: QueryClient, factoryId: string) {
  void qc.invalidateQueries({ queryKey: camerasQueryKey(factoryId) });
  void qc.invalidateQueries({ queryKey: ['camera-events', factoryId] });
}

/** One monitor, a row: where it is and whether it is on. The row opens it (Watch live); for admins, its settings. */
function MonitorRow({ factoryId, camera }: { factoryId: string; camera: Camera }) {
  const { t, locale } = useT();
  const lineName = useLineName();
  const { canWriteFactory } = useAuth();
  const [editing, setEditing] = useState(false);
  const [watching, setWatching] = useState(false);
  const title = cameraTitle(camera, t);
  const status = camera.online
    ? t('Online')
    : camera.last_beat_at
      ? t('Offline since {time}', { time: formatDateTime(camera.last_beat_at, locale) })
      : t('Never heard from');

  return (
    <div className="flex items-center gap-2 px-4 py-3.5">
      <button
        type="button"
        onClick={() => setWatching(true)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[monitorTone(camera)])} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-foreground">{title}</span>
          <span className="block truncate text-sm text-muted">{[camera.use && cameraUseWord(camera.use, t), lineName(camera.line_id), status].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      <Button size="sm" variant="secondary" onClick={() => setWatching(true)} aria-label={t('Watch live')}>
        <Video className="h-4 w-4 sm:mr-1.5" />
        <span className="hidden sm:inline">{t('Watch live')}</span>
      </Button>
      {canWriteFactory && (
        <Button size="sm" onClick={() => setEditing(true)} aria-label={t('Settings')}>
          <Settings2 className="h-4 w-4 sm:mr-1.5" />
          <span className="hidden sm:inline">{t('Settings')}</span>
        </Button>
      )}
      {watching && (
        <Sheet title={title} size="lg" onClose={() => setWatching(false)}>
          <MonitorPanel factoryId={factoryId} camera={camera} />
        </Sheet>
      )}
      {editing && <CameraSettingsSheet factoryId={factoryId} camera={camera} onClose={() => setEditing(false)} />}
    </div>
  );
}

/**
 * A monitor, in its pop-up: what is wrong with it now, its live view (it streams only while this is open), then its
 * last picture with what its laser read and, for admins, a picture now. Off: why there is no live view, and the last
 * picture it sent.
 */
export function MonitorPanel({ factoryId, camera }: { factoryId: string; camera: Camera }) {
  const { t, locale } = useT();
  const { canWriteFactory } = useAuth();
  const snap = useCameraSnap(factoryId, camera);
  const trouble = camera.online && camera.camera && camera.camera !== 'ok' ? camera.camera : null;

  return (
    <div className="space-y-4">
      {camera.online && camera.view === 'blocked' && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{t('Something is in front of the camera right now.')}</p>
      )}
      {trouble && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t('The camera module reports a fault: {word}. Check that the camera ribbon is seated.', { word: trouble })}
        </p>
      )}
      {camera.online ? (
        <LiveView scope={{ factoryId }} boardId={camera.board_id} />
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {camera.last_beat_at
            ? t('It is off since {time}: no live view until it is back. Check its power and WiFi.', { time: formatDateTime(camera.last_beat_at, locale) })
            : t('It has never been heard from: no live view yet. Check its power and WiFi.')}
        </p>
      )}
      <div className="space-y-2 border-t border-gray-200 pt-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-foreground">{t('Last picture')}</p>
          {canWriteFactory && (
            <Button size="sm" variant="secondary" disabled={!camera.online || snap.pending || snap.waiting} onClick={snap.take}>
              <CameraIcon className="mr-1.5 h-4 w-4" />
              {snap.waiting ? t('Taking a picture…') : t('Take a picture')}
            </Button>
          )}
        </div>
        {snap.error && <p className="text-sm text-red-600">{snap.error.message}</p>}
        <LastPicture factoryId={factoryId} camera={camera} />
        <Measured camera={camera} />
        {!camera.view_alert && canWriteFactory && listsWhatItSaw(camera) && (
          <p className="text-xs text-muted">{t('Its alert is switched off: what it sees is only listed below.')}</p>
        )}
      </div>
    </div>
  );
}

/**
 * The camera's last picture. On a measuring camera's: the outline of what was measured, drawn over it (in the
 * picture's own pixels, so it stays on the thing however the picture is scaled), and a small cross at the middle,
 * where the thing has to lie.
 */
export function LastPicture({ factoryId, camera }: { factoryId: string; camera: Camera }) {
  const { t, locale } = useT();
  const picture = camera.last_picture;
  const measuring = measureOf(camera).on && !gateOf(camera);   // above a gate no single picture is measured: no outline, no cross
  const measured = measuring && camera.last_measurement?.picture_id === picture?.id ? camera.last_measurement ?? null : null;
  const outline = outlinePoints(measured);
  const [w, h] = [measured?.width ?? picture?.width ?? 640, measured?.height ?? picture?.height ?? 480];
  const mark = Math.max(w, h) / 40;
  if (!picture) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-slate-100 px-4 text-center text-sm text-muted">
        {camera.online ? t('No picture yet: ask for one with Take a picture.') : t('No picture yet.')}
      </div>
    );
  }
  return (
    <figure>
      <div className="relative overflow-hidden rounded-xl bg-slate-900">
        {/* The JPEG is behind the sign-in on our own API: next/image's optimizer could not fetch it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={pictureUrl(factoryId, camera.board_id, picture.id)}
          alt={t("The camera's last picture")}
          width={picture.width ?? 640}
          height={picture.height ?? 480}
          className="block h-auto w-full"
        />
        {measuring && (
          <svg
            viewBox={`0 0 ${w} ${h}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            role="img"
            aria-label={outline ? t('The outline of what was measured') : t('The middle of the picture')}
          >
            {outline && <polygon points={outline} fill="none" stroke="#22c55e" strokeWidth={Math.max(w, h) / 250} strokeLinejoin="round" />}
            <path
              d={`M ${w / 2 - mark} ${h / 2} H ${w / 2 + mark} M ${w / 2} ${h / 2 - mark} V ${h / 2 + mark}`}
              stroke="#ffffff" strokeOpacity={0.8} strokeWidth={Math.max(w, h) / 400}
            />
          </svg>
        )}
      </div>
      <figcaption className="mt-1 text-xs text-muted">
        {pictureKindWord(picture, t)} · {formatDateTime(picture.taken_at, locale)}
        {!gateOf(camera) && laserWord(picture, t) ? ` · ${laserWord(picture, t)}` : ''}
      </figcaption>
    </figure>
  );
}

/** What a measuring camera's newest picture showed: its size, large; or the one sentence that says why there is none. */
export function Measured({ camera }: { camera: Camera }) {
  const { t } = useT();
  const words = measurementWords(camera, t);
  if (!words) return null;
  return (
    <div className={cn('mt-3 flex items-start gap-3 rounded-lg px-3 py-2', words.tone === 'good' ? 'bg-emerald-50' : words.tone === 'warn' ? 'bg-amber-50' : 'bg-slate-50')}>
      <Ruler className={cn('mt-0.5 h-5 w-5 shrink-0', words.tone === 'good' ? 'text-emerald-700' : words.tone === 'warn' ? 'text-amber-700' : 'text-muted')} />
      <div className="min-w-0">
        <p className={cn(words.tone === 'good' ? 'text-xl font-semibold text-foreground' : 'text-sm text-foreground')}>{words.title}</p>
        {words.subtitle && <p className="text-xs text-muted">{words.subtitle}</p>}
      </div>
    </div>
  );
}

/** What a camera saw, newest first: a truck (2.9.6: something in front of it, clear again; a hand, until 2026-12-24), with its picture. */
function CameraEvents({ factoryId, camera }: { factoryId: string; camera: Camera }) {
  const { t } = useT();
  const refetchInterval = useRefetchInterval(REFRESH_MS);
  const { data } = useQuery({
    queryKey: cameraEventsQueryKey(factoryId, camera.board_id),
    queryFn: ({ signal }) => api.cameraEvents(factoryId, camera.board_id, { limit: 30 }, { signal }),
    refetchInterval,
    staleTime: 0,
  });
  const events = data?.events ?? [];
  return (
    <ListGroup
      title={t('What it saw · {camera}', { camera: cameraTitle(camera, t) })}
      count={data ? events.length : undefined}
      hint={t('Alert pictures are kept 3 months')}
    >
      <TruckAlertsRow factoryId={factoryId} boardId={camera.board_id} monitor={cameraTitle(camera, t)} />
      {events.length === 0
        ? <ListEmpty>{data ? t('Nothing yet: it has not seen a truck.') : t('Loading…')}</ListEmpty>
        : events.map((e) => <EventRow key={e.id} factoryId={factoryId} boardId={camera.board_id} event={e} />)}
    </ListGroup>
  );
}

export function EventRow({ factoryId, boardId, event }: { factoryId: string; boardId: string; event: CameraEvent }) {
  const { t, tn, locale } = useT();
  const { entry } = event;
  const href = event.picture_id ? pictureUrl(factoryId, boardId, event.picture_id) : null;
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[EVENT_TONE(event)])} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground">{eventWords(event, t)}</p>
        <p className="text-sm text-muted">{formatDateTime(event.occurred_at, locale)}</p>
        {/* what its workers said of it, from their WhatsApp message */}
        {entry && (
          <>
            <p className="mt-1 text-sm font-medium text-foreground">{truckLine(entry, t, tn)}</p>
            {entry.by && <p className="text-xs text-muted">{[entry.by, entry.at && formatDateTime(entry.at, locale)].filter(Boolean).join(' · ')}</p>}
          </>
        )}
      </div>
      {href && (
        <a href={href} target="_blank" rel="noopener" className="shrink-0" title={t('Open the picture')}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={href} alt="" loading="lazy" className="h-12 w-16 rounded-md object-cover ring-1 ring-gray-200" />
        </a>
      )}
    </div>
  );
}
