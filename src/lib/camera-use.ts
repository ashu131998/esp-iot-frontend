/**
 * What a camera board is for, said when it is added (the owner, 2026-12-31: "classifying camera board as while onboarding
 * new camera-lidar board as whether is it gangsaw trolley or truck board", "similar to the one we have for factory and
 * machine"): the trolleys of a gangsaw, whose blocks it counts and measures, or the trucks that come in, which it tells of.
 * The server keeps it and goes by it (query-api boards.js CAMERA_USES): one for trolleys is never looked at for a truck,
 * one for trucks never counts blocks. One from before the question, of which nobody has said it, does both as it did. Pure.
 */
import type { Translate } from '@/lib/i18n/translate';

export type CameraUse = 'trolley' | 'truck';
export const CAMERA_USES: readonly CameraUse[] = ['trolley', 'truck'];

/** What a board's stored settings say it is for; null: nobody has said. */
export function cameraUseOf(settings: unknown): CameraUse | null {
  const use = (settings as { use?: unknown } | null | undefined)?.use;
  return CAMERA_USES.find((one) => one === use) ?? null;
}

export function cameraUseWord(use: CameraUse, t: Translate): string {
  return use === 'truck' ? t('Truck') : t('Gangsaw trolley');
}

/** What choosing it means, in a sentence. */
export function cameraUseHint(use: CameraUse, t: Translate): string {
  return use === 'truck'
    ? t('It tells when a truck comes in. It never counts blocks.')
    : t('It counts and measures the blocks on each trolley. It never tells of a truck.');
}
