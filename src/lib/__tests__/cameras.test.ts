import { describe, expect, it } from 'vitest';

import {
  EVENT_TONE, MEASURED_THINGS, PICTURE_EVERY, cameraTitle, canCalibrate, eventWords, inToMm, inches, measureOf, measureProblemWord, measuredThingWord,
  measurementWords, mmToIn, outlinePoints, pictureEveryWord, pictureKindWord, pictureUrl, sizeWord, sizesWord, summaryWords,
  canSetWhite, whiteFixed, whiteOf, whiteProblemWord, whiteWords,
  type CamMeasure, type CamMeasurement, type Camera,
} from '@/lib/cameras';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import { englishTranslator, makeTranslator } from '@/lib/i18n/translate';

const { t, tn } = englishTranslator;
const cam = (extra: Partial<Camera> = {}): Camera => ({
  board_id: 'cam-a1', line_id: 'l1', machine_id: null, machine_name: null, online: true, last_beat_at: null, camera: 'ok', view: 'clear',
  fw: '2.9.6-cam', cfg_version: 1, view_alert: true, settings: { exposure: -1, gain: -1, flip: false, mirror: false, pic_every_s: 600, snap: 0 },
  last_picture: null, ...extra,
});

describe('the Cameras page words', () => {
  it('a camera by its machine, else its id; its pictures; its events', () => {
    expect(cameraTitle(cam({ machine_name: 'Loom 3' }), t)).toBe('Camera at Loom 3');
    expect(cameraTitle(cam(), t)).toBe('Camera cam-a1');
    expect(pictureUrl('mill 1', 'cam-a1', 42)).toBe('/api/v1/factories/mill%201/cameras/cam-a1/pictures/42');
    expect(pictureUrl('mill 1', 'cam-a1', 42, { small: true })).toBe('/api/v1/factories/mill%201/cameras/cam-a1/pictures/42?small=1');
    expect(['alert', 'snap', 'periodic', 'motion'].map((kind) => pictureKindWord({ kind: kind as never, state: null }, t)))
      .toEqual(['Something in front of it', 'Picture on request', 'Routine picture', 'Movement']);
    expect([eventWords({ state: 'blocked' }, t), eventWords({ state: 'ok' }, t)]).toEqual(['Something in front of the camera', 'The view is clear again']);
    expect([EVENT_TONE({ state: 'blocked' }), EVENT_TONE({ state: 'ok' })]).toEqual(['bad', 'good']);
  });

  it('what the AI model saw: a truck (amber); a hand (red), told until 2026-12-24 and still listed; an event picture says which', () => {
    expect([eventWords({ state: 'truck' }, t), eventWords({ state: 'hand' }, t)]).toEqual(['A truck', 'A hand in front of the camera']);
    expect([EVENT_TONE({ state: 'truck' }), EVENT_TONE({ state: 'hand' })]).toEqual(['warn', 'bad']);
    expect(pictureKindWord({ kind: 'alert', state: 'truck' }, t)).toBe('A truck');
    expect(pictureKindWord({ kind: 'alert', state: 'hand' }, t)).toBe('A hand in front of the camera');
    expect(pictureKindWord({ kind: 'alert', state: 'blocked' }, t)).toBe('Something in front of it');
  });

  it('how often a picture, in words', () => {
    expect(PICTURE_EVERY.map((s) => pictureEveryWord(s, t, tn))).toEqual([
      'Only when something happens or I ask', 'Every 5 minutes', 'Every 10 minutes', 'Every 30 minutes', 'Every hour',
    ]);
    expect([pictureEveryWord(60, t, tn), pictureEveryWord(7200, t, tn)]).toEqual(['Every minute', 'Every 2 hours']);
  });

  it('the sentence first: something in front of one, then cameras off, else all on', () => {
    expect(summaryWords([], t, tn)).toMatchObject({ tone: 'idle', title: 'No camera yet' });
    expect(summaryWords([cam({ view: 'blocked', machine_name: 'Loom 3' }), cam({ online: false })], t, tn))
      .toEqual({ tone: 'bad', badge: 1, title: 'Something is in front of 1 camera', subtitle: 'Camera at Loom 3: check that nobody is blocking it.' });
    expect(summaryWords([cam({ view: 'blocked', online: false })], t, tn)).toMatchObject({ tone: 'warn', title: '1 camera is offline' });   // offline: not "now"
    expect(summaryWords([cam(), cam({ board_id: 'cam-b2' })], t, tn)).toMatchObject({ tone: 'good', title: 'All 2 cameras are on' });
    expect(summaryWords([cam()], t, tn).title).toBe('The camera is on');
  });
});

