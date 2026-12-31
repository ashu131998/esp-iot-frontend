import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '@/lib/api';
import {
  addProblem, asksTime, atBox, blockChange, blockCut, blockKey, checkWords, formOf, formProblem, gateWord, hasBlocks, newBlock, newForm, noSizeWord, photoWord, producedOf, sizeOf, trolleyOf,
  type AddForm, type Block, type BlockForm, type BlocksResponse, asksCut, queueOf, cutWord, questionOf, loadWord, startsTrolley
} from '@/lib/blocks';
import { englishTranslator } from '@/lib/i18n/translate';

const { t } = englishTranslator;
const block = (number: number, more: Partial<Block> = {}): Block => ({
  camera_id: 'cam-1', number, passed_at: '2026-12-28T08:59:30.000Z', photo: null, length_mm: 355, width_mm: 258, height_mm: 300, edited: false,
  measured: true, camera_size: { length_mm: 355, width_mm: 258, height_mm: 300 }, measuring: false, problem: null,
  state: 'produced', produced_at: '2026-12-28T12:00:00.000Z', deleted_at: null, ...more,
});
/** One the camera has no size of. */
const unmeasured = (more: Partial<Block> = {}) => block(1, { length_mm: null, width_mm: null, height_mm: null, measured: false, camera_size: null, problem: 'not_whole', state: 'queue', produced_at: null, ...more });
const page = (produced: Block[]): BlocksResponse => ({ machine_id: 'g1', cameras: [], queue: [], produced, produced_total: 3, deleted: [], deleted_total: 0 });

