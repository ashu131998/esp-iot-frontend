import { downloadKey, serveDownload } from './downloads';
import { alwaysShown, forwardTarget, shortLink, signInTarget, signedInHome, type Origins } from './redirect';

interface Env extends Origins {
  ASSETS: Fetcher;
  /** The Android app's downloads (src/downloads.ts): the R2 bucket floorbeat-downloads. */
  DOWNLOADS?: R2Bucket;
  /** "true" on stage/dev: not indexed, and production's hint cookie is ignored. */
  NON_PRODUCTION?: string;
}

const ASSET_EXT_RE = /\.(?!html?$)[a-z0-9]+$/i;

function isPageRequest(req: Request, url: URL): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  return !ASSET_EXT_RE.test(url.pathname);
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: location, 'Cache-Control': 'no-store' },
  });
}

function withPageHeaders(res: Response, env: Env): Response {
  const out = new Response(res.body, res);
  if (env.NON_PRODUCTION === 'true') out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  // Pages are revalidated on every visit so a cached copy never hides the
  // signed-in redirect.
  out.headers.set('Cache-Control', 'no-cache');
  out.headers.set('X-Content-Type-Options', 'nosniff');
  out.headers.set('X-Frame-Options', 'DENY');
  out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // No form here is sent anywhere (the ROI calculator's stays on the page; the factory-ID sign-in form is gone since
  // 2026-12-04, everyone signs in at the app).
  out.headers.set(
    'Content-Security-Policy',
    `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' mailto:`,
  );
  return out;
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);

    if (req.method === 'GET' || req.method === 'HEAD') {
      // Signing in (/login, an old /login?factory=… link too): the app's sign-in, which shows the person's apps
      // after; /login/staff the staff console's. One hop, from www too.
      const signIn = signInTarget(url.pathname, env);
      if (signIn) return redirect(signIn);
      // Any other dashboard or staff address without its subdomain (copied badly out of a mail app):
      // straight to the right host.
      const forward = forwardTarget(url.pathname, url.search, env);
      if (forward) return redirect(forward);
    }

    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }

    // floorbeat.in/apk and the like: the apps page (before the assets: /downloads/<file>.apk is a file)
    const short = req.method === 'GET' || req.method === 'HEAD' ? shortLink(url.pathname) : null;
    if (short) return redirect(short);

    // The Android app (floorbeat.in/downloads/floorbeat.apk and each release by name): from R2, too big for an asset.
    const download = downloadKey(url.pathname);
    if (download && env.DOWNLOADS) return serveDownload(req, env.DOWNLOADS, download, url.pathname);

    if (!isPageRequest(req, url)) return env.ASSETS.fetch(req);

    // The hint cookie lives on floorbeat.in and is written by production only,
    // so on stage/dev it would send visitors to the wrong environment.
    const home = env.NON_PRODUCTION === 'true' || alwaysShown(url.pathname)
      ? null
      : signedInHome(req.headers.get('cookie'), env);
    if (home) return redirect(home);

    return withPageHeaders(await env.ASSETS.fetch(req), env);
  },
} satisfies ExportedHandler<Env>;
