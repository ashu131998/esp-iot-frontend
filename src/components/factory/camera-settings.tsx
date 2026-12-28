'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import {
  MEASURED_THINGS, PICTURE_EVERY, cameraTitle, camerasQueryKey, canCalibrate, canSetWhite, inToMm, measureOf, measuredThingWord, mmToIn,
  pictureEveryWord, sizeWord, whiteFixed, whiteOf, whiteWords, type Camera, type MeasuredThing,
} from '@/lib/cameras';
import { useFactoryRefs } from '@/lib/factory-refs-context';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';

/**
 * A camera's settings (the factory's admins): the machine it is at (alerts name it), whether a truck it sees raises
 * an alert, how it is mounted, how often it sends a picture; and measuring: whether it measures what lies under it,
 * what that is, the distance to it, and the scale (set once from a thing of known length). Saved in one go, but for
 * the scale and the white (its colours, set once from a white sheet), each set on its own.
 */
export function CameraSettingsSheet({ factoryId, camera, onClose }: { factoryId: string; camera: Camera; onClose: () => void }) {
  const { t } = useT();
  return (
    <Sheet title={t('Settings · {camera}', { camera: cameraTitle(camera, t) })} onClose={onClose}>
      <CameraSettingsForm factoryId={factoryId} camera={camera} onClose={onClose} />
    </Sheet>
  );
}

export function CameraSettingsForm({ factoryId, camera, onClose }: { factoryId: string; camera: Camera; onClose: () => void }) {
  const { t, tn } = useT();
  const queryClient = useQueryClient();
  const { machines } = useFactoryRefs();
  const stored = measureOf(camera);
  const [machineId, setMachineId] = useState(camera.machine_id ?? '');
  const [viewAlert, setViewAlert] = useState(camera.view_alert);
  const [flip, setFlip] = useState(camera.settings.flip);
  const [mirror, setMirror] = useState(camera.settings.mirror);
  const [every, setEvery] = useState(camera.settings.pic_every_s);
  const [measuring, setMeasuring] = useState(stored.on);
  const [thing, setThing] = useState<MeasuredThing>(stored.thing);
  const [distance, setDistance] = useState(mmToIn(stored.distance_mm));
  const [mount, setMount] = useState(mmToIn(stored.mount_mm));
  const save = useMutation({
    mutationFn: () => api.saveCameraSettings(factoryId, camera.board_id, {
      cam: { flip, mirror, pic_every_s: every, exposure: camera.settings.exposure, gain: camera.settings.gain },
      machine_id: machineId || null,
      view_alert: viewAlert,
      measure: { on: measuring, thing, distance_mm: inToMm(distance, stored.distance_mm), mount_mm: inToMm(mount, stored.mount_mm) },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: camerasQueryKey(factoryId) });
      onClose();
    },
  });
  const sortedMachines = [...machines].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const everyChoices = PICTURE_EVERY.includes(every as (typeof PICTURE_EVERY)[number]) ? [...PICTURE_EVERY] : [...PICTURE_EVERY, every];

  return (
    <div className="space-y-5 text-sm">
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1" checked={viewAlert} onChange={(e) => setViewAlert(e.target.checked)} />
        <span>
          <span className="font-medium">{t('Alert when it sees a truck')}</span>
          <span className="block text-xs text-muted">
            {t('An AI model looks at its pictures of whatever moves: a truck at the gate. The factory\'s admins get it in the app and by email, with the picture.')}
          </span>
        </span>
      </label>
      <Field label={t('Machine it is at')}>
        <Select value={machineId} onChange={(e) => setMachineId(e.target.value)}>
          <option value="">{t('No machine')}</option>
          {sortedMachines.map((m) => (
            <option key={m.machine_id} value={m.machine_id}>{m.name}</option>
          ))}
        </Select>
      </Field>
      <Field label={t('A picture')}>
        <Select value={String(every)} onChange={(e) => setEvery(Number(e.target.value))}>
          {everyChoices.map((s) => <option key={s} value={String(s)}>{pictureEveryWord(s, t, tn)}</option>)}
        </Select>
      </Field>
      <div className="space-y-2">
        <p className="font-medium">{t('How it is mounted')}</p>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} />
          {t('Upside down')}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
          {t('Mirrored')}
        </label>
      </div>
      <div className="space-y-3 border-t border-gray-200 pt-4">
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1" checked={measuring} onChange={(e) => setMeasuring(e.target.checked)} />
          <span>
            <span className="font-medium">{t('Measure what lies under it')}</span>
            <span className="block text-xs text-muted">
              {t('For a camera looking straight down. Each picture is looked at for the thing under its middle, and its length and width are worked out from the distance to it.')}
            </span>
          </span>
        </label>
        {measuring && (
          <>
            <Field label={t('What it measures')}>
              <Select value={thing} onChange={(e) => setThing(e.target.value as MeasuredThing)}>
                {MEASURED_THINGS.map((v) => <option key={v} value={v}>{measuredThingWord(v, t)}</option>)}
              </Select>
            </Field>
            <Field label={t('Distance from the camera to the top of the thing (inches)')}>
              <Input type="number" inputMode="decimal" min={2} max={1181} step="0.1" value={distance} onChange={(e) => setDistance(e.target.value)} />
            </Field>
            <p className="-mt-2 text-xs text-muted">{t('By tape, from the lens. A camera with a laser reads it itself.')}</p>
            <Field label={t('Height of the camera above what the thing stands on (inches)')}>
              <Input type="number" inputMode="decimal" min={2} max={1181} step="0.1" value={mount} onChange={(e) => setMount(e.target.value)} />
            </Field>
            <p className="-mt-2 text-xs text-muted">{t('Optional: with it, the height of the thing is given too.')}</p>
          </>
        )}
      </div>
      {save.isError && <p className="text-red-600">{(save.error as Error).message}</p>}
      <div className="flex gap-2">
        <Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? t('Sending…') : t('Save')}</Button>
        <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
      </div>
      {stored.on && <ScaleForm factoryId={factoryId} camera={camera} />}
      <WhiteForm factoryId={factoryId} camera={camera} />
    </div>
  );
}