describe("a gangsaw's blocks", () => {
  it('only a gangsaw has them; a server that does not say the kind yet: none', () => {
    expect([{ kind: 'gangsaw' }, { kind: 'cutter' }, { kind: 'other' }, {}, undefined, null].map(hasBlocks)).toEqual([true, false, false, false, false, false]);
  });

  it('the pages as one list, each block once, though one moved to the next page meanwhile; two cameras may count alike', () => {
    const pages = [page([block(9), block(8)]), page([block(8), block(7), block(9, { camera_id: 'cam-2' })])];
    expect(producedOf(pages).map(blockKey)).toEqual(['cam-1/9', 'cam-1/8', 'cam-1/7', 'cam-2/9']);
    expect(producedOf([page([])])).toEqual([]);
  });

  it('no size: still being measured, or not measured', () => {
    expect([noSizeWord({ measuring: true }, t), noSizeWord({ measuring: false }, t)]).toEqual(['Measuring…', 'Not measured']);
  });

  it('what the photo is to the size: the one it was measured from only when there is a size, else why there is none', () => {
    const word = (more: Partial<Block>) => photoWord(block(1, more), t);
    expect(word({})).toBe('The size was measured from this photo.');
    expect(word({ measured: false, measuring: true, problem: 'not_whole' })).toBe('Its photos are still being measured. This takes a few minutes.');
    expect(word({ measured: false, problem: 'not_whole' })).toBe('No size: none of its photos shows the whole block.');
    expect(word({ measured: false, problem: 'not_measured' })).toMatch(/^No size: the lidar monitor's scale is not set yet\./);
    for (const problem of ['no_photos', null, 'something new']) expect(word({ measured: false, problem })).toBe('No size: no photo of it was measured.');
    // typed in by hand: said so, with what the camera measured, if it did
    expect(word({ edited: true, length_mm: 400 })).toBe('Size typed in by hand. From this photo the lidar monitor measured 14.0 × 10.2 × 11.8 in.');
    expect(photoWord(unmeasured({ edited: true, length_mm: 400, width_mm: 300 }), t)).toBe('Size typed in by hand: the lidar monitor has none.');
  });

  it('what keeps blocks from coming: no camera, or the camera is off, and since when; nothing while one is on', () => {
    const when = (iso: string) => `<${iso}>`;
    const cam = (online: boolean, last: string | null) => ({ board_id: 'cam-1', online, last_beat_at: last });
    expect(gateWord([], t, when)).toMatch(/^No lidar monitor sends blocks here yet\. On the Lidar monitoring page/);
    expect(gateWord([cam(true, '2026-12-28T10:00:00Z')], t, when)).toBe(null);
    expect(gateWord([cam(false, '2026-12-28T10:00:00Z'), cam(true, '2026-12-28T10:00:00Z')], t, when)).toBe(null);
    expect(gateWord([cam(false, '2026-12-28T09:00:00Z'), cam(false, '2026-12-28T10:00:00Z'), cam(false, null)], t, when))
      .toBe('The lidar monitor is offline since <2026-12-28T10:00:00Z>. Blocks that pass now show here once it is back.');
    expect(gateWord([cam(false, null)], t, when)).toBe('The lidar monitor has not been heard from yet.');
  });
});

describe('editing a block', () => {
  const now = Date.parse('2026-12-28T13:00:00Z');
  const form = (b: Block, more: Partial<BlockForm> = {}) => ({ ...formOf(b), ...more });
  const problem = (b: Block, more: Partial<BlockForm> = {}) => formProblem(b, form(b, more), t, now);
  const change = (b: Block, more: Partial<BlockForm> = {}) => blockChange(b, form(b, more));

  it('the form opens with its size in inches and, of a produced one, when it was produced by the factory\'s clock', () => {
    expect(formOf(block(1))).toEqual({ length: '14', width: '10.2', height: '11.8', at: '2026-12-28T17:30', came: '' });   // 12:00 UTC
    expect(formOf(unmeasured())).toEqual({ length: '', width: '', height: '', at: '', came: '' });
    expect([atBox('2026-12-28T18:30:00.000Z'), atBox('2026-12-28T18:29:59.000Z'), atBox(null)]).toEqual(['2026-12-29T00:00', '2026-12-28T23:59', '']);
    expect([sizeOf(block(1)), sizeOf(unmeasured()), sizeOf({ length_mm: 5, width_mm: null, height_mm: 3 })]).toEqual([{ length_mm: 355, width_mm: 258, height_mm: 300 }, null, null]);
  });

  it('nothing changed: nothing is sent, however its rounded inches read', () => {
    expect(change(block(1))).toBe(null);
    expect(change(unmeasured())).toBe(null);
    expect([problem(block(1)), problem(unmeasured())]).toEqual([null, null]);
  });

  it('one side corrected: the others keep their millimetres', () => {
    expect(change(block(1), { length: '15' })).toEqual({ size: { length_mm: 381, width_mm: 258, height_mm: 300 } });
    expect(change(block(1), { height: '' })).toEqual({ size: { length_mm: 355, width_mm: 258, height_mm: null } });
    expect(change(unmeasured(), { length: '120', width: '75' })).toEqual({ size: { length_mm: 3048, width_mm: 1905, height_mm: null } });
  });

  it('the camera\'s own figures again: no longer a size typed in by hand', () => {
    const typed = block(1, { edited: true, length_mm: 381 });
    expect(formOf(typed).length).toBe('15');
    expect(change(typed)).toBe(null);
    expect(change(typed, { length: '14' })).toEqual({ size: null });
    expect(change(typed, { length: '16' })).toEqual({ size: { length_mm: 406, width_mm: 258, height_mm: 300 } });
  });

  it('when it was produced: by the factory\'s clock, whatever the computer\'s; one in the queue has no such time', () => {
    expect(change(block(1), { at: '2026-12-28T16:05' })).toEqual({ at: '2026-12-28T10:35:00.000Z' });
    expect(change(block(1), { at: '2026-12-28T16:05', width: '10' })).toEqual({ at: '2026-12-28T10:35:00.000Z', size: { length_mm: 355, width_mm: 254, height_mm: 300 } });
    expect(change(unmeasured(), { at: '2026-12-28T16:05' })).toBe(null);
  });

  it('what cannot be saved, and why', () => {
    for (const length of ['0', '-3', 'long']) expect(problem(block(1), { length })).toBe('A size is a number of inches.');
    expect(problem(block(1), { width: '' })).toBe('Give both its length and its width.');
    expect(problem(block(1), { length: '', width: '', height: '' })).toBe('Give both its length and its width.');
    expect(problem(unmeasured(), { height: '60' })).toBe('Give both its length and its width.');
    expect(problem(block(1), { at: '' })).toBe('Give the day and time it was produced.');
    expect(problem(block(1), { at: '2026-12-28T18:31' })).toBe('It cannot be produced in the future.');          // 13:01 UTC
    expect(problem(block(1), { at: '2026-12-28T14:28' })).toBe('It cannot be produced before it passed the gate.'); // it passed at 14:29:30
    expect([problem(block(1), { at: '2026-12-28T14:29' }), problem(block(1, { passed_at: null }), { at: '2026-12-01T00:00' })]).toEqual([null, null]);
  });
});

describe('what is asked of the server', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  function answering(body: unknown) {
    const fetched = vi.fn(async (...args: [string, RequestInit?]) => { void args; return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }); });
    vi.stubGlobal('fetch', fetched);
    return fetched;
  }

  it('a page of the blocks of one machine', async () => {
    const fetched = answering(page([block(9)]));
    expect((await api.machineBlocks('mill 1', 'g1', { limit: 20, offset: 40 })).produced).toHaveLength(1);
    expect(fetched.mock.calls[0][0]).toBe('/api/v1/factories/mill%201/machines/g1/blocks?limit=20&offset=40');
  });

  it('a change of one: by its camera and its number, only what changed', async () => {
    const fetched = answering({ block: block(9) });
    await api.changeBlock('mill 1', 'g1', block(9), { deleted: true });
    const [url, init] = fetched.mock.calls[0];
    expect([url, init?.method, init?.body]).toEqual(['/api/v1/factories/mill%201/machines/g1/blocks/cam-1/9', 'PUT', '{"deleted":true}']);
  });
});

