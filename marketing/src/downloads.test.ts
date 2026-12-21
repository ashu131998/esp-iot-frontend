import { describe, expect, it } from 'vitest';

import { CURRENT_APK, downloadKey, serveDownload, type DownloadBucket } from './downloads';

const SIZE = 1000;

function object(key: string, extra: Record<string, unknown> = {}) {
  return { key, size: SIZE, httpEtag: '"abc"', ...extra } as unknown as R2Object;
}

/** A bucket holding one release; it answers ranges and conditions as R2 does (the parts the download uses). */
function bucket(has: string): DownloadBucket & { asked: Array<{ key: string; options?: R2GetOptions }> } {
  const asked: Array<{ key: string; options?: R2GetOptions }> = [];
  return {
    asked,
    async head(key) {
      return key === has ? object(key) : null;
    },
    async get(key, options) {
      asked.push({ key, options });
      if (key !== has) return null;
      const h = options?.range as Headers | undefined;
      const want = h?.get?.('range');
      const ifNone = (options?.onlyIf as Headers | undefined)?.get?.('if-none-match');
      if (ifNone === '"abc"') return object(key);   // no body: still current
      const body = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); } });
      if (want === 'bytes=100-199') return object(key, { body, range: { offset: 100, length: 100 } }) as R2ObjectBody;
      if (want === 'bytes=-50') return object(key, { body, range: { suffix: 50 } }) as R2ObjectBody;
      // R2 reports a plain read as the whole file's range too
      return object(key, { body, range: { offset: 0, length: SIZE } }) as R2ObjectBody;
    },
  };
}

const get = (path: string, headers: Record<string, string> = {}) => new Request(`https://floorbeat.in${path}`, { headers });

describe('the Android app’s download (the R2 bucket, 2026-12-21: 4.0.0 is over a static asset’s 25 MiB)', () => {
  it('keeps the address people have, and every release by its own name', () => {
    expect(downloadKey('/downloads/floorbeat.apk')).toBe(CURRENT_APK);
    expect(CURRENT_APK).toMatch(/^floorbeat-\d+\.\d+\.\d+\.apk$/);
    expect(downloadKey('/downloads/floorbeat-3.0.1.apk')).toBe('floorbeat-3.0.1.apk');
    for (const p of ['/downloads/floorbeat-alerts.apk', '/downloads/x.apk', '/downloads/floorbeat-4.0.apk', '/downloads/../secret', '/app', '/downloads/floorbeat.apk/x']) {
      expect(downloadKey(p), p).toBeNull();
    }
  });

  it('serves the whole file as an APK, saved as floorbeat.apk, rechecked after 5 minutes', async () => {
    const res = await serveDownload(get('/downloads/floorbeat.apk'), bucket(CURRENT_APK), CURRENT_APK, '/downloads/floorbeat.apk');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/vnd.android.package-archive');
    expect(res.headers.get('content-length')).toBe(String(SIZE));
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="floorbeat.apk"');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('serves a named release for good, under its own name', async () => {
    const res = await serveDownload(get('/downloads/floorbeat-3.0.1.apk'), bucket('floorbeat-3.0.1.apk'), 'floorbeat-3.0.1.apk', '/downloads/floorbeat-3.0.1.apk');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="floorbeat-3.0.1.apk"');
  });

  it('resumes a download: a range, or the last bytes', async () => {
    const b = bucket(CURRENT_APK);
    const part = await serveDownload(get('/downloads/floorbeat.apk', { range: 'bytes=100-199' }), b, CURRENT_APK, '/downloads/floorbeat.apk');
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe(`bytes 100-199/${SIZE}`);
    expect(part.headers.get('content-length')).toBe('100');
    expect(b.asked[0].options?.range).toBeInstanceOf(Headers);
    const tail = await serveDownload(get('/downloads/floorbeat.apk', { range: 'bytes=-50' }), b, CURRENT_APK, '/downloads/floorbeat.apk');
    expect(tail.status).toBe(206);
    expect(tail.headers.get('content-range')).toBe(`bytes ${SIZE - 50}-${SIZE - 1}/${SIZE}`);
  });

  it('answers HEAD with the size, a copy still current with 304, and a missing file with 404', async () => {
    const head = await serveDownload(new Request('https://floorbeat.in/downloads/floorbeat.apk', { method: 'HEAD' }), bucket(CURRENT_APK), CURRENT_APK, '/downloads/floorbeat.apk');
    expect(head.status).toBe(200);
    expect(head.headers.get('content-length')).toBe(String(SIZE));
    const same = await serveDownload(get('/downloads/floorbeat.apk', { 'if-none-match': '"abc"' }), bucket(CURRENT_APK), CURRENT_APK, '/downloads/floorbeat.apk');
    expect(same.status).toBe(304);
    const missing = await serveDownload(get('/downloads/floorbeat-9.9.9.apk'), bucket(CURRENT_APK), 'floorbeat-9.9.9.apk', '/downloads/floorbeat-9.9.9.apk');
    expect(missing.status).toBe(404);
    const post = await serveDownload(new Request('https://floorbeat.in/downloads/floorbeat.apk', { method: 'POST' }), bucket(CURRENT_APK), CURRENT_APK, '/downloads/floorbeat.apk');
    expect(post.status).toBe(405);
  });
});
