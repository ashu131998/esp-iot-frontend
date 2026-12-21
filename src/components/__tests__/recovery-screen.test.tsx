/**
 * A screen that failed to draw (components/recovery-screen.tsx, app/error.tsx, app/global-error.tsx): never an empty
 * page but the app's mark, what happened in three languages and "Open again"; it loads itself again at most once a
 * minute. And a report to the server (components/boot-watch.tsx sendReport): only when someone is signed in, with the
 * page's facts, never breaking the page.
 */
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { sendReport } from '@/components/boot-watch';
import { RECOVER_AGAIN_MS, RecoveryScreen, mayRecoverNow } from '@/components/recovery-screen';

afterEach(() => { vi.unstubAllGlobals(); });

describe('the screen', () => {
  it('the mark, the words in three languages, and the way to open again', () => {
    const html = renderToString(<RecoveryScreen error={new Error('broken')} where="page" />);
    expect(html).toContain('fill="#0f172a"');
    expect(html).toContain('FloorBeat could not open this screen');
    expect(html).toContain('FloorBeat यह स्क्रीन नहीं खोल सका');
    expect(html).toContain('FloorBeat આ સ્ક્રીન ખોલી શક્યું નહીં');
    expect(html).toMatch(/<button[^>]*>Open again<\/button>/);
  });

  it('the error pages use it, the app frame\'s inside a page of its own', async () => {
    const { default: ScreenError } = await import('@/app/error');
    const { default: AppError } = await import('@/app/global-error');
    const error = new Error('broken');
    expect(renderToString(<ScreenError error={error} reset={() => {}} />)).toContain('Open again');
    const frame = renderToString(<AppError error={error} reset={() => {}} />);
    expect(frame).toMatch(/^<html lang="en"><head>.*<\/head><body/);
    expect(frame).toContain('Open again');
  });

  it('loads itself again at most once a minute', () => {
    expect(mayRecoverNow(null, 1_000)).toBe(true);
    expect(mayRecoverNow('1000', 1_000 + RECOVER_AGAIN_MS - 1)).toBe(false);
    expect(mayRecoverNow('1000', 1_000 + RECOVER_AGAIN_MS)).toBe(true);
    expect(mayRecoverNow('x', 5)).toBe(true);
  });
});

describe('a report to the server', () => {
  const page = (cookie: string) => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('document', { cookie, visibilityState: 'visible' });
    vi.stubGlobal('location', { pathname: '/' });
    vi.stubGlobal('navigator', { onLine: true, standalone: true, serviceWorker: { controller: { state: 'activated' } } });
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    return fetchMock;
  };

  it('signed in: sent with the page\'s facts and the CSRF token, kept alive while the page is left', () => {
    const fetchMock = page('esp_csrf=tok123; other=1');
    sendReport('reload-loop', { loads: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/me/client-reports');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', keepalive: true });
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok123');
    const body = JSON.parse(String(init.body));
    expect(body.kind).toBe('reload-loop');
    expect(body.detail).toMatchObject({ loads: [], path: '/', standalone: true, online: true, visible: 'visible', worker: { controlled: true, state: 'activated' } });
  });

  it('nobody signed in: nothing sent; a failure never breaks the page', () => {
    const fetchMock = page('other=1');
    sendReport('error', {});
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', () => { throw new Error('no network'); });
    vi.stubGlobal('document', { cookie: 'esp_csrf=t', visibilityState: 'visible' });
    expect(() => sendReport('error', {})).not.toThrow();
  });
});