describe('why a trolley\'s count should be looked at', () => {
  it('every reason the server has is in words of its own or "not sure"; the photo\'s sentence for a rough size, and for a block not found', () => {
    const say = (key: string) => key;
    const all = ['not_joined', 'joined_badly', 'photos_missing', 'not_judged', 'judge_not_sure', 'not_placed', 'laser_saw_more', 'not_high', 'step_inside', 'gap_inside', 'rolled_back', 'maybe_cut', 'edges_missing'];
    expect(checkWords({ check: all }, say)).toHaveLength(10);
    expect(checkWords({ check: all }, say)[0]).toBe('Block or cut marble?');   // what somebody can answer stands first
    expect(checkWords({}, say)).toEqual([]);
    const b = { measured: false, measuring: false, problem: null, edited: false, camera_size: null };
    expect(photoWord({ ...b, measured: true, about: true }, say)).toMatch(/roughly/);
    expect(photoWord({ ...b, empty: true }, say)).toMatch(/If it was empty, delete this row/);
    expect(noSizeWord({ measuring: false, empty: true }, say)).toBe('No block seen');
    // it came in and went out again the way it came: not counted, and not said to be empty
    expect(noSizeWord({ measuring: false, empty: true, check: ['rolled_back'] }, say)).toBe('Rolled back out');
    expect(photoWord({ ...b, empty: true, check: ['rolled_back'] }, say)).toMatch(/^This trolley seems to have come in and rolled back out/);
    expect(checkWords({ empty: true, check: ['rolled_back'] }, say)).toEqual(['Did this trolley go in?']);
    expect(checkWords({ check: ['rolled_back'] }, say)).toEqual(['The trolley rolled back.']);
    expect(photoWord({ ...b, problem: 'not_placed' }, say)).toMatch(/not found in the picture/);
  });
  it('counting it failed altogether: it says so once, with what somebody can answer; never "no block seen", nobody looked', () => {
    const say = (key: string) => key;
    const failed = { check: ['not_joined', 'not_judged', 'maybe_cut', 'count_failed'] };
    expect(checkWords(failed, say)).toEqual(['Block or cut marble?', 'This trolley could not be counted: count by eye.']);
    expect(checkWords({ empty: true, check: ['count_failed'] }, say)).toEqual(['This trolley could not be counted: count by eye.']);
    expect(noSizeWord({ measuring: false, empty: true, check: ['count_failed'] }, say)).toBe('Not counted');
    expect(noSizeWord({ measuring: false, ...failed }, say)).toBe('Not measured');
    const b = { measured: false, measuring: false, problem: 'not_placed', edited: false, camera_size: null };
    expect(photoWord({ ...b, empty: true, check: ['count_failed'] }, say)).toBe('This trolley could not be counted. Add the blocks it carries. If it was empty, delete this row.');
    expect(photoWord({ ...b, ...failed }, say)).toBe('No size: no photo of it was measured.');   // not "not found in the picture": it was never looked for
  });
});