describe('measuring: the size of what lies under a camera', () => {
  const MEASURE: CamMeasure = { on: true, thing: 'any', distance_mm: 150, mount_mm: null, lens: 0.667, calibrated_at: '2026-12-24T07:00:00.000Z' };
  const PICTURE = { id: 680, kind: 'snap' as const, slot: null, state: null, ev: null, taken_at: '2026-12-24T06:43:21.000Z', width: 640, height: 480, bytes: 51639 };
  // the owner's box, 2026-12-24
  const BOX: CamMeasurement = {
    picture_id: 680, taken_at: '2026-12-24T06:43:21.000Z', width: 640, height: 480, corners: [[28, 54.5], [571.1, 27.2], [571, 412.6], [56.5, 432.7]],
    length_px: 529.3, width_px: 382.3, fit: 0.828, problem: null, length_mm: 186, width_mm: 134, height_mm: null, distance_mm: 150, distance_from: 'setting',
  };
  const measuring = (extra: Partial<Camera> = {}) => cam({ measure: MEASURE, last_picture: PICTURE, last_measurement: BOX, ...extra });

  it('a length in inches, to a tenth; unknown stays unknown, never 0', () => {
    expect([inches(186), inches(254), inches(3024), inches(50)]).toEqual(['7.3', '10.0', '119.1', '2.0']);
    expect([null, undefined, 0, -4, 1, Number.NaN].map((mm) => inches(mm))).toEqual([null, null, null, null, null, null]);
    expect([sizeWord(355, t), sizeWord(null, t)]).toEqual(['14.0 in', null]);
    // the owner's box, by tape 35.5 x 25.8 x 30 cm
    expect(sizesWord({ length_mm: 355, width_mm: 258, height_mm: 300 }, t)).toBe('14.0 × 10.2 × 11.8 in');
    expect(sizesWord({ length_mm: 355, width_mm: 258, height_mm: null }, t)).toBe('14.0 × 10.2 in');
    expect([sizesWord({ length_mm: 355, width_mm: null, height_mm: 300 }, t), sizesWord({ length_mm: null, width_mm: null, height_mm: null }, t)]).toEqual([null, null]);
  });

  it('the unit in Hindi and Gujarati', () => {
    expect(sizeWord(355, makeTranslator(hi, 'hi').t)).toBe('14.0 इंच');
    expect(sizeWord(355, makeTranslator(gu, 'gu').t)).toBe('14.0 ઇંચ');
  });

  it('inches typed in a form are kept as whole millimetres; nothing typed, or no number: none', () => {
    expect([inToMm('6'), inToMm('7.3'), inToMm(' 134 '), inToMm('7,3'), inToMm('0.1')]).toEqual([152, 185, 3404, 185, 3]);
    expect([inToMm(''), inToMm('   '), inToMm('far'), inToMm('0'), inToMm('-3')]).toEqual([null, null, null, null, null]);
    expect([mmToIn(152), mmToIn(186), mmToIn(3412), mmToIn(null), mmToIn(undefined)]).toEqual(['6', '7.3', '134.3', '', '']);
  });

  it('a box left as it was keeps its millimetres, whatever its rounded inches come to; one that was changed does not', () => {
    expect(inToMm(mmToIn(3412), 3412)).toBe(3412);
    expect(inToMm('134.3')).toBe(3411);             // what the rounded inches would have made of it
    expect(inToMm('134.4', 3412)).toBe(3414);
    expect(inToMm('', 3412)).toBe(null);            // emptied on purpose
  });

  it('a camera the server says nothing of measuring for: not measuring', () => {
    expect(measureOf(cam())).toEqual({ on: false, thing: 'any', distance_mm: null, mount_mm: null, lens: null, calibrated_at: null });
    expect(measureOf(measuring())).toBe(MEASURE);
    expect(measurementWords(cam({ last_picture: PICTURE }), t)).toBeNull();
    expect(measurementWords(measuring({ measure: { ...MEASURE, on: false } }), t)).toBeNull();
  });

  it('the outline as the points of a shape on the picture; none without four corners', () => {
    expect(outlinePoints(BOX)).toBe('28,54.5 571.1,27.2 571,412.6 56.5,432.7');
    expect([outlinePoints({ corners: null }), outlinePoints(null), outlinePoints(undefined)]).toEqual([null, null, null]);
    expect(outlinePoints({ corners: [[1, 2], [3, 4]] })).toBeNull();
  });

  it('its size under the picture: length x width, with where the distance came from; the height too when it is known', () => {
    expect(measurementWords(measuring(), t)).toEqual({ tone: 'good', title: '7.3 × 5.3 in', subtitle: 'Length × width · Distance 5.9 in, as typed in Settings' });
    const block = { ...BOX, length_mm: 3024, width_mm: 1708, height_mm: 1500, distance_mm: 3412, distance_from: 'camera' as const };
    expect(measurementWords(measuring({ last_measurement: block }), t))
      .toEqual({ tone: 'good', title: '119.1 × 67.2 × 59.1 in', subtitle: 'Length × width × height · Distance 134.3 in, read by the camera' });
  });

  it('an outline but no size yet: what is still to set (the distance first, then the scale)', () => {
    const noSize = { ...BOX, length_mm: null, width_mm: null };
    expect(measurementWords(measuring({ last_measurement: { ...noSize, distance_mm: null, distance_from: null } }), t))
      .toEqual({ tone: 'warn', title: 'Outline found. Set the distance to it in Settings to get its size.' });
    expect(measurementWords(measuring({ last_measurement: noSize }), t))
      .toEqual({ tone: 'warn', title: 'Outline found. Set the scale once in Settings, from one thing whose length you know, to get its size.' });
  });

  it('no outline: why, in words that say what to do', () => {
    const none = (problem: string) => measurementWords(measuring({ last_measurement: { ...BOX, corners: null, length_px: null, width_px: null, length_mm: null, width_mm: null, problem } }), t);
    expect(none('not_in_view')).toEqual({ tone: 'warn', title: 'Not measured: it is not wholly in the picture. All four sides must be inside it.' });
    expect(none('no_four_sides')?.title).toBe('Not measured: no four straight sides found. Keep it under the middle of the picture, on its own and wholly in view.');
    expect(none('too_small')?.title).toBe('Not measured: it is too small in the picture. Bring the camera closer.');
    expect(none('no_outline')?.title).toBe('Nothing to measure in this picture: nothing stands out under the camera, or it fills the whole picture.');
    expect(measureProblemWord('something new', t)).toBe(measureProblemWord('no_outline', t));
  });

  it('no picture yet, or the newest picture not measured (the sizes of an older one are never shown under it)', () => {
    expect(measurementWords(measuring({ last_picture: null, last_measurement: null }), t)).toEqual({ tone: 'idle', title: 'No picture to measure yet: ask for one with Take a picture.' });
    expect(measurementWords(measuring({ last_measurement: null }), t)).toEqual({ tone: 'idle', title: 'This picture has not been measured yet.' });
    expect(measurementWords(measuring({ last_picture: { ...PICTURE, id: 681 } }), t)).toEqual({ tone: 'idle', title: 'This picture has not been measured yet.' });
    expect(measurementWords(measuring({ last_measurement: undefined }), t)?.tone).toBe('idle');
  });

  it('a small copy sent ahead of the full-size picture: said so, and its measuring waits for the full-size one', () => {
    const small = { ...PICTURE, id: 690, width: 800, height: 600, preview: true };
    expect(pictureKindWord(small, t)).toBe('Small copy: the full-size picture is on its way');
    expect(pictureKindWord({ ...PICTURE, preview: false }, t)).toBe('Picture on request');
    expect(measurementWords(measuring({ last_picture: small }), t))
      .toEqual({ tone: 'idle', title: 'It is measured when the full-size picture arrives, in a few seconds.' });
    expect(canCalibrate(measuring({ last_picture: small }))).toBe(false);   // the outline on the page is the older picture's
  });

  it('the scale can be set from the newest picture when its outline shows and the distance is known', () => {
    expect(canCalibrate(measuring())).toBe(true);
    expect(canCalibrate(measuring({ last_measurement: { ...BOX, corners: null } }))).toBe(false);
    expect(canCalibrate(measuring({ last_measurement: { ...BOX, distance_mm: null } }))).toBe(false);
    expect(canCalibrate(measuring({ last_picture: { ...PICTURE, id: 681 } }))).toBe(false);   // a newer picture, not measured
    expect(canCalibrate(measuring({ measure: { ...MEASURE, on: false } }))).toBe(false);
    expect(canCalibrate(cam())).toBe(false);
  });

  it('what it measures, in words: anything, or a stone', () => {
    expect(MEASURED_THINGS).toEqual(['any', 'stone']);
    expect(MEASURED_THINGS.map((thing) => measuredThingWord(thing, t))).toEqual(['Anything: a box, a thing of several colours', 'Stone: a block or slab of one material']);
  });
});

