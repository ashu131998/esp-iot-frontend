/**
 * The page behind a WhatsApp message's button, link.floorbeat.in/stop/<link> (lib/link-pages, app/link/stop): the owner,
 * 2026-12-30, "in-app website in whatsapp", "through link only", "no need of installing app in everyone's phone". What it
 * shows of a stop, in the language of the message; that its form is an ordinary one, with no script; that the reason
 * given goes to the server and is then shown; and what a link that is over or not ours opens. The API is stood in for.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const fetchWithSignal = vi.fn();
vi.mock('@/lib/request-signal', async (original) => ({ ...(await original<object>()), fetchWithSignal: (...a: unknown[]) => fetchWithSignal(...a) }));

const { GET, POST } = await import('@/app/link/stop/[link]/route');
const { html, linkPage } = await import('@/lib/link-pages/html');
type StopPage = import('@/lib/link-pages/stop').StopPage;

const LINK = '3f9c1a7e-b24Qm7xK2pLr8vTn4YcWz6HdA';
const REASONS = [
  { code: 'mechanical_fault', label: 'Mechanical fault' }, { code: 'power_issue', label: 'Power / electrical' }, { code: 'other', label: 'Other' },
];
const stop = (more: Partial<StopPage> = {}): StopPage => ({
  machine: 'Cutter 1', factory: 'Inani Marbles - Main Plant', stopped_at: '2026-12-30T14:42:00.000Z', running_at: null, reason: null,
  reasons: REASONS, language: 'en', open_until: '2026-12-31T14:44:00.000Z', ...more,
});
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const params = { params: Promise.resolve({ link: LINK }) };
const open = (query = '', headers: Record<string, string> = {}) => GET(new Request(`https://link.floorbeat.in/stop/${LINK}${query}`, { headers }), params);
const give = (reason?: string) => POST(new Request(`https://link.floorbeat.in/stop/${LINK}`, {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: reason === undefined ? '' : new URLSearchParams({ reason }).toString(),
}), params);
/** The page's words as a person reads them. */
const words = (page: string) => page.replace(/<style>[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

afterEach(() => fetchWithSignal.mockReset());

describe('opening it', () => {
  it('the machine, the factory, since when, and the reasons to pick from; an ordinary form, sent back to its own address', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, stop()));
    const res = await open();
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(words(page)).toBe('FloorBeat Cutter 1 Inani Marbles - Main Plant Stopped Stopped at 30 Dec, 08:12 pm '
      + 'Why did it stop? Mechanical fault Power / electrical Other Submit Check before you submit: the reason cannot be changed later.');
    expect(page).toContain('<form method="post">');
    expect([...page.matchAll(/<input type="radio" name="reason" value="([a-z_]+)" required>/g)].map((m) => m[1])).toEqual(REASONS.map((r) => r.code));
    expect(page.startsWith('<!doctype html><html lang="en">')).toBe(true);
    // the server is asked for this link and nothing else, with nothing of this browser's
    expect(fetchWithSignal).toHaveBeenCalledTimes(1);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(String(url)).toMatch(new RegExp(`/v1/public/stops/${LINK}$`));
    expect(JSON.stringify(init)).not.toMatch(/cookie|authorization/i);
  });

  it('small, with nothing to run or load, and kept by nobody', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, stop()));
    const res = await open();
    const page = await res.text();
    expect(page.length).toBeLessThan(8_000);
    expect(page).not.toMatch(/<script|src=|@import|url\(|\son[a-z]+=/i);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');                 // its address is what opens it
    expect(res.headers.get('x-robots-tag')).toContain('noindex');
    expect(res.headers.get('content-security-policy')).toMatch(/default-src 'none'.*form-action 'self'.*frame-ancestors 'none'/);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('once it runs again: since when, and how long it was stopped', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, stop({ running_at: '2026-12-30T15:47:00.000Z' })));
    expect(words(await (await open()).text())).toContain('Running again Stopped at 30 Dec, 08:12 pm Running from 30 Dec, 09:17 pm Stopped for 1 h 5 m Why did it stop?');
  });

  it('with its reason on record: that, and nothing to submit', async () => {
    fetchWithSignal.mockImplementation(async () => answer(200, stop({ reason: { code: 'power_issue', label: 'Power / electrical' } })));
    const seen = async (query = '') => { const page = await (await open(query)).text(); return { page, text: words(page) }; };
    const plain = await seen();
    expect(plain.text).toContain('Why did it stop? Power / electrical The reason is saved. It cannot be changed.');
    expect(plain.page).not.toMatch(/<form|<button/);
    expect((await seen('?done=saved')).text).toContain('Power / electrical Thank you, the reason is saved. You can go back to WhatsApp.');
    expect((await seen('?done=before')).text).toContain('Power / electrical Someone already gave the reason. It cannot be changed.');
    expect((await seen('?done=<b>')).text).toBe(plain.text);
  });

  it('in the language the message went in, whatever the browser\'s', async () => {
    fetchWithSignal.mockImplementation(async () => answer(200, stop({ language: 'hi', running_at: '2026-12-30T15:10:00.000Z' })));
    const hindi = await (await open('', { 'accept-language': 'en-IN' })).text();
    expect(hindi).toContain('<html lang="hi">');
    expect(words(hindi)).toBe('FloorBeat Cutter 1 Inani Marbles - Main Plant फिर चल रही है रुकी 30 दिस॰, 08:12 pm फिर चली 30 दिस॰, 08:40 pm कुल रुका समय 28 मि '
      + 'यह क्यों रुकी? मैकेनिकल खराबी बिजली / इलेक्ट्रिकल अन्य जमा करें जमा करने से पहले देख लें: कारण बाद में बदला नहीं जा सकता।');
    fetchWithSignal.mockImplementation(async () => answer(200, stop({ language: 'gu' })));
    const gujarati = await (await open()).text();
    expect(gujarati).toContain('<html lang="gu">');
    expect(words(gujarati)).not.toMatch(/Stopped|Submit|Why|Running/);
  });

  it('a name somebody typed is only ever text', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, stop({ machine: '<img src=x onerror=alert(1)>', factory: '"Inani" & <b>Sons</b>' })));
    const page = await (await open()).text();
    expect(page).not.toMatch(/<img|<b>/);
    expect(page).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(page).toContain('&quot;Inani&quot; &amp; &lt;b&gt;Sons&lt;/b&gt;');
  });
});