/** How often the page asks how setting the white is going. */
export const WHITE_REFRESH_MS = 2000;

/**
 * A camera's white (its colours), set once: with a white sheet under it the server gives the camera fixed colour
 * gains, asks it for pictures and corrects the gains until the sheet is white; every picture after that has the same
 * colours. Its own buttons: kept at once, apart from Save. While it is being set the page asks every two seconds.
 */
export function WhiteForm({ factoryId, camera }: { factoryId: string; camera: Camera }) {
  const { t, locale } = useT();
  const queryClient = useQueryClient();
  const white = whiteOf(camera);
  const able = canSetWhite(camera.fw);
  const set = useMutation({
    mutationFn: (auto: boolean) => api.setCameraWhite(factoryId, camera.board_id, auto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: camerasQueryKey(factoryId) }),
  });
  const setting = white.state === 'setting';
  useEffect(() => {
    if (!setting) return undefined;
    const timer = setInterval(() => { queryClient.invalidateQueries({ queryKey: camerasQueryKey(factoryId) }); }, WHITE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [setting, queryClient, factoryId]);
  const words = whiteWords(camera, t, (iso) => formatDateTime(iso, locale));
  const tone = { idle: 'text-muted', busy: 'text-muted', good: 'text-emerald-700', warn: 'text-amber-700' }[words.tone];
  const busy = setting || set.isPending;
  return (
    <div className="space-y-3 border-t border-gray-200 pt-4">
      <p className="font-medium">{t('Colours of the pictures')}</p>
      <p className={`text-xs ${tone}`}>{words.title}</p>
      <p className="text-xs text-muted">
        {t('Put a plain white sheet of paper under the middle of the picture, in the light the camera works in, then press Fix colours. It takes about half a minute: leave the sheet there until it says the colours are fixed.')}
      </p>
      {!able && <p className="text-xs text-amber-700">{t('This camera\'s software cannot fix its colours yet: update it first.')}</p>}
      {able && !camera.online && <p className="text-xs text-amber-700">{t('The camera is off: its colours can be fixed when it is on.')}</p>}
      {set.isError && <p className="text-red-600">{(set.error as Error).message}</p>}
      <div className="flex gap-2">
        <Button variant="secondary" disabled={!able || !camera.online || busy} onClick={() => set.mutate(false)}>
          {busy ? t('Fixing…') : t('Fix colours')}
        </Button>
        {whiteFixed(camera) && !setting && (
          <Button variant="ghost" disabled={set.isPending} onClick={() => set.mutate(true)}>{t('Back to automatic')}</Button>
        )}
      </div>
    </div>
  );
}

/**
 * The scale of a measuring camera, set once: the thing under it now is so long (by tape), and from its outline on
 * the newest picture the server works out what a pixel is worth. Its own button: it is kept at once, apart from Save.
 */
export function ScaleForm({ factoryId, camera }: { factoryId: string; camera: Camera }) {
  const { t, locale } = useT();
  const queryClient = useQueryClient();
  const measure = measureOf(camera);
  const [known, setKnown] = useState('');
  const ready = canCalibrate(camera);
  const lengthMm = inToMm(known);
  const set = useMutation({
    mutationFn: () => api.calibrateCamera(factoryId, camera.board_id, lengthMm ?? 0),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: camerasQueryKey(factoryId) }),
  });
  const now = set.data?.last_measurement ?? null;
  const [length, width] = [sizeWord(now?.length_mm, t), sizeWord(now?.width_mm, t)];
  return (
    <div className="space-y-3 border-t border-gray-200 pt-4">
      <p className="font-medium">{t('The scale')}</p>
      <p className="text-xs text-muted">
        {measure.calibrated_at
          ? t('Set on {time}. Set it again if the camera or its lens is changed.', { time: formatDateTime(measure.calibrated_at, locale) })
          : t('Not set yet: sizes show in inches once it is. It is set once.')}
      </p>
      <Field label={t('Longer side of what lies under it now (inches)')}>
        <Input type="number" inputMode="decimal" min={0.8} max={787} step="0.1" value={known} onChange={(e) => setKnown(e.target.value)} disabled={!ready} />
      </Field>
      {!ready && (
        <p className="-mt-2 text-xs text-amber-700">
          {t('First save the distance, put a thing whose length you know under the middle, and take a picture: its outline must show on the picture.')}
        </p>
      )}
      {set.isError && <p className="text-red-600">{(set.error as Error).message}</p>}
      {set.isSuccess && length && width && <p className="text-emerald-700">{t('Scale set. It now reads {length} × {width}.', { length, width })}</p>}
      <Button variant="secondary" disabled={!ready || lengthMm === null || set.isPending} onClick={() => set.mutate()}>
        {set.isPending ? t('Setting…') : t('Set the scale')}
      </Button>
    </div>
  );
}
