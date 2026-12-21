/**
 * The app watching its own start (lib/boot-watch.ts): page loads noted, a load left cleanly told from one that
 * crashed, three loads within twenty seconds a loop (reported once per loop), and an error said short.
 */
import { describe, expect, it } from 'vitest';

import {
  LOADS_KEPT, LOOP_WINDOW_MS, addLoad, dueAgain, errorDetail, loadOf, loopNow, markLeft, markSwChanged, notesKeptAcrossStarts, readLoads, reportLoopNow, type LoadNote,
} from '@/lib/boot-watch';

const load = (at: number, extra: Partial<LoadNote> = {}): LoadNote => ({ at, nav: 'reload', path: '/', clean: false, ...extra });

describe('the loads noted', () => {
  it('read back as written; anything else is no note', () => {
    const notes = [load(1), load(2, { clean: true })];
    expect(readLoads(JSON.stringify(notes))).toEqual(notes);
    for (const bad of [null, undefined, '', 'not json', '{"a":1}', '[1, null, {"at":"x"}]']) expect(readLoads(bad), String(bad)).toEqual([]);
    expect(readLoads(JSON.stringify([load(1), { at: 2 }]))).toEqual([load(1)]);
  });

  it('a load is added open (not left yet); only the newest are kept', () => {
    let notes: LoadNote[] = [];
    for (let i = 0; i < LOADS_KEPT + 4; i += 1) notes = addLoad(notes, { at: i, nav: 'navigate', path: '/' });
    expect(notes).toHaveLength(LOADS_KEPT);
    expect(notes[0].at).toBe(4);
    expect(notes.every((n) => n.clean === false)).toBe(true);
  });

  it('left cleanly: that load only (one never left cleanly crashed)', () => {
    const notes = markLeft([load(1), load(2)], 2);
    expect(notes).toEqual([load(1), load(2, { clean: true })]);
  });
});

describe('a loop', () => {
  it('three loads within twenty seconds; two, or three spread out, are none', () => {
    const now = 100_000;
    expect(loopNow([load(now - 6_000), load(now - 3_000), load(now)], now)).toHaveLength(3);
    expect(loopNow([load(now - 3_000), load(now)], now)).toBeNull();
    expect(loopNow([load(now - LOOP_WINDOW_MS - 1), load(now - 3_000), load(now)], now)).toBeNull();
    expect(loopNow([load(now - 40_000), load(now - 30_000), load(now - 9_000), load(now - 4_000), load(now)], now)).toHaveLength(3);
  });

  it('reported once while it goes on; again once it has stopped and a new one starts', () => {
    expect(reportLoopNow(null, 1_000)).toBe(true);
    expect(reportLoopNow('1000', 5_000)).toBe(false);
    expect(reportLoopNow('1000', 1_000 + LOOP_WINDOW_MS + 1)).toBe(true);
    expect(reportLoopNow('garbage', 5_000)).toBe(true);
    expect(reportLoopNow('9000', 5_000)).toBe(true);   // a clock set back
  });
});

describe('an error, said short', () => {
  it('its name, message, digest and the start of its stack', () => {
    const error = Object.assign(new TypeError('x is undefined'), { digest: 'abc' });
    const detail = errorDetail(error, { boundary: 'page' });
    expect(detail).toMatchObject({ name: 'TypeError', message: 'x is undefined', digest: 'abc', boundary: 'page' });
    expect(String(detail.stack)).toContain('TypeError');
  });

  it('a thrown string, nothing at all, or something long', () => {
    expect(errorDetail('boom').message).toBe('boom');
    expect(errorDetail(undefined)).toMatchObject({ name: null, message: null, stack: null });
    expect(String(errorDetail(new Error('m'.repeat(2000))).message)).toHaveLength(400);
  });
});

describe('how a load came, as the browser says it', () => {
  it('its way, from a cache or not, and its redirects (a sign-in renewed on the way: 2)', () => {
    expect(loadOf({ type: 'reload', transferSize: 0, redirectCount: 0 })).toEqual({ nav: 'reload', cached: true, redirects: 0 });
    expect(loadOf({ type: 'navigate', transferSize: 12_400, redirectCount: 2 })).toEqual({ nav: 'navigate', cached: false, redirects: 2 });
    expect(loadOf(undefined)).toEqual({ nav: '?', cached: null, redirects: null });
    expect(loadOf({ type: 7, transferSize: '0' })).toEqual({ nav: '?', cached: null, redirects: null });
  });

  it('a note carries them, and reads back with them', () => {
    const notes = addLoad([], { at: 5, path: '/', ...loadOf({ type: 'reload', transferSize: 0, redirectCount: 2 }) });
    expect(readLoads(JSON.stringify(notes))).toEqual([{ at: 5, path: '/', nav: 'reload', cached: true, redirects: 2, clean: false }]);
  });
});

describe('where the notes are kept', () => {
  it('the installed app (iPhone Home Screen, standalone, the Android app): across starts of the app', () => {
    expect(notesKeptAcrossStarts({ standalone: true })).toBe(true);
    expect(notesKeptAcrossStarts({ displayModeStandalone: true })).toBe(true);
    expect(notesKeptAcrossStarts({ androidApp: true })).toBe(true);
  });

  it('a browser tab: its own (a few tabs opened together are no loop)', () => {
    expect(notesKeptAcrossStarts({ standalone: false, displayModeStandalone: false, androidApp: false })).toBe(false);
    expect(notesKeptAcrossStarts({})).toBe(false);
  });
});

describe('a page whose service worker changed while it was open', () => {
  it('that load only is marked, and the mark reads back', () => {
    const notes = markSwChanged([load(1), load(2)], 2);
    expect(notes).toEqual([load(1), { ...load(2), swChanged: true }]);
    expect(readLoads(JSON.stringify(notes))[1].swChanged).toBe(true);
  });
});

describe('something done at most every so often (a phone saying its worker could not be moved: once a day)', () => {
  const DAY = 24 * 60 * 60_000;
  const NOW = 1_800_000_000_000;

  it('due when never done, when the time kept is not a time, and once the wait is over', () => {
    expect(dueAgain(null, NOW, DAY)).toBe(true);
    expect(dueAgain('', NOW, DAY)).toBe(true);
    expect(dueAgain('yesterday', NOW, DAY)).toBe(true);
    expect(dueAgain(String(NOW - DAY), NOW, DAY)).toBe(true);
  });

  it('not due before; due again when the clock went back (never silent for ever)', () => {
    expect(dueAgain(String(NOW - 1), NOW, DAY)).toBe(false);
    expect(dueAgain(String(NOW - DAY + 1), NOW, DAY)).toBe(false);
    expect(dueAgain(String(NOW + 60_000), NOW, DAY)).toBe(true);
  });
});
