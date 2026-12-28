import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '@/lib/api';
import { blockKey, gateWord, hasBlocks, noSizeWord, photoWord, producedOf, type Block, type BlocksResponse } from '@/lib/blocks';
import { englishTranslator } from '@/lib/i18n/translate';

const { t } = englishTranslator;
const block = (number: number, more: Partial<Block> = {}): Block => ({
  camera_id: 'cam-1', number, passed_at: '2026-12-28T08:59:30.000Z', photo: null, measured: true, measuring: false,
  length_mm: 355, width_mm: 258, height_mm: 300, problem: null, state: 'produced', state_at: '2026-12-28T12:00:00.000Z', ...more,
});
const page = (produced: Block[]): BlocksResponse => ({ machine_id: 'g1', cameras: [], queue: [], produced, produced_total: 3, removed: [], removed_total: 0 });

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
    expect(word({ measured: false, problem: 'not_measured' })).toMatch(/^No size: the camera's scale is not set yet\./);
    for (const problem of ['no_photos', null, 'something new']) expect(word({ measured: false, problem })).toBe('No size: no photo of it was measured.');
  });

  it('what keeps blocks from coming: no camera, or the camera is off, and since when; nothing while one is on', () => {
    const when = (iso: string) => `<${iso}>`;
    const cam = (online: boolean, last: string | null) => ({ board_id: 'cam-1', online, last_beat_at: last });
    expect(gateWord([], t, when)).toMatch(/^No camera sends blocks here yet\. On the Cameras page/);
    expect(gateWord([cam(true, '2026-12-28T10:00:00Z')], t, when)).toBe(null);
    expect(gateWord([cam(false, '2026-12-28T10:00:00Z'), cam(true, '2026-12-28T10:00:00Z')], t, when)).toBe(null);
    expect(gateWord([cam(false, '2026-12-28T09:00:00Z'), cam(false, '2026-12-28T10:00:00Z'), cam(false, null)], t, when))
      .toBe('The gate camera is offline since <2026-12-28T10:00:00Z>. Blocks that pass now show here once it is back.');
    expect(gateWord([cam(false, null)], t, when)).toBe('The gate camera has not been heard from yet.');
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

  it('what became of one: by its camera and its number', async () => {
    const fetched = answering({ block: block(9) });
    await api.setBlockState('mill 1', 'g1', block(9), 'produced');
    const [url, init] = fetched.mock.calls[0];
    expect([url, init?.method, init?.body]).toEqual(['/api/v1/factories/mill%201/machines/g1/blocks/cam-1/9', 'PUT', '{"state":"produced"}']);
  });
});
