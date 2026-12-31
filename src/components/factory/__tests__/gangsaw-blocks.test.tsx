/**
 * A gangsaw's table of blocks rendered with sample data (server render): the queue in the order the blocks came, then
 * what was produced; each with the photo its size was measured from, when that was taken, and its size in inches; what
 * its admin can do with each row and a worker cannot; no size, no photo, no camera; a block opened, edited, deleted; Hindi
 * and Gujarati.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { blocksQueryKey, type Block, type BlocksResponse } from '@/lib/blocks';
import { LocaleProvider } from '@/lib/i18n/context';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';

const auth = { canWriteFactory: true };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth }));

const { BlockAdd, BlockDelete, BlockDetails, BlockEdit, BlocksCard } = await import('@/components/factory/gangsaw-blocks');

const F = 'mill-01', G = 'g1';
const photo = (id: number, taken: string) => ({ id, taken_at: taken, width: 1600, height: 1200, corners: [[185, 83], [877, 129], [858, 1040], [150, 1055]] as [number, number][] });
const block = (number: number, more: Partial<Block> = {}): Block => ({
  camera_id: 'cam-1', number, passed_at: '2026-12-28T08:59:30.000Z', photo: photo(number * 10, '2026-12-28T08:59:27.000Z'),
  length_mm: 355, width_mm: 258, height_mm: 300, edited: false, measured: true, camera_size: { length_mm: 355, width_mm: 258, height_mm: 300 }, measuring: false, problem: null,
  state: 'queue', produced_at: null, deleted_at: null, ...more,
});
const made = (number: number, at: string, more: Partial<Block> = {}) => block(number, { state: 'produced', produced_at: at, ...more });
const deleted = (number: number, more: Partial<Block> = {}) => block(number, { deleted_at: '2026-12-28T09:00:00.000Z', ...more });
const ON = [{ board_id: 'cam-1', online: true, last_beat_at: '2026-12-28T09:00:00.000Z' }];
const response = (more: Partial<BlocksResponse> = {}): BlocksResponse => ({
  machine_id: G, cameras: ON, queue: [block(11), block(12, { length_mm: 3048, width_mm: 1905, height_mm: null, photo: photo(120, '2026-12-28T10:15:00.000Z') })],
  produced: [made(9, '2026-12-28T06:30:00.000Z'), made(8, '2026-12-27T14:00:00.000Z')], produced_total: 2, deleted: [], deleted_total: 0, ...more,
});

function render(node: ReactNode, data: BlocksResponse | null = null, locale: 'en' | 'hi' | 'gu' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (data) client.setQueryData(blocksQueryKey(F, G), { pages: [data], pageParams: [0] });
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={locale} messages={{ en: null, hi, gu }[locale]}>{node}</LocaleProvider>
    </QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}
const table = (more: Partial<BlocksResponse> = {}, locale: 'en' | 'hi' | 'gu' = 'en') => render(<BlocksCard factoryId={F} machineId={G} />, response(more), locale);
/** The table's own rows (computers), without the phone's list under it. */
const rows = (html: string) => html.slice(html.indexOf('<table'), html.indexOf('</table>')).split('<tr').slice(1);
/** What a person reads of it. */
const words = (html: string) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
const asWorker = (run: () => void) => { auth.canWriteFactory = false; try { run(); } finally { auth.canWriteFactory = true; } };

