/**
 * A gangsaw's table of blocks rendered with sample data (server render): the queue in the order the blocks came, then
 * what was produced; each with the photo its size was measured from, when that was taken, and its size in inches; what
 * its admin can say of a block and a worker cannot; no size, no photo, no camera; a block opened; Hindi and Gujarati.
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

const { BlockDetails, BlocksCard } = await import('@/components/factory/gangsaw-blocks');

const F = 'mill-01', G = 'g1';
const photo = (id: number, taken: string) => ({ id, taken_at: taken, width: 1600, height: 1200, corners: [[185, 83], [877, 129], [858, 1040], [150, 1055]] as [number, number][] });
const block = (number: number, more: Partial<Block> = {}): Block => ({
  camera_id: 'cam-1', number, passed_at: '2026-12-28T08:59:30.000Z', photo: photo(number * 10, '2026-12-28T08:59:27.000Z'), measured: true, measuring: false,
  length_mm: 355, width_mm: 258, height_mm: 300, problem: null, state: 'queue', state_at: null, ...more,
});
const made = (number: number, at: string, more: Partial<Block> = {}) => block(number, { state: 'produced', state_at: at, ...more });
const ON = [{ board_id: 'cam-1', online: true, last_beat_at: '2026-12-28T09:00:00.000Z' }];
const response = (more: Partial<BlocksResponse> = {}): BlocksResponse => ({
  machine_id: G, cameras: ON, queue: [block(11), block(12, { length_mm: 3048, width_mm: 1905, height_mm: null, photo: photo(120, '2026-12-28T10:15:00.000Z') })],
  produced: [made(9, '2026-12-28T06:30:00.000Z'), made(8, '2026-12-27T14:00:00.000Z')], produced_total: 2, removed: [], removed_total: 0, ...more,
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

  it('a produced block says since when; only one in the queue can be marked as produced', () => {
    const list = rows(table()).filter((r) => r.includes('data-block'));
    expect(list[2]).toContain('aria-label="Produced"');
    expect(words(list[2])).toContain('28 Dec, 12:00 pm');
    expect(list.map((r) => r.includes('Mark as produced'))).toEqual([true, true, false, false]);
  });

  it('a worker sees the same table and can change nothing', () => {
    asWorker(() => {
      const html = table({ removed: [block(5, { state: 'removed' })], removed_total: 1 });
      expect(rows(html).filter((r) => r.includes('data-block'))).toHaveLength(4);
      expect(html).not.toContain('Mark as produced');
      expect(html).not.toContain('taken out');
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
    const none = { measured: false, length_mm: null, width_mm: null, height_mm: null };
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
    expect(table({ cameras: [] })).toContain('No camera sends blocks here yet.');
    expect(table({ cameras: [{ ...ON[0], online: false }] })).toMatch(/The gate camera is offline since 28 Dec, 0?2:30/);
  });

  it('what was taken out: how many, folded away', () => {
    const html = table({ removed: [block(5, { state: 'removed', state_at: '2026-12-28T09:00:00.000Z' })], removed_total: 1 });
    expect(html).toContain('1 taken out · Show');
    expect(html).not.toContain('Put back');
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

describe('a block opened', () => {
  const doing = { factoryId: F, canWrite: true, busy: null, say: () => {}, open: () => {} };
  const opened = (b: Block, more: Partial<typeof doing> = {}, error: string | null = null) => render(<BlockDetails block={b} place={1} doing={{ ...doing, ...more }} error={error} />);

  it('the photo it was measured from, whole, its size, and when to the second the photo was taken', () => {
    const html = opened(block(11));
    expect(html).toContain('/pictures/110"');
    expect(html).toContain('The size was measured from this photo.');
    for (const size of ['14.0', '10.2', '11.8']) expect(html).toContain(`>${size}</dd>`);
    expect(html).toMatch(/28 Dec 2026, 0?2:29:27/);
    expect(html).toMatch(/Passed the gate<\/dt><dd>28 Dec 2026, 0?2:29:30/);
  });

  it('in the queue: produced, or no block; produced or taken out: back to the queue; a worker: nothing', () => {
    const waiting = opened(block(11));
    expect(waiting).toContain('Mark as produced');
    expect(waiting).toContain('Not a block: take it out');
    for (const state of ['produced', 'removed'] as const) {
      const html = opened(block(11, { state, state_at: '2026-12-28T12:00:00.000Z' }));
      expect(html).toContain('Back to the queue');
      expect(html).not.toContain('Mark as produced');
      expect(html).toContain(state === 'produced' ? '>Produced</dt>' : '>Taken out</dt>');
      expect(words(html)).toMatch(/28 Dec, 0?5:30 pm/);
    }
    expect(opened(block(11), { canWrite: false })).not.toContain('<button');
  });

  it('while it is being saved the buttons wait; a refusal is said', () => {
    const busy = opened(block(11), { busy: 'cam-1/11' as never });
    expect(busy).toContain('Saving…');
    expect(busy.match(/<button[^>]*disabled=""/g)).toHaveLength(2);
    expect(opened(block(11), {}, 'No such block at this gangsaw')).toContain('No such block at this gangsaw');
  });

  it('no size: the photo is not called the measured one', () => {
    const html = opened(block(11, { measured: false, length_mm: null, width_mm: null, height_mm: null, problem: 'not_whole', passed_at: null }));
    expect(html).toContain('No size: none of its photos shows the whole block.');
    expect(html).not.toContain('The size was measured from this photo.');
    expect(html).not.toContain('Length (in)');
    expect(html).toMatch(/Passed the gate<\/dt><dd>—/);
  });
});
