/**
 * What a camera board is for (lib/camera-use.ts; the owner, 2026-12-31: "classifying camera board as while onboarding new
 * camera-lidar board as whether is it gangsaw trolley or truck board"), and what goes with it on the Lidar monitoring page.
 */
import { describe, expect, it } from 'vitest';

import { listsWhatItSaw } from '@/components/factory/cameras-dashboard';
import { CAMERA_USES, cameraUseHint, cameraUseOf, cameraUseWord } from '@/lib/camera-use';
import { gateOf, measureOf, type CamMeasure } from '@/lib/cameras';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import { englishTranslator, makeTranslator } from '@/lib/i18n/translate';

const MEASURE: CamMeasure = { on: true, thing: 'stone', distance_mm: null, mount_mm: 4900, lens: 0.8, calibrated_at: null, gate: { line: 0.5, wall: 'right' } };

describe('what a camera is for', () => {
  it('as its settings say it; anything else is not said', () => {
    expect(CAMERA_USES.map((use) => cameraUseOf({ use, cam: {} }))).toEqual(['trolley', 'truck']);
    for (const none of [null, undefined, {}, { use: null }, { use: 'Truck' }, 'truck', { channels: [] }]) expect(cameraUseOf(none)).toBeNull();
  });

  it('in words, and what each means, in every language', () => {
    expect(CAMERA_USES.map((use) => cameraUseWord(use, englishTranslator.t))).toEqual(['Gangsaw trolley', 'Truck']);
    expect(cameraUseHint('truck', englishTranslator.t)).toBe('It tells when a truck comes in. It never counts blocks.');
    for (const messages of [hi, gu]) {
      const { t } = makeTranslator(messages, 'hi');
      for (const use of CAMERA_USES) expect(cameraUseWord(use, t) + cameraUseHint(use, t)).not.toMatch(/[A-Za-z]/);
    }
  });

  it('the list of what it saw is for trucks; where nobody has said, as it was', () => {
    const camera = { measure: MEASURE, view_alert: true };
    expect(listsWhatItSaw({ ...camera, use: 'truck' })).toBe(true);
    expect(listsWhatItSaw({ ...camera, use: 'truck', view_alert: false })).toBe(true);
    expect(listsWhatItSaw({ ...camera, use: 'trolley' })).toBe(false);
    for (const use of [null, undefined]) {
      expect(listsWhatItSaw({ ...camera, use })).toBe(true);
      expect(listsWhatItSaw({ ...camera, use, view_alert: false })).toBe(false);
    }
  });

  it('one for trucks measures nothing, whatever was set of it before', () => {
    expect([measureOf({ measure: MEASURE, use: 'truck' }).on, gateOf({ measure: MEASURE, use: 'truck' })]).toEqual([false, null]);
    for (const use of ['trolley', null, undefined] as const) expect(gateOf({ measure: MEASURE, use })).toEqual(MEASURE.gate);
  });
});