describe('the table', () => {
  it('the queue first, in the order they came, then what was produced', () => {
    const html = table();
    expect(html).toContain('2 blocks in the queue · 2 produced');
    const order = rows(html).map((r) => /data-block="cam-1\/(\d+)"/.exec(r)?.[1] ?? (/In queue/.test(r) ? 'In queue' : /scope="colgroup"[^>]*>Produced/.test(r) ? 'Produced' : null)).filter(Boolean);
    expect(order).toEqual(['In queue', '11', '12', 'Produced', '9', '8']);
  });

  it('each with the photo it was measured from (its small copy, the outline on it), when that was taken, and its size in inches', () => {
    const [first, second] = rows(table()).filter((r) => r.includes('data-block'));
    expect(first).toContain('/api/v1/factories/mill-01/cameras/cam-1/pictures/110?small=1');
    expect(first).toContain('<polygon points="185,83 877,129 858,1040 150,1055"');
    expect(words(first)).toMatch(/28 Dec, 0?2:29 pm/);   // 08:59 UTC is 2:29 pm in India
    expect([...first.matchAll(/tabular-nums">([^<]*)</g)].map((m) => m[1])).toEqual(['14.0', '10.2', '11.8']);
    expect(first).toContain('>No. 1</span>');
    expect([...second.matchAll(/tabular-nums">([^<]*)</g)].map((m) => m[1])).toEqual(['120.0', '75.0', '—']);   // a height not known: never 0
    expect(second).toContain('>No. 2</span>');
    const html = table();
    for (const head of ['Photo', 'Photo taken', 'Length (in)', 'Width (in)', 'Height (in)', 'Status']) expect(html).toContain(`>${head}</th>`);
    expect(html).not.toMatch(/\bcm\b/);
  });

  it('a produced block says since when; every row can be edited and deleted, and one in the queue marked as produced', () => {
    const list = rows(table()).filter((r) => r.includes('data-block'));
    for (const label of ['Edit', 'Delete']) expect(list.every((r) => r.includes(`aria-label="${label}"`))).toBe(true);
    expect(list[2]).toContain('aria-label="Produced"');
    expect(words(list[2])).toContain('28 Dec, 12:00 pm');
    expect(list.map((r) => r.includes('Mark as produced'))).toEqual([true, true, false, false]);
  });

  it('a worker sees the same table and can change nothing', () => {
    asWorker(() => {
      const html = table({ deleted: [deleted(5)], deleted_total: 1 });
      expect(rows(html).filter((r) => r.includes('data-block'))).toHaveLength(4);
      for (const text of ['Mark as produced', 'aria-label="Edit"', 'aria-label="Delete"', '1 deleted']) expect(html).not.toContain(text);
    });
  });

  it('on a phone: one row a block, its size with the unit, a tap opens it', () => {
    const html = table();
    const phone = html.slice(html.indexOf('</table>'));
    expect(phone).toMatch(/<button[^>]*data-block="cam-1\/11"/);
    expect(phone).toContain('14.0 × 10.2 × 11.8 in');
    expect(phone).toContain('120.0 × 75.0 in');
    expect(phone).toContain('>No. 1</span>');
    expect(phone).toContain('aria-label="Produced"');
    expect(words(phone)).not.toContain('28 Dec, 12:00 pm');   // since when it is produced: a tap tells it
  });

  it('no size yet, no size at all, no photo: said so', () => {
    const none = { measured: false, length_mm: null, width_mm: null, height_mm: null, camera_size: null };
    const html = table({ queue: [block(11, { ...none, measuring: true }), block(12, { ...none, problem: 'not_whole', photo: { ...photo(120, '2026-12-28T10:15:00.000Z'), corners: null } }), block(13, { ...none, photo: null })] });
    const [one, two, three] = rows(html).filter((r) => r.includes('data-block'));
    expect(one).toContain('Measuring…');
    expect(two).toContain('Not measured');
    expect(two).not.toContain('<polygon');
    expect(three).toContain('aria-label="No photo"');
    expect(html).not.toMatch(/>0(\.0)?</);
  });

  it('nothing yet: both parts say so; no camera, a camera that is off: what to do', () => {
    const empty = table({ queue: [], produced: [], produced_total: 0 });
    expect(empty).toContain('0 blocks in the queue · 0 produced');
    expect(empty).toContain('No block is waiting.');
    expect(empty).toContain('Nothing produced yet.');
    expect(empty).not.toContain('bg-amber-50 px-3');
    expect(table({ cameras: [] })).toContain('No lidar monitor sends blocks here yet.');
    expect(table({ cameras: [{ ...ON[0], online: false }] })).toMatch(/The lidar monitor is offline since 28 Dec, 0?2:30/);
  });

  it('what was deleted: how many, folded away; a server that says nothing of it yet: none', () => {
    const html = table({ deleted: [deleted(5)], deleted_total: 1 });
    expect(html).toContain('1 deleted · Show');
    expect(html).not.toContain('Put back');
    expect(table({ deleted: undefined, deleted_total: undefined })).not.toContain('deleted');
  });

  it('a size typed in by hand is the one shown, and said to be so', () => {
    const typed = block(11, { edited: true, length_mm: 3048, width_mm: 1905, height_mm: null, measured: false, camera_size: null, photo: { ...photo(110, '2026-12-28T08:59:27.000Z'), corners: null } });
    const html = table({ queue: [typed, block(12)] });
    const [first, second] = rows(html).filter((r) => r.includes('data-block'));
    expect([...first.matchAll(/tabular-nums">([^<]*)</g)].map((m) => m[1])).toEqual(['120.0', '75.0', '—']);
    expect([first.includes('Edited'), second.includes('Edited')]).toEqual([true, false]);
    expect(words(html.slice(html.indexOf('</table>')))).toMatch(/120\.0 × 75\.0 in ?28 Dec, 0?2:29 pm · Edited/);
  });

  it('more was produced than the first page: how many of them show', () => {
    const list = Array.from({ length: 20 }, (_, i) => made(100 - i, '2026-12-28T06:30:00.000Z'));
    expect(table({ produced: list, produced_total: 41 })).toContain('Showing 20 of 41');
  });

  it('in Hindi and in Gujarati', () => {
    for (const [locale, words] of [['hi', hi], ['gu', gu]] as const) {
      const html = table({}, locale);
      for (const key of ['Blocks', 'In queue', 'Produced', 'Length (in)', 'Mark as produced']) expect(html).toContain(words[key]);
      expect(html).toContain(words['{n} in'].replace('{n}', '14.0 × 10.2 × 11.8'));
      expect(html).not.toMatch(/>(Blocks|In queue|Produced|Photo taken|Status)</);
    }
  });
});

const doing = { factoryId: F, canWrite: true, busy: null as string | null, change: () => {}, open: () => {}, addTo: () => {} };

describe('a block opened', () => {
  const opened = (b: Block, more: Partial<typeof doing> = {}, error: string | null = null) => render(<BlockDetails block={b} place={1} doing={{ ...doing, ...more }} error={error} />);

  it('the photo it was measured from, whole, its size, and when to the second the photo was taken', () => {
    const html = opened(block(11));
    expect(html).toContain('/pictures/110"');
    expect(html).toContain('The size was measured from this photo.');
    for (const size of ['14.0', '10.2', '11.8']) expect(html).toContain(`>${size}</dd>`);
    expect(html).toMatch(/28 Dec 2026, 0?2:29:27/);
    expect(html).toMatch(/Passed the gate<\/dt><dd>28 Dec 2026, 0?2:29:30/);
  });

  it('what can be done with it: in the queue, produced, deleted; a worker: nothing', () => {
    const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => words(m[1]));
    expect(buttons(opened(block(11)))).toEqual(['Mark as produced', 'Edit', 'Delete', 'Add a block to this trolley']);
    const produced = opened(made(11, '2026-12-28T12:00:00.000Z'));
    expect(buttons(produced)).toEqual(['Back to the queue', 'Edit', 'Delete', 'Add a block to this trolley']);
    expect(words(produced)).toMatch(/Produced ?28 Dec, 0?5:30 pm/);
    const gone = opened(deleted(11, { state: 'produced', produced_at: '2026-12-28T12:00:00.000Z' }));
    expect(buttons(gone)).toEqual(['Put back']);
    expect(words(gone)).toMatch(/Produced ?28 Dec, 0?5:30 pm ?Deleted ?28 Dec, 0?2:30 pm/);
    expect(opened(deleted(11))).not.toContain('In queue');   // it has no place there now
    expect(opened(block(11), { canWrite: false })).not.toContain('<button');
  });

  it('while it is being saved the buttons wait; a refusal is said', () => {
    const busy = opened(block(11), { busy: 'cam-1/11' });
    expect(busy).toContain('Saving…');
    expect(busy.match(/<button[^>]*disabled=""/g)).toHaveLength(4);
    expect(opened(block(11), {}, 'No such block at this gangsaw')).toContain('No such block at this gangsaw');
  });

  it('no size: the photo is not called the measured one', () => {
    const html = opened(block(11, { measured: false, length_mm: null, width_mm: null, height_mm: null, camera_size: null, problem: 'not_whole', passed_at: null }));
    expect(html).toContain('No size: none of its photos shows the whole block.');
    expect(html).not.toContain('The size was measured from this photo.');
    expect(html).not.toContain('Length (in)');
    expect(html).toMatch(/Passed the gate<\/dt><dd>—/);
  });
});

describe('a block edited or deleted', () => {
  const edit = (b: Block, error: string | null = null, locale: 'en' | 'hi' = 'en') => render(<BlockEdit block={b} doing={doing} error={error} onCancel={() => {}} />, null, locale);
  const boxes = (html: string) => [...html.matchAll(/<input[^>]*type="([^"]*)"[^>]*value="([^"]*)"/g)].map((m) => [m[1], m[2]]);

  it('the form: its size in inches, what the camera measured; nothing to save until something is changed', () => {
    const html = edit(block(11));
    expect(boxes(html)).toEqual([['number', '14'], ['number', '10.2'], ['number', '11.8']]);
    expect(html).toContain('The lidar monitor measured 14.0 × 10.2 × 11.8 in.');
    expect(html).not.toContain('Use it');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Save/);
    expect(html).not.toContain('Produced on');
  });

  it('a produced one: when, too, no earlier than it passed the gate', () => {
    const html = edit(made(11, '2026-12-28T12:00:00.000Z'));
    expect(boxes(html).at(-1)).toEqual(['datetime-local', '2026-12-28T17:30']);
    expect(html).toContain('min="2026-12-28T14:29"');
  });

  it('a size typed in before: the camera\'s own is one tap away; the camera has none: nothing said of it', () => {
    expect(edit(block(11, { edited: true, length_mm: 381 }))).toContain('Use it');
    const none = edit(block(11, { measured: false, length_mm: null, width_mm: null, height_mm: null, camera_size: null }));
    expect(boxes(none).map((b) => b[1])).toEqual(['', '', '']);
    expect(none).not.toContain('The lidar monitor measured');
    expect(edit(block(11), 'The width must be between 0.4 and 393.7 inches')).toContain('The width must be between');
    expect(edit(made(11, '2026-12-28T12:00:00.000Z'), null, 'hi')).toContain(hi['Produced on']);
  });

  it('deleting asks first: which block, and that it can be put back', () => {
    const html = render(<BlockDelete block={block(11)} doing={doing} error={null} onCancel={() => {}} />);
    expect(html).toContain('14.0 × 10.2 × 11.8 in');
    expect(html).toContain('It leaves the table and is no longer counted. It can be put back from the end of the table.');
    expect(html).toMatch(/bg-red-600[^>]*>Delete</);
    expect(render(<BlockDelete block={block(11)} doing={{ ...doing, busy: 'cam-1/11' }} error="No" onCancel={() => {}} />)).toContain('Deleting…');
  });
});

describe('several blocks on one trolley (the owner, 2026-12-29: "mark it in the ui dashboard")', () => {
  const list = (html: string) => rows(html).filter((r) => r.includes('data-block'));

  it('a row a block, each says which it is; a count that is not sure is marked, with why', () => {
    const html = table({ queue: [1, 2].map((n) => block(20, { n, of: 2, check: ['joined_badly', 'not_joined', 'gap_inside'] })), produced: [], produced_total: 0 });
    expect(list(html).map((r) => /data-block="([^"]+)"/.exec(r)?.[1])).toEqual(['cam-1/20', 'cam-1/20/2']);
    expect(words(list(html)[1])).toContain('Block 2 of 2');
    // every row is marked, the reason stands once a trolley
    expect(words(list(html)[0])).toContain('Please check: The photos could not be joined: count by eye. One block may be two.');
    expect(words(list(html)[1])).toMatch(/Please check(?!:)/);
    expect(words(list(table())[0])).not.toMatch(/Please check|Block 1 of/);
    expect(words(table({ queue: [block(20, { check: ['judge_not_sure'] })] }, 'hi'))).toContain('कृपया जाँचें: गिनती पक्की नहीं है।');
    expect(words(table({ queue: [block(20, { n: 1, of: 3 })] }, 'gu'))).toContain('3 માંથી બ્લોક 1');
  });

  it('how large they are together (the owner, 2026-12-31): once a trolley, in the queue and among the produced, on a computer and on a phone; opened, at each', () => {
    const load = { length_mm: 2761, width_mm: 1430, about: false };
    const html = table({
      queue: [block(20, { n: 1, of: 2, load }), block(20, { n: 2, of: 2, load }), block(21, { load })],
      produced: [1, 2].map((n) => made(19, '2026-12-28T12:00:00.000Z', { n, of: 2, load: { ...load, about: true } })), produced_total: 2,
    });
    const said = (r: string) => /Whole load: [^<]*/.exec(r)?.[0] ?? null;
    expect(list(html).map(said)).toEqual(['Whole load: 108.7 × 56.3 in', null, null, 'Whole load: ≈ 108.7 × 56.3 in', null]);
    const phone = html.slice(html.indexOf('</table>')).split('<button').filter((r) => r.includes('data-block='));
    expect(phone.map(said)).toEqual(['Whole load: 108.7 × 56.3 in', null, null, 'Whole load: ≈ 108.7 × 56.3 in', null]);
    // the first of them deleted: the next one says it
    expect(list(table({ queue: [block(20, { n: 2, of: 2, load })] })).map(said)[0]).toBe('Whole load: 108.7 × 56.3 in');
    // a server from before, or a size that is not known: nothing
    expect(table({ queue: [1, 2].map((n) => block(20, { n, of: 2 })) })).not.toContain('Whole load');
    expect(table({ queue: [1, 2].map((n) => block(20, { n, of: 2, load: null })) })).not.toContain('Whole load');
    expect(words(table({ queue: [block(20, { n: 1, of: 2, load })] }, 'hi'))).toContain('पूरा लोड: 108.7 × 56.3 इंच');
    expect(words(table({ queue: [block(20, { n: 1, of: 2, load })] }, 'gu'))).toContain('આખો લોડ: 108.7 × 56.3 ઇંચ');
    const doing = { factoryId: F, canWrite: true, busy: null, change: () => {}, open: () => {}, addTo: () => {} };
    const opened = (more: Partial<Block>) => words(render(<BlockDetails block={block(20, more)} place={2} doing={doing} error={null} />));
    expect(opened({ n: 2, of: 2, load })).toContain('Whole load108.7 × 56.3 in');
    expect(opened({ load })).not.toContain('Whole load');
  });

  it('each row shows its own block, cut out of the trolley\'s picture; opened, the whole trolley is under it', () => {
    const joined = { ...photo(1, '2026-12-28T08:59:27.000Z'), width: 1800, height: 600, joined: true, corners: [[700, 100], [1100, 100], [1100, 400], [700, 400]] as [number, number][] };
    const one = block(20, { n: 2, of: 3, photo: joined, about: true, check: ['judge_not_sure'] });
    expect(list(table({ queue: [one] }))[0]).toContain('data-block-cut');
    expect(list(table())[0]).not.toContain('data-block-cut');
    const doing = { factoryId: F, canWrite: true, busy: null, change: () => {}, open: () => {}, addTo: () => {} };
    const html = render(<BlockDetails block={one} place={1} doing={doing} error={null} />);
    expect(html.match(/<img/g)).toHaveLength(2);
    expect(words(html)).toContain('The whole trolley');
    expect(words(html)).toContain('Please check: The count is not sure.');
    expect(words(html)).toContain('≈ 14.0');
    expect(render(<BlockDetails block={block(21)} place={1} doing={doing} error={null} />).match(/<img/g)).toHaveLength(1);
  });

  it('nothing seen on a trolley, and nobody sure of it: a row that says so, to be looked at', () => {
    const [row] = list(table({ queue: [block(20, { length_mm: null, width_mm: null, height_mm: null, measured: false, camera_size: null, empty: true, check: ['not_judged'] })] }));
    expect(words(row)).toContain('No block seen');
    expect(words(row)).toContain('Please check: The count is not sure.');
    expect(row).toContain('aria-label="Delete"');
  });

  it('counting it failed altogether (the owner, 2026-12-30: "i want things in table even if llm or something fails, just add please check"): in the table all the same', () => {
    const none = { length_mm: null, width_mm: null, height_mm: null, measured: false, camera_size: null };
    const why = 'Please check: This trolley could not be counted: count by eye.';
    // the laser saw something as high as a block: a block of the queue, with its number
    const one = table({ queue: [block(20, { ...none, height_mm: 1900, problem: 'not_placed', check: ['not_joined', 'not_judged', 'count_failed'] })] });
    expect(words(one)).toContain('1 block in the queue');
    expect(words(list(one)[0])).toContain('No. 1');
    expect(words(list(one)[0])).toContain('Not measured');
    expect(words(list(one)[0])).toContain(why);
    expect(words(list(one)[0])).not.toContain('The photos could not be joined');
    // it saw nothing that high: nobody has looked, so it is not "no block seen"
    const [row] = list(table({ queue: [block(21, { ...none, empty: true, check: ['count_failed'] })] })).map(words);
    expect(row).toContain('Not counted');
    expect(row).toContain(why);
    expect(row).not.toContain('No block seen');
  });

  it('a rough size is marked', () => {
    expect(words(list(table({ queue: [block(20, { about: true })] }))[0])).toContain('≈ 14.0');
  });
});

describe('marble that is cut already (the owner, 2026-12-30: never in the queue)', () => {
  const list = (html: string) => rows(html).filter((r) => r.includes('data-block'));
  const none = { length_mm: null, width_mm: null, height_mm: null, measured: false, camera_size: null };
  const asked = (n: number, more: Partial<Block> = {}) => block(30, { n, of: 2, check: ['photos_missing', 'maybe_cut'], ...more });
  const doing = { factoryId: F, canWrite: true, busy: null as string | null, change: () => {}, open: () => {}, addTo: () => {} };
  const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(?:<svg.*?<\/svg>)?([^<]*)/g)].map((m) => m[1]);

  it('a trolley that just passed is no row and no number until its photos are read: one line says so', () => {
    const html = table({ queue: [block(11), block(12, { ...none, counting: true }), block(13)] });
    expect(words(html)).toContain('2 blocks in the queue');
    expect(list(html).slice(0, 2).map((r) => /data-block="cam-1\/(\d+)"/.exec(r)?.[1])).toEqual(['11', '13']);
    expect(words(html)).toContain('A trolley has passed. Its photos are being read, which takes a few minutes.');
    expect(words(table({ queue: [12, 13].map((n) => block(n, { ...none, counting: true })) }))).toContain('2 trolleys have passed.');
    expect(words(table({ queue: [block(12, { ...none, counting: true })] }))).toContain('No block is waiting.');
    expect(table()).not.toContain('data-passing');
  });

  it('nothing seen on a trolley: a row without a number, not counted as a block', () => {
    const html = table({ queue: [block(11), block(12, { ...none, empty: true, check: ['rolled_back'] }), block(13)] });
    expect(words(html)).toContain('2 blocks in the queue');
    const [one, back, two] = list(html).map(words);
    expect(one).toContain('No. 1');
    expect(back).toContain('Rolled back out');
    expect(back).toContain('Please check: Did this trolley go in?YesNo');
    expect(back).not.toContain('No. ');
    expect(two).toContain('No. 2');
    // a row to look at, though no block waits: not "No block is waiting."
    expect(words(table({ queue: [block(12, { ...none, empty: true, check: ['not_judged'] })] }))).not.toContain('No block is waiting.');
  });

  it('not sure which it is: asked once a trolley, with two buttons, on a computer and on a phone; a worker reads the question only', () => {
    const html = table({ queue: [asked(1), asked(2)], produced: [], produced_total: 0 });
    const [first, second] = list(html);
    expect(words(first)).toContain('Please check: Block or cut marble? Some photos are missing.');
    expect(buttons(first.slice(first.indexOf('data-cut-question')))).toEqual(expect.arrayContaining(['Block', 'Cut marble']));
    expect(second).not.toContain('data-cut-question');
    expect(html.match(/data-cut-question/g)).toHaveLength(2);   // the table's row and the phone's
    // on the phone the two stand under the row, not inside it: a button in a button is none
    const phone = html.slice(html.indexOf('</table>'));
    expect(phone.indexOf('data-cut-question')).toBeGreaterThan(phone.indexOf('</button>'));
    asWorker(() => {
      const seen = table({ queue: [asked(1)] });
      expect(words(seen)).toContain('Block or cut marble?');
      expect(seen).not.toContain('data-cut-question');
    });
    expect(table()).not.toContain('data-cut-question');
    expect(words(table({ queue: [asked(1)] }, 'hi'))).toContain('कृपया जाँचें: ब्लॉक है या कटा हुआ मार्बल?');
    expect(words(table({ queue: [asked(1)] }, 'gu'))).toContain('કૃપા કરી તપાસો: બ્લોક છે કે કાપેલો માર્બલ?');
  });

  it('opened it asks as well; the answer is of the whole trolley; while one is saved both wait', () => {
    const html = render(<BlockDetails block={asked(1)} place={1} doing={doing} error={null} />);
    expect(html).toContain('data-cut-question');
    const waits = render(<BlockDetails block={asked(1)} place={1} doing={{ ...doing, busy: 'cam-1/30' }} error={null} />);
    const part = waits.slice(waits.indexOf('data-cut-question'), waits.indexOf('</span>', waits.indexOf('data-cut-question')));
    expect(part.match(/<button[^>]* disabled/g)).toHaveLength(2);
  });

  it('those said to be cut marble are counted at the end of the table, with what was deleted; opened, one can be put back', () => {
    expect(words(table({ cut: [asked(1, { cut_at: '2026-12-30T05:00:00.000Z' })], cut_total: 3 }))).toContain('Cut marble, last 7 days: 3 · Show');
    expect(words(table({ deleted: [deleted(7)], deleted_total: 2, cut_total: 1 }))).toContain('2 deleted · Cut marble, last 7 days: 1 · Show');
    asWorker(() => expect(words(table({ cut_total: 3 }))).not.toContain('Cut marble'));
    const html = render(<BlockDetails block={asked(1, { cut_at: '2026-12-30T05:00:00.000Z' })} place={null} doing={doing} error={null} />);
    expect(words(html)).toMatch(/Cut marbleMarked by hand, 30 Dec, 10:30 am/);
    expect(html).not.toContain('data-cut-question');
    expect(words(html)).toContain('Put back');
    expect(words(html)).not.toMatch(/Mark as produced|In queue/);
    // the count took it for cut marble by itself: how, and why; no size is made up, and it is not called empty
    const taken = render(<BlockDetails block={block(31, { ...none, empty: true, check: ['edges_missing'], cut_at: '2026-12-30T05:00:00.000Z', cut_how: 'out' })} place={null} doing={doing} error={null} />);
    expect(words(taken)).toContain('Please check: Not all four edges were seen.');
    expect(words(taken)).toContain('This trolley rolled out, so it was taken for cut marble.');
    expect(words(taken)).toMatch(/Cut marbleRolled out/);
    expect(words(taken)).toContain('Put back');
    expect(words(taken)).not.toMatch(/No block was seen|Length|Mark as produced/);
    // one of its blocks was produced before that: it is what it was
    expect(words(render(<BlockDetails block={asked(1, { state: 'produced', produced_at: '2026-12-30T04:00:00.000Z', cut_at: '2026-12-30T05:00:00.000Z', check: [] })} place={null} doing={doing} error={null} />))).toContain('Back to the queue');
  });
});

describe('a block added by hand (the owner, 2026-12-30: "we cant always rely on automation")', () => {
  const list = (html: string) => rows(html).filter((r) => r.includes('data-block'));
  const doing = { factoryId: F, canWrite: true, busy: null as string | null, change: () => {}, open: () => {}, addTo: () => {} };
  const none = { photo: null, measured: false, camera_size: null, edited: true };
  const byHand = (number: number, more: Partial<Block> = {}) => block(number, { camera_id: 'hand', by_hand: true, trolley: null, passed_at: '2026-12-28T12:00:00.000Z', length_mm: 2540, width_mm: 1524, height_mm: null, ...none, ...more });
  const onTrolley = (more: Partial<Block> = {}) => byHand(8, { trolley: { camera_id: 'cam-1', number: 11 }, photo: { ...photo(500, '2026-12-28T08:59:27.000Z'), corners: null, camera_id: 'cam-1', joined: true }, ...more });
  const add = (on: Block | null, more = {}, locale: 'en' | 'hi' | 'gu' = 'en') => render(<BlockAdd on={on} doing={doing} saving={false} error={null} onAdd={() => {}} onCancel={() => {}} {...more} />, null, locale);
  const chosen = (html: string) => /aria-pressed="true"[^>]*>([^<]*)</.exec(html)?.[1];
  const held = (html: string) => / disabled=""/.test(/<button[^>]*type="submit"[^>]*>/.exec(html)![0]);

  it('the button stands above the table, with a camera or without, for who may change it; a worker has none', () => {
    expect(words(table())).toContain('Add block');
    expect(words(table({ cameras: [], queue: [], produced: [], produced_total: 0 }))).toContain('Add block');
    asWorker(() => expect(words(table())).not.toContain('Add block'));
    expect(words(table({}, 'hi'))).toContain('ब्लॉक जोड़ें');
    expect(words(table({}, 'gu'))).toContain('બ્લોક ઉમેરો');
  });

  it('in the table like any other, with its number; that it was added by hand, and when it came instead of a photo\'s time', () => {
    const html = table({ queue: [block(11), byHand(7), block(12)] });
    const [, row] = list(html);
    expect(html).toContain('3 blocks in the queue');
    expect(row).toContain('data-block="hand/7"');
    expect(words(row)).toMatch(/Came on28 Dec, 0?5:30 pm/);
    expect(words(row)).toContain('No. 2');
    expect(words(row)).toContain('Added by hand');
    expect(words(row)).not.toContain('Edited');
    expect([...row.matchAll(/tabular-nums">([^<]*)</g)].map((m) => m[1])).toEqual(['100.0', '60.0', '—']);
    expect(row).toContain('Mark as produced');
    const phone = html.slice(html.indexOf('</table>'));
    expect(words(phone)).toMatch(/28 Dec, 0?5:30 pm · Added by hand/);
    expect(words(table({ queue: [byHand(7, { length_mm: null, width_mm: null, edited: false })] }))).toContain('Not measured');
    // produced already, and nobody said when it came: nothing is made up
    const made = table({ queue: [], produced: [byHand(6, { state: 'produced', produced_at: '2026-12-28T13:00:00.000Z', passed_at: null })], produced_total: 1 });
    expect(words(list(made)[0])).not.toContain('Came on');
    expect(words(made.slice(made.indexOf('</table>')))).toContain('No photo · Added by hand');
  });

  it('opened: its size and when it came, no empty place for a photo there is none of', () => {
    const html = render(<BlockDetails block={byHand(7)} place={2} doing={doing} error={null} />);
    expect(html).not.toContain('<figure');
    expect(html).not.toContain('<img');
    expect(words(html)).toContain('Added by hand, without a photo.');
    expect(words(html)).toMatch(/Came on.*28 Dec(ember)? 2026, 0?5:30 pm/);
    expect(words(html)).not.toContain('Photo taken');
    expect(words(html)).not.toContain('Passed the gate');
    for (const button of ['Mark as produced', 'Edit', 'Delete']) expect(words(html)).toContain(button);
    expect(words(html)).not.toContain('Add a block to this trolley');   // it came on none we saw
  });

  it('one more of a trolley: that trolley\'s photo, from its camera, and more can be added to it', () => {
    const html = render(<BlockDetails block={onTrolley()} place={3} doing={doing} error={null} />);
    expect(html).toContain('/api/v1/factories/mill-01/cameras/cam-1/pictures/500');
    expect(html).not.toContain('/cameras/hand/');
    expect(words(html)).toContain('Added by hand. The photo shows its trolley.');
    expect(words(html)).toContain('Passed the gate');
    expect(words(html)).toContain('Add a block to this trolley');
  });

  it('a block the camera saw: one more can be added to its trolley, in the queue or produced; not to one that is deleted or cut marble, nor by a worker', () => {
    const open = (b: Block, more = {}) => words(render(<BlockDetails block={b} place={1} doing={{ ...doing, ...more }} error={null} />));
    expect(open(block(11))).toContain('Add a block to this trolley');
    expect(open(made(9, '2026-12-28T06:30:00.000Z'))).toContain('Add a block to this trolley');
    expect(open(deleted(9))).not.toContain('Add a block');
    expect(open(block(31, { cut_at: '2026-12-30T05:00:00.000Z', cut_how: 'out' }))).not.toContain('Add a block');
    expect(open(block(11), { canWrite: false })).not.toContain('Add a block');
  });

  it('the form: size, waiting or produced, and when it came: now, unless somebody says otherwise; it can be saved as it opens', () => {
    const html = add(null);
    for (const word of ['Length (in)', 'Width (in)', 'Height (in)', 'The size can be filled in later.', 'Status', 'Came on', 'Add block', 'Cancel']) expect(words(html)).toContain(word);
    expect(chosen(html)).toBe('In queue');
    expect(html.match(/type="datetime-local"/g)).toHaveLength(1);
    expect(html).toMatch(/type="datetime-local"[^>]* value="\d{4}-\d\d-\d\dT\d\d:\d\d"/);
    expect(held(html)).toBe(false);
    expect(html).not.toContain('<img');
  });

  it('one more of a trolley: which one, whole; when it came is known; of a produced one: produced as well, and since then', () => {
    const waits = add(block(11, { photo: { ...photo(110, '2026-12-28T08:59:27.000Z'), joined: true, width: 1800, height: 600 } }));
    expect(words(waits)).toMatch(/The whole trolley · 28 Dec, 0?2:29 pm/);
    expect(waits).toContain('/pictures/110"');                             // joined: large, to count the blocks on it
    expect(add(block(11))).toContain('/pictures/110?small=1');
    expect(chosen(waits)).toBe('In queue');
    expect(waits).not.toContain('datetime-local');
    const produced = add(made(9, '2026-12-28T13:30:00.000Z'));
    expect(chosen(produced)).toBe('Produced');
    expect(words(produced)).toContain('Produced on');
    expect(produced).toContain('value="2026-12-28T19:00"');
  });

  it('a trolley on which nothing was counted: a block is added to it, there is none to be produced; one that is asked about: answered', () => {
    const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => words(m[1])).filter(Boolean);
    const nothing = (why: string) => block(21, { ...none, edited: false, length_mm: null, width_mm: null, height_mm: null, empty: true, check: [why] });
    const row = (why: string) => buttons(list(table({ queue: [nothing(why)] }))[0]);
    expect(row('count_failed')).toEqual(['Add block']);
    expect(row('rolled_back')).toEqual(['Yes', 'No']);
    expect(buttons(render(<BlockDetails block={nothing('count_failed')} place={null} doing={doing} error={null} />))).toEqual(['Add a block to this trolley', 'Edit', 'Delete']);
  });

  it('while it is saved, and when it could not be', () => {
    expect(held(add(null, { saving: true }))).toBe(true);
    expect(words(add(null, { saving: true }))).toContain('Saving…');
    expect(words(add(null, { error: 'No connection' }))).toContain('No connection');
  });

  it('in Hindi and in Gujarati', () => {
    expect(words(add(null, {}, 'hi'))).toContain('कब आया');
    expect(words(add(null, {}, 'gu'))).toContain('ક્યારે આવ્યો');
    expect(words(table({ queue: [byHand(7)] }, 'hi'))).toContain('हाथ से जोड़ा गया');
    expect(words(table({ queue: [byHand(7)] }, 'gu'))).toContain('હાથે ઉમેર્યો');
  });

  it('edited: its size and when it came; of one on a trolley its size only', () => {
    const own = render(<BlockEdit block={byHand(7)} doing={doing} error={null} onCancel={() => {}} />);
    expect(words(own)).toContain('Came on');
    expect(own).toContain('value="2026-12-28T17:30"');
    expect(own).toContain('value="100"');
    expect(render(<BlockEdit block={onTrolley()} doing={doing} error={null} onCancel={() => {}} />)).not.toContain('datetime-local');
  });
});
