/**
 * The page of a truck that came in, link.floorbeat.in/truck/<link> (lib/link-pages/truck.ts, app/link/truck): the owner,
 * 2026-12-30, "i need alert for truck entry, there also i need web url, where i question size of truck, stone in that,
 * etc". The four questions in an ordinary form, in the language of the message; the answers sent and then shown; one that
 * cannot be, shown at its question with everything as it was typed; putting it right; the photo. The API is stood in for.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', async (original) => ({ ...(await original<object>()), fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a) }));

const { GET, POST } = await import('@/app/link/truck/[link]/route');
const photo = await import('@/app/link/truck/[link]/photo/route');
type TruckPage = import('@/lib/link-pages/truck').TruckPage;

const LINK = '3f9c1a7e-b24Qm7xK2pLr8vTn4YcWz6HdA';
const DETAILS = { number: 'RJ14 GA 1234', size: '10', stone: 'Makrana White', blocks: 3, rev: 2 };
const truck = (more: Partial<TruckPage> = {}): TruckPage => ({
  gate: null, factory: 'Inani Marbles - Main Plant', came_at: '2026-12-30T14:42:00.000Z', photo: true, details: null, sizes: ['6', '10', '12', '14', 'trailer'],
  stones: ['Makrana White', 'Banswara'], language: 'en', open_until: '2026-12-31T14:42:09.000Z', ...more,
});
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const params = { params: Promise.resolve({ link: LINK }) };
const open = (query = '') => GET(new Request(`https://link.floorbeat.in/truck/${LINK}${query}`), params);
const send = (form: Record<string, string>) => POST(new Request(`https://link.floorbeat.in/truck/${LINK}`, {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString(),
}), params);
const words = (page: string) => page.replace(/<style>[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const box = (page: string, name: string) => new RegExp(`<input id="${name}"[^>]* value="([^"]*)"`).exec(page)?.[1];
const picked = (page: string) => [...page.matchAll(/name="size" value="([^"]+)" required checked/g)].map((m) => m[1]);
const FILLED = { number: 'rj14ga1234', size: '10', stone: 'Makrana White', blocks: '3' };

afterEach(() => fetchWithSignal.mockReset());

describe('asking', () => {
  it('when it came, its photo, and the four questions in an ordinary form', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, truck()));
    const res = await open();
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(words(page)).toBe('FloorBeat Truck entry Inani Marbles - Main Plant Came in 30 Dec, 08:12 pm What came in? Truck number '
      + 'Truck size 6 wheels 10 wheels 12 wheels 14 wheels Trailer Stone name Number of blocks 0 if the truck is empty Submit');
    expect(page).toContain(`<img class="photo" src="/truck/${LINK}/photo" alt="Photo of the truck">`);
    expect([...page.matchAll(/ name="(number|size|stone|blocks)"/g)].map((m) => m[1])).toEqual(['number', 'size', 'size', 'size', 'size', 'size', 'stone', 'blocks']);
    expect([...page.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1])).toEqual(['Makrana White', 'Banswara']);
    expect([box(page, 'number'), box(page, 'stone'), box(page, 'blocks'), picked(page)]).toEqual(['', '', '', []]);
    expect(page).not.toContain('name="rev"');
    // small, with nothing to run, kept by nobody; its own photo is the one thing it loads
    expect(page.length).toBeLessThan(9_000);
    expect(page).not.toMatch(/<script|@import|url\(|\son[a-z]+=/i);
    expect(page.match(/src=/g)).toHaveLength(1);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(String(url)).toMatch(new RegExp(`/v1/public/trucks/${LINK}$`));
    expect(JSON.stringify(init)).not.toMatch(/cookie|authorization/i);
  });

  it('at a machine that is called a gate: named; no photo: none shown; in the message\'s language, all of it', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, truck({ gate: 'Gate 1', photo: false })));
    const page = await (await open()).text();
    expect(words(page)).toContain('Gate 1 · Inani Marbles - Main Plant');
    expect(page).not.toContain('<img');
    for (const language of ['hi', 'gu'] as const) {
      fetchWithSignal.mockResolvedValue(answer(200, truck({ language, factory: 'x', stones: [] })));
      const shown = words(await (await open()).text()).replace(/FloorBeat| pm/gi, '');
      expect(shown, language).not.toMatch(/[A-Za-z]{2}/);
    }
  });
});

describe('answering', () => {
  it('goes to the server as typed, and the page is seen again by its own address', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, truck({ details: DETAILS })));
    const res = await send(FILLED);
    expect([res.status, res.headers.get('location')]).toEqual([303, `/truck/${LINK}?done=saved`]);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(String(url)).toMatch(new RegExp(`/v1/public/trucks/${LINK}/details$`));
    expect(JSON.parse(init.body)).toEqual(FILLED);
  });

  it('then the answers show, and can be put right', async () => {
    fetchWithSignal.mockImplementation(async () => answer(200, truck({ details: DETAILS })));
    expect(words(await (await open('?done=saved')).text())).toBe('FloorBeat Saved. Thank you. Truck number RJ14 GA 1234 Truck size 10 wheels Stone name Makrana White '
      + 'Number of blocks 3 You can go back to WhatsApp. Something wrong? Correct it Truck entry Inani Marbles - Main Plant Came in 30 Dec, 08:12 pm');   // seen without scrolling past the photo
    expect(words(await (await open('?done=before')).text())).toContain('The details are saved. Someone gave them before you. Truck number RJ14 GA 1234');
    expect(words(await (await open()).text())).toContain('The details are saved. Truck number RJ14 GA 1234');
    // correcting: the form with what is there, and which answer it corrects
    const page = await (await open('?edit=1')).text();
    expect([box(page, 'number'), picked(page), box(page, 'stone'), box(page, 'blocks')]).toEqual(['RJ14 GA 1234', ['10'], 'Makrana White', '3']);
    expect(page).toContain('<input type="hidden" name="rev" value="2">');
    expect(words(page)).toMatch(/Submit Cancel$/);
    fetchWithSignal.mockClear();
    await send({ ...FILLED, blocks: '4', rev: '2' });
    expect(JSON.parse(fetchWithSignal.mock.calls[0][1].body)).toEqual({ ...FILLED, blocks: '4', rev: 2 });
  });

  it('an empty truck: 0 blocks, and no line for a stone', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, truck({ details: { ...DETAILS, size: 'trailer', stone: null, blocks: 0 } })));
    expect(words(await (await open()).text())).toContain('Truck size Trailer Number of blocks 0 Something wrong?');
  });

  it('given by somebody else in the meantime: theirs is shown', async () => {
    fetchWithSignal.mockResolvedValue(answer(409, { code: 'given_before' }));
    expect((await send(FILLED)).headers.get('location')).toBe(`/truck/${LINK}?done=before`);
  });

  it('one that cannot be: the form as it was typed, and what is wrong at its question', async () => {
    const asked = async (form: Record<string, string>, field: string) => {
      fetchWithSignal.mockResolvedValueOnce(answer(422, { error: 'no', field })).mockResolvedValueOnce(answer(200, truck()));
      const res = await send(form);
      expect(res.status).toBe(422);
      return res.text();
    };
    const page = await asked({ ...FILLED, stone: '' }, 'stone');
    expect([box(page, 'number'), picked(page), box(page, 'stone'), box(page, 'blocks')]).toEqual(['rj14ga1234', ['10'], '', '3']);
    expect(/<input id="stone"[\s\S]*?<p class="wrong" role="alert">([^<]*)</.exec(page)?.[1]).toBe('Write the name of the stone.');
    expect(page.match(/class="wrong"/g)).toHaveLength(1);
    expect(page.indexOf('<form')).toBeLessThan(page.indexOf('<img'));   // what is wrong is seen without scrolling past the photo
    for (const [field, said] of [['number', "Write the truck's number as it is on its plate."], ['size', 'Pick the size of the truck.'], ['blocks', 'Write how many blocks it has, 0 to 99.']]) {
      expect(words(await asked(FILLED, field))).toContain(said);
    }
    // correcting, it still says which answer it corrects; what is typed is never taken for HTML
    const again = await asked({ ...FILLED, stone: '"><script>x</script>', rev: '2' }, 'stone');
    expect(again).toContain('name="rev" value="2"');
    expect(again).toContain('value="&quot;&gt;&lt;script&gt;x&lt;/script&gt;"');
  });

  it('a link that is over, or a server that cannot be reached: said so', async () => {
    fetchWithSignal.mockImplementation(async () => answer(410, { code: 'link_over' }));
    expect([(await open()).status, (await send(FILLED)).status]).toEqual([410, 410]);
    fetchWithSignal.mockRejectedValue(new Error('no route'));
    expect([(await open()).status, (await send(FILLED)).status]).toEqual([503, 503]);
    // over just as the form was sent back to it
    fetchWithSignal.mockReset();
    fetchWithSignal.mockResolvedValueOnce(answer(422, { field: 'stone' })).mockResolvedValueOnce(answer(410, {}));
    expect((await send(FILLED)).status).toBe(410);
  });
});

describe('its photo', () => {
  const see = () => photo.GET(new Request(`https://link.floorbeat.in/truck/${LINK}/photo`), params);

  it('comes from the server for this link, kept by the phone alone', async () => {
    fetchWithSignal.mockResolvedValue(new Response(new Uint8Array([0xff, 0xd8, 7]), { status: 200, headers: { 'content-type': 'image/jpeg' } }));
    const res = await see();
    expect([res.status, res.headers.get('content-type'), res.headers.get('cache-control')]).toEqual([200, 'image/jpeg', 'private, max-age=3600']);
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([0xff, 0xd8, 7]);
    expect(String(fetchWithSignal.mock.calls[0][0])).toMatch(new RegExp(`/v1/public/trucks/${LINK}/photo$`));
  });

  it('none, over, or something that is no picture: not found', async () => {
    for (const res of [answer(404, {}), answer(410, {}), answer(200, { a: 1 })]) {
      fetchWithSignal.mockResolvedValueOnce(res);
      expect((await see()).status).toBe(404);
    }
    fetchWithSignal.mockRejectedValueOnce(new Error('no route'));
    expect((await see()).status).toBe(404);
  });
});