describe('the queue as the page shows it (the owner, 2026-12-30: cut marble never in it)', () => {
  const b = (number: number, more: Partial<Block> = {}) => ({ camera_id: 'cam-1', number, n: 1, ...more }) as Block;
  it('a place for each block; none for a trolley with nothing on it; the first of each trolley', () => {
    const { rows, count, passing } = queueOf([b(1), b(2, { n: 1, of: 2 }), b(2, { n: 2, of: 2 }), b(3, { empty: true }), b(4), { ...b(4), camera_id: 'cam-2' }]);
    expect(rows.map((r) => [r.block.number, r.place, r.first])).toEqual([[1, 1, true], [2, 2, true], [2, 3, false], [3, null, true], [4, 4, true], [4, 5, true]]);
    expect([count, passing]).toEqual([5, 0]);
  });
  it('a trolley whose photos are still being read is not in it yet: it may carry cut marble', () => {
    const { rows, count, passing } = queueOf([b(1), b(2, { counting: true }), b(3), b(4, { counting: true })]);
    expect([rows.map((r) => [r.block.number, r.place]), count, passing]).toEqual([[[1, 1], [3, 2]], 2, 2]);
    expect(queueOf([])).toEqual({ rows: [], count: 0, passing: 0 });
  });
  it('how it was taken for cut marble, and what to do if that is wrong', () => {
    const say = (key: string) => key;
    expect((['out', 'cut', 'said', undefined] as const).map((cut_how) => cutWord({ cut_how }, say))).toEqual(['Rolled out', 'Came back in', 'Marked by hand', 'Marked by hand']);
    const taken = { measured: false, measuring: false, problem: null, edited: false, camera_size: null, empty: true, check: [] };
    expect(photoWord({ ...taken, cut_how: 'out' }, say)).toMatch(/^This trolley rolled out, .* put it back\.$/);
    expect(photoWord({ ...taken, cut_how: 'cut' }, say)).toMatch(/^This trolley came back in .* put it back\.$/);
  });
  it('what a trolley is asked, and what each answer changes', () => {
    const say = (key: string) => key;
    expect(questionOf({ check: ['photos_missing', 'maybe_cut'] }, say)).toEqual([{ word: 'Block', change: { cut: false } }, { word: 'Cut marble', change: { cut: true } }]);
    expect(questionOf({ empty: true, check: ['rolled_back'] }, say)).toEqual([{ word: 'Yes', change: { cut: false } }, { word: 'No', change: { deleted: true } }]);
    expect([questionOf({ check: ['rolled_back'] }, say), questionOf({ empty: true, check: ['not_judged'] }, say), questionOf({}, say)]).toEqual([null, null, null]);
  });
  it('asked which it is only where the count says it may be cut marble', () => {
    expect([asksCut({ check: ['photos_missing', 'maybe_cut'] }), asksCut({ check: ['photos_missing'] }), asksCut({})]).toEqual([true, false, false]);
  });
});

describe('a trolley\'s whole load (the owner, 2026-12-31: "even if trolley is not counted right still ill get combined length and breadth right?")', () => {
  const load = { length_mm: 2761, width_mm: 1430, about: false };
  it('in inches, length and width; a rough one says so', () => {
    expect(loadWord({ load, of: 2 }, t)).toBe('108.7 × 56.3 in');
    expect(loadWord({ load: { ...load, about: true }, of: 5 }, t)).toBe('≈ 108.7 × 56.3 in');
  });
  it('a block alone on its trolley: its own size says it; not known, or a server from before: nothing, never 0', () => {
    expect([loadWord({ load, of: 1 }, t), loadWord({ load }, t), loadWord({ load: null, of: 2 }, t), loadWord({ of: 2 }, t)]).toEqual([null, null, null, null]);
  });
  it('it stands on the first row of each trolley in a list, whichever block that is', () => {
    const list = [block(7, { n: 2 }), block(7, { n: 3 }), block(6), block(7, { n: 1 }), block(7, { camera_id: 'cam-2' })];
    expect(list.map((_, i) => startsTrolley(list, i))).toEqual([true, false, true, true, true]);
  });
});

