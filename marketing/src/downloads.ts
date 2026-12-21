/**
 * The Android app's download, floorbeat.in/downloads/floorbeat.apk, from the R2 bucket floorbeat-downloads (binding
 * DOWNLOADS): FloorBeat 4.0.0 (React Native, 2026-12-21) is 35 MB, over the 25 MiB a static asset of a Worker may be,
 * so it no longer sits in public/. The address people have stays the same; it serves the current release. Each release
 * is also there under its own name (floorbeat-4.0.0.apk), kept for good: a phone that needs an older one can have it.
 *
 * A release: upload floorbeat-<version>.apk to the bucket (mobile/README.md), set CURRENT_APK, push.
 * Ranges are served (a download on a phone's network resumes where it stopped).
 */

/** The release floorbeat.apk is. */
export const CURRENT_APK = 'floorbeat-4.0.0.apk';

const ALIAS = '/downloads/floorbeat.apk';
const RELEASE = /^\/downloads\/(floorbeat-\d+\.\d+\.\d+\.apk)$/;
const APK_TYPE = 'application/vnd.android.package-archive';

/** The bucket's key for a download's address; null for any other address. */
export function downloadKey(pathname: string): string | null {
  if (pathname === ALIAS) return CURRENT_APK;
  return RELEASE.exec(pathname)?.[1] ?? null;
}

/** What the download needs of an R2 bucket (R2Bucket, narrowed for tests). */
export interface DownloadBucket {
  get(key: string, options?: R2GetOptions): Promise<R2ObjectBody | R2Object | null>;
  head(key: string): Promise<R2Object | null>;
}

function headers(object: R2Object, alias: boolean): Headers {
  const h = new Headers();
  h.set('Content-Type', APK_TYPE);
  h.set('ETag', object.httpEtag);
  h.set('Accept-Ranges', 'bytes');
  // The alias moves to the next release: phones and caches ask again after 5 minutes. A named release never changes.
  h.set('Cache-Control', alias ? 'public, max-age=300' : 'public, max-age=31536000, immutable');
  h.set('Content-Disposition', `attachment; filename="${alias ? 'floorbeat.apk' : object.key}"`);
  h.set('X-Content-Type-Options', 'nosniff');
  return h;
}

/** Serves a download from the bucket: GET (whole, or a range), HEAD; 404 when the bucket does not have it. */
export async function serveDownload(req: Request, bucket: DownloadBucket, key: string, pathname: string): Promise<Response> {
  const alias = pathname === ALIAS;
  if (req.method === 'HEAD') {
    const object = await bucket.head(key);
    if (!object) return new Response(null, { status: 404 });
    const h = headers(object, alias);
    h.set('Content-Length', String(object.size));
    return new Response(null, { status: 200, headers: h });
  }
  if (req.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });

  const object = await bucket.get(key, { range: req.headers, onlyIf: req.headers });
  if (!object) return new Response('Not found', { status: 404 });
  const h = headers(object, alias);
  // A conditional request whose copy is still current: no body.
  if (!('body' in object)) return new Response(null, { status: 304, headers: h });
  const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined;
  // Partial only when the phone asked for a range (R2 also reports the whole file as a range).
  if (req.headers.has('range') && range && (range.offset !== undefined || range.suffix !== undefined)) {
    const offset = range.suffix !== undefined ? object.size - range.suffix : (range.offset ?? 0);
    const length = range.suffix !== undefined ? range.suffix : (range.length ?? object.size - offset);
    h.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    h.set('Content-Length', String(length));
    return new Response(object.body, { status: 206, headers: h });
  }
  h.set('Content-Length', String(object.size));
  return new Response(object.body, { status: 200, headers: h });
}