describe('a camera\'s white (its colours)', () => {
  const when = (iso: string) => `at ${iso.slice(11, 16)}`;

  it('a server that says nothing of it: the camera\'s own', () => {
    expect(whiteOf(cam())).toEqual({ state: 'auto' });
    expect(whiteOf(cam({ white: { state: 'set', gains: [1500, 1024, 1300], off: 0.01, set_at: null } })).state).toBe('set');
    expect(whiteWords(cam(), t, when)).toEqual({
      tone: 'idle', title: 'Automatic: the camera guesses the colour of the light for each picture, so pictures can come out green and differ from one to the next.',
    });
  });

  it('being set: which picture of how many at most', () => {
    expect(whiteWords(cam({ white: { state: 'setting', round: 3, rounds: 6, started_at: null } }), t, when))
      .toEqual({ tone: 'busy', title: 'Fixing the colours: picture 3 of at most 6. Leave the white sheet under the camera.' });
  });

  it('set: since when (or just "set", when the time was not kept)', () => {
    expect(whiteWords(cam({ white: { state: 'set', gains: [1500, 1024, 1300], off: 0.01, set_at: '2026-12-25T08:00:07.000Z' } }), t, when))
      .toEqual({ tone: 'good', title: 'Fixed on at 08:00: every picture now has true colours, the same in each. Fix them again if the lamp is changed.' });
    expect(whiteWords(cam({ white: { state: 'set', gains: [1500, 1024, 1300], off: null, set_at: null } }), t, when).title)
      .toBe('Fixed: every picture now has true colours, the same in each. Fix them again if the lamp is changed.');
  });

  it('not set: each reason in words, and what the camera is on now', () => {
    expect(['too_dark', 'too_bright', 'not_plain', 'out_of_range', 'no_settle', 'no_answer', 'something new', null].map((p) => whiteProblemWord(p, t))).toEqual([
      'Not fixed: the white sheet came out too dark. Give it more light and try again.',
      'Not fixed: the white sheet came out burnt white. Give it less light and try again.',
      'Not fixed: no plain white sheet lay under the middle of the picture.',
      'Not fixed: this light is too coloured to correct.',
      'Not fixed: the colours did not settle. Keep the light steady and try again.',
      'Not fixed: the camera did not answer. See that it is on and try again.',
      'Not fixed. Try again.',
      'Not fixed. Try again.',
    ]);
    expect(whiteWords(cam({ white: { state: 'failed', problem: 'not_plain', at: null, fixed: false } }), t, when))
      .toEqual({ tone: 'warn', title: 'Not fixed: no plain white sheet lay under the middle of the picture. It is on automatic.' });
    expect(whiteWords(cam({ white: { state: 'failed', problem: 'no_answer', at: null, fixed: true } }), t, when).title)
      .toBe('Not fixed: the camera did not answer. See that it is on and try again. It is on the colours fixed before.');
  });

  it('"Back to automatic" only when a fixed white is in use', () => {
    const base = cam();
    expect(whiteFixed(base)).toBe(false);
    expect(whiteFixed(cam({ white: { state: 'setting', round: 1, rounds: 6, started_at: null } }))).toBe(false);
    expect(whiteFixed(cam({ white: { state: 'failed', problem: 'too_dark', at: null, fixed: false } }))).toBe(false);
    expect(whiteFixed(cam({ white: { state: 'set', gains: [1500, 1024, 1300], off: null, set_at: null } }))).toBe(true);
    expect(whiteFixed(cam({ white: { state: 'failed', problem: 'too_dark', at: null, fixed: true } }))).toBe(true);
    expect(whiteFixed(cam({ settings: { ...base.settings, wb: [1500, 1024, 1300] } }))).toBe(true);   // gains in use, whatever the state says
  });

  it('a camera\'s software knows how from 2.12 on; one that has not said is taken as able', () => {
    expect(['2.12.0-cam-uxga', '2.12.0-cam-uxga-usb', '2.13.1-cam', '3.0.0-cam', '2.100.0-cam'].map(canSetWhite)).toEqual([true, true, true, true, true]);
    expect(['2.11.9-cam', '2.10.5-cam-uxga-usb', '2.9.6-cam', '1.99.0'].map(canSetWhite)).toEqual([false, false, false, false]);
    expect([null, undefined, '', 'dev'].map(canSetWhite)).toEqual([true, true, true, true]);
  });
});