describe('a block cut out of its trolley\'s picture', () => {
  const photo = (x0: number, y0: number, x1: number, y1: number, more = {}) => ({ id: 1, taken_at: '', width: 1800, height: 600, joined: true, corners: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][], ...more });
  /** The part shown, in the picture's pixels. */
  const part = (p: Parameters<typeof blockCut>[0]) => { const c = blockCut(p)!; const w = 1800 / c.width, h = 600 / c.height; return [-c.left * w, -c.top * h, w, h].map(Math.round); };

  it('the block with room round it, in the shape of the frame', () => {
    expect(part(photo(700, 150, 1100, 450))).toEqual([660, 120, 480, 360]);
    expect(part(photo(700, 100, 1300, 400))).toEqual([640, 0, 720, 540]);          // a long one: as wide as it needs, not past the edge
  });

  it('at the end of the trolley: never past the picture; one that fills it: in the middle', () => {
    expect(part(photo(0, 150, 400, 450))).toEqual([0, 120, 480, 360]);
    expect(part(photo(1400, 300, 1800, 600))).toEqual([1320, 240, 480, 360]);
    const [x, y, w, h] = part(photo(0, 0, 900, 600));
    expect([x, w, h > 600, y]).toEqual([0, 1080, true, Math.round((600 - h) / 2)]);
  });

  it('a photo of its own, or no corners: nothing to cut', () => {
    for (const p of [null, photo(1, 1, 2, 2, { joined: false }), photo(1, 1, 2, 2, { corners: null }), photo(1, 1, 2, 2, { width: null }), photo(5, 5, 5, 5)]) expect(blockCut(p)).toBeNull();
  });
});