describe('giving the reason', () => {
  it('goes to the server, and the page is seen again by its own address, so a reload never sends it twice', async () => {
    fetchWithSignal.mockResolvedValue(answer(200, stop({ reason: { code: 'power_issue', label: 'Power / electrical' } })));
    const res = await give('power_issue');
    expect([res.status, res.headers.get('location')]).toEqual([303, `/stop/${LINK}?done=saved`]);
    const [url, init] = fetchWithSignal.mock.calls[0];
    expect(String(url)).toMatch(new RegExp(`/v1/public/stops/${LINK}/reason$`));
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify({ reason_code: 'power_issue' }) });
  });

  it('given by somebody else in the meantime: theirs is shown, and it says so', async () => {
    fetchWithSignal.mockResolvedValue(answer(409, { code: 'given_before' }));
    expect((await give('other')).headers.get('location')).toBe(`/stop/${LINK}?done=before`);
  });

  it('nothing picked, or nothing the page offers: the page again', async () => {
    expect((await give()).headers.get('location')).toBe(`/stop/${LINK}`);
    expect(fetchWithSignal).not.toHaveBeenCalled();
    fetchWithSignal.mockResolvedValue(answer(422, { error: 'Pick one of the reasons' }));
    expect((await give('nonsense')).headers.get('location')).toBe(`/stop/${LINK}`);
  });

  it('a server that cannot be reached: said so, with a way to try again; nothing is called saved', async () => {
    fetchWithSignal.mockRejectedValue(new Error('no route'));
    const res = await give('other');
    expect(res.status).toBe(503);
    expect(words(await res.text())).toBe('FloorBeat Could not open the page Check the internet connection, then try again. Try again');
  });
});

describe('a link that opens nothing', () => {
  it('over, or not one of ours: said in the browser\'s language, there being no message to take it from', async () => {
    fetchWithSignal.mockImplementation(async () => answer(410, { code: 'link_over' }));
    const over = await open();
    expect(over.status).toBe(410);
    expect(words(await over.text())).toBe('FloorBeat This link is over A link from WhatsApp works for one day.');
    expect(await (await open('', { 'accept-language': 'hi-IN,hi;q=0.9' })).text()).toContain('यह लिंक अब बंद हो चुका है');
    expect(await (await open('', { cookie: 'x=1; fb_lang=gu', 'accept-language': 'hi' })).text()).toContain('આ લિંક હવે બંધ થઈ ગઈ છે');
    fetchWithSignal.mockImplementation(async () => answer(404, { code: 'link_unknown' }));
    const unknown = await open();
    expect(unknown.status).toBe(404);
    expect(words(await unknown.text())).toContain('This link does not open anything');
    expect((await give('other')).status).toBe(404);
  });

  it('too many tries, a server in trouble: try again', async () => {
    for (const status of [429, 500, 502]) {
      fetchWithSignal.mockResolvedValueOnce(answer(status, {}));
      const res = await open();
      expect(res.status).toBe(503);
      expect(await res.text()).toContain('<a class="button" href="">Try again</a>');
    }
  });
});

describe('writing the HTML', () => {
  it('escapes every value, keeps the HTML among them, and leaves out what is not there', () => {
    expect(html`<p title="${'a"b'}">${'<b>'}${html`<i>${1}</i>`}${[html`<u>2</u>`, 'x&y']}${null}${undefined}${false}${"it's"}</p>`.text)
      .toBe('<p title="a&quot;b">&lt;b&gt;<i>1</i><u>2</u>x&amp;yit&#39;s</p>');
    expect(linkPage({ title: '</title><script>', locale: 'en', body: html`<p>x</p>` })).toContain('<title>&lt;/title&gt;&lt;script&gt;</title>');
  });
});