describe('a block added by hand (the owner, 2026-12-30: "add block is necessary to even add full block")', () => {
  const now = Date.parse('2026-12-30T09:30:00Z');       // 3:00 pm at the factory
  const opened = '2026-12-30T15:00';
  const KEY = 'a-key-of-its-own';
  const empty: AddForm = newForm(null, opened);
  const size = { length: '100', width: '60.5', height: '' };
  const waiting = block(11, { state: 'queue', produced_at: null });
  const byHand = (more: Partial<Block> = {}) => unmeasured({ camera_id: 'hand', number: 7, by_hand: true, trolley: null, passed_at: '2026-12-30T08:00:00.000Z', problem: null, ...more });

  it('the form opens waiting, and it came now; one more of a trolley as the block it was opened at', () => {
    expect(empty).toEqual({ length: '', width: '', height: '', state: 'queue', time: opened });
    expect(newForm(waiting, opened)).toEqual(empty);
    expect(newForm(block(9), opened)).toMatchObject({ state: 'produced', time: '2026-12-28T17:30' });
  });

  it('when it came is not asked of one more of a trolley that passed, since when it is produced is', () => {
    expect([asksTime({ state: 'queue' }, null), asksTime({ state: 'produced' }, null), asksTime({ state: 'queue' }, waiting), asksTime({ state: 'produced' }, waiting)]).toEqual([true, true, false, true]);
  });

  it('which trolley that is: the block\'s own, or the one it was added to; none for one that came on none we saw', () => {
    expect(trolleyOf(waiting)).toEqual({ camera_id: 'cam-1', number: 11 });
    expect(trolleyOf(byHand({ trolley: { camera_id: 'cam-1', number: 11 } }))).toEqual({ camera_id: 'cam-1', number: 11 });
    expect(trolleyOf(byHand())).toBe(null);
  });

  it('what is sent: its size in millimetres; a time only when somebody set one, so "now" is when it is saved', () => {
    expect(newBlock(empty, null, KEY, opened)).toEqual({ key: KEY, state: 'queue', size: null });
    expect(newBlock({ ...empty, ...size, time: '2026-12-29T18:00' }, null, KEY, opened)).toEqual({
      key: KEY, state: 'queue', size: { length_mm: 2540, width_mm: 1537, height_mm: null }, came: '2026-12-29T12:30:00.000Z',
    });
    expect(newBlock({ ...empty, ...size, height: '55', state: 'produced' }, null, KEY, opened)).toEqual({ key: KEY, state: 'produced', size: { length_mm: 2540, width_mm: 1537, height_mm: 1397 } });
    expect(newBlock({ ...empty, state: 'produced', time: '2026-12-29T18:00' }, null, KEY, opened)).toEqual({ key: KEY, state: 'produced', size: null, at: '2026-12-29T12:30:00.000Z' });
  });

  it('one more of a trolley: which, and never when it came', () => {
    expect(newBlock({ ...newForm(waiting, opened), time: '2026-12-29T18:00' }, waiting, KEY, opened)).toEqual({ key: KEY, state: 'queue', size: null, trolley: { camera_id: 'cam-1', number: 11 } });
    expect(newBlock(newForm(block(9), opened), block(9), KEY, opened)).toEqual({ key: KEY, state: 'produced', size: null, trolley: { camera_id: 'cam-1', number: 9 }, at: '2026-12-28T12:00:00.000Z' });
  });

  it('what cannot be added, and why; without a size it can', () => {
    const why = (more: Partial<AddForm>, on: Block | null = null) => addProblem({ ...empty, ...more }, on, t, now);
    expect([why({}), why(size), why({ state: 'produced' }), why({}, waiting)]).toEqual([null, null, null, null]);
    expect(why({ length: '100' })).toBe('Give both its length and its width.');
    expect(why({ height: '40' })).toBe('Give both its length and its width.');
    expect(why({ ...size, width: 'wide' })).toBe('A size is a number of inches.');
    expect(why({ time: '' })).toBe('Give the day and time it came.');
    expect(why({ time: '2026-12-30T15:01' })).toBe('It cannot have come in the future.');
    expect(why({ time: '2025-12-28T15:00' })).toBe('That is more than a year ago: check the date.');
    expect(why({ state: 'produced', time: '' })).toBe('Give the day and time it was produced.');
    expect(why({ state: 'produced', time: '2027-01-01T00:00' })).toBe('It cannot be produced in the future.');
    expect(why({ state: 'produced', time: '2016-12-30T10:00' })).toBe('That is more than a year ago: check the date.');
    expect(why({ state: 'produced', time: '2026-12-28T14:00' }, waiting)).toBe('It cannot be produced before it passed the gate.');   // it passed at 2:29 pm
    expect(why({ time: '' }, waiting)).toBe(null);                                                                                    // not asked
  });

  it('edited like any other, and when it came with it: only of one that waits and came on no trolley we saw', () => {
    const own = byHand();
    const form = formOf(own);
    expect(form).toEqual({ length: '', width: '', height: '', at: '', came: '2026-12-30T13:30' });
    expect([formProblem(own, form, t, now), blockChange(own, form)]).toEqual([null, null]);
    expect(blockChange(own, { ...form, came: '2026-12-30T12:00' })).toEqual({ came: '2026-12-30T06:30:00.000Z' });
    expect(blockChange(own, { ...form, ...size })).toEqual({ size: { length_mm: 2540, width_mm: 1537, height_mm: null } });
    expect(formProblem(own, { ...form, came: '' }, t, now)).toBe('Give the day and time it came.');
    expect(formProblem(own, { ...form, came: '2026-12-30T15:01' }, t, now)).toBe('It cannot have come in the future.');
    // nobody has said when it came (added as produced, then put back): it can stay so, or be said now
    const unknown = byHand({ passed_at: null });
    expect(formProblem(unknown, { ...formOf(unknown), ...size }, t, now)).toBe(null);
    expect(blockChange(unknown, { ...formOf(unknown), came: '2026-12-30T12:00' })).toEqual({ came: '2026-12-30T06:30:00.000Z' });
    expect(formOf(byHand({ trolley: { camera_id: 'cam-1', number: 11 } })).came).toBe('');
    expect(formOf(waiting).came).toBe('');
    // produced: not before it came
    const made = byHand({ state: 'produced', produced_at: '2026-12-30T09:00:00.000Z' });
    expect(formProblem(made, { ...formOf(made), at: '2026-12-30T13:00' }, t, now)).toBe('It cannot be produced before it came.');
    expect(formProblem({ ...made, trolley: { camera_id: 'cam-1', number: 11 } }, { ...formOf(made), at: '2026-12-30T13:00' }, t, now)).toBe('It cannot be produced before it passed the gate.');
  });

  it('at its photo: it was added by hand, and the photo is its trolley\'s; no photo: said so', () => {
    expect(photoWord(byHand(), t)).toBe('Added by hand, without a photo.');
    expect(photoWord(byHand({ photo: { id: 1, taken_at: '2026-12-30T08:00:00.000Z', width: 1, height: 1, corners: null } }), t)).toBe('Added by hand. The photo shows its trolley.');
  });

  it('is asked of the server, for one machine', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"block":{}}', { status: 201, headers: { 'content-type': 'application/json' } }));
    await api.addBlock('mill 1', 'g1', newBlock({ ...empty, ...size }, null, KEY, opened));
    const [url, init] = fetched.mock.calls[0];
    expect([url, init?.method, JSON.parse(String(init?.body))]).toEqual(['/api/v1/factories/mill%201/machines/g1/blocks', 'POST', { key: KEY, state: 'queue', size: { length_mm: 2540, width_mm: 1537, height_mm: null } }]);
  });
});
