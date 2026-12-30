import { jwtVerify } from 'jose';
import { NextRequest, NextResponse } from 'next/server';

import { afterSignIn } from '@/lib/alerts-app/model';
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, SESSION_HINT_COOKIE } from '@/lib/auth-types';
import { loginRedirectPath, safeNextPath } from '@/lib/auth-redirect';
import { cfAccessBlockMessage, cfAccessOk } from '@/lib/cf-access';
import { PLAIN_LINKS_HEADER } from '@/lib/factory-links';
import { STAFF_FACTORY_HEADER } from '@/lib/staff-factory';
import {
  dashboardAppHost, factoryFromHost, isAlertsAppHost, isDashboardAppHost, isFactorySubdomain, isImsAppHost, isLinkHost, parseStaffHostRoles, staffHostForRole,
  staffRoleAllowedOnHost,
} from '@/lib/hosts';
import { factoryAddressTarget, imsAddressTarget } from '@/lib/one-app';
import { internalHostAllowed, internalHostBlockResponse } from '@/lib/internal-host';
import { isStaffRole } from '@/lib/internal-auth';
import { imsPhotoOrigin } from '@/lib/ims/photo';
import { liveImageOrigin } from '@/lib/live';
import { WORKER_HEADER, isWorkerRole, workerApp } from '@/lib/worker-access';

/**
 * Edge middleware: route protection + RBAC redirects, per-request CSP nonce, and
 * security headers. The backend remains authoritative; this is defense-in-depth
 * plus UX routing. It only *reads* the access token to determine role/factory;
 * it does not verify refresh tokens inline; expired access JWTs with a refresh
 * cookie go through GET /api/auth/session-restore (API calls refresh via the BFF).
 */

const LEGACY_PLATFORM_REDIRECTS: Record<string, string> = {
  '/overview': '/internal',
  '/factories': '/internal/factories',
  '/alerts': '/internal/alerts',
  '/settings': '/internal/health',
  '/admin': '/internal',
  '/admin/login': '/internal/login',
};

const FACTORY_HOME_RE = /^\/factories\/[A-Za-z0-9_-]{1,64}$/;

/** The address asked for: the Host header (next dev puts localhost in nextUrl), else nextUrl. */
function requestHost(req: NextRequest): string {
  return req.headers.get('host') ?? req.nextUrl.hostname;
}

/**
 * The FloorBeat app's own address (dashboard.<suffix>, or DASHBOARD_APP_HOST for a local run), where every address but
 * the staff console's leads now (lib/one-app.ts); null where there is none. A local run's port is kept.
 */
function floorBeatOrigin(req: NextRequest): string | null {
  const host = process.env.DASHBOARD_APP_HOST?.trim() || dashboardAppHost(process.env.FACTORY_HOST_SUFFIX);
  if (!host) return null;
  const port = requestHost(req).split(':')[1];
  return `${req.nextUrl.protocol}//${host}${port && !host.includes(':') ? `:${port}` : ''}`;
}

/** A path segment as written, also when its %-escapes are broken. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

interface Identity {
  role: string;
  factoryId: string | null;
  /** A company's admin: one account for every plant of the company (the server checks each plant). */
  companyId: string | null;
}

async function getIdentity(req: NextRequest): Promise<Identity | null> {
  const token = req.cookies.get(ACCESS_COOKIE)?.value;
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    const role = typeof payload.role === 'string' ? payload.role : undefined;
    if (!role) return null;
    const factoryId =
      typeof payload.factory_id === 'string' ? payload.factory_id : null;
    const companyId = typeof payload.company_id === 'string' && payload.company_id ? payload.company_id : null;
    return { role, factoryId, companyId };
  } catch {
    return null;
  }
}

/** Where an authenticated user belongs when blocked from the requested route. */
function homeFor(identity: Identity, req: NextRequest): string {
  if (isStaffRole(identity.role)) {
    return internalHostAllowed(req) ? '/internal' : '/';
  }
  if (identity.factoryId) return `/factories/${identity.factoryId}`;
  return internalHostAllowed(req) ? '/internal/login' : '/';
}

function isInternalWritePath(pathname: string): boolean {
  return (
    pathname === '/internal/onboard' ||
    pathname === '/internal/features' ||
    pathname === '/internal/stock-items' ||
    pathname.startsWith('/internal/onboard/') ||
    pathname.startsWith('/internal/features/') ||
    pathname.startsWith('/internal/stock-items/')
  );
}

/**
 * The pages behind a WhatsApp message's button (link.floorbeat.in/stop/<link>, /truck/<link> and its photo: lib/link-pages):
 * served from the app's /link/… inside, with nobody signed in and no cookie set or read; they carry their own headers.
 * Nothing else is at that address (the website instead), and they are at no other.
 */
function linkAddress(req: NextRequest): NextResponse | null {
  const { pathname } = req.nextUrl;
  if (isLinkHost(requestHost(req), process.env.FACTORY_HOST_SUFFIX, process.env.LINK_HOST)) {
    const url = req.nextUrl.clone();
    if (/^\/(stop\/[^/]+|truck\/[^/]+(\/photo)?)\/?$/.test(pathname)) {
      url.pathname = `/link${pathname}`;
      return NextResponse.rewrite(url);
    }
    const website = process.env.MARKETING_URL?.trim();
    return website ? NextResponse.redirect(website) : new NextResponse('Not found', { status: 404 });
  }
  return /^\/link(\/|$)/.test(pathname) ? new NextResponse('Not found', { status: 404 }) : null;
}

export async function middleware(req: NextRequest) {
  const linked = linkAddress(req);
  if (linked) return linked;
  const { pathname } = req.nextUrl;
  // The factory whose own address this is (<factory>.floorbeat.in), if any.
  const hostFactory = factoryFromHost(requestHost(req), process.env.FACTORY_HOST_SUFFIX);
  // The FloorBeat Alerts phone app's address (alerts.floorbeat.in).
  const alertsApp = isAlertsAppHost(requestHost(req), process.env.FACTORY_HOST_SUFFIX, process.env.ALERTS_APP_HOST);
  // The FloorBeat app's address, the dashboard on a phone (dashboard.floorbeat.in).
  const dashboardApp = !alertsApp && isDashboardAppHost(requestHost(req), process.env.FACTORY_HOST_SUFFIX, process.env.DASHBOARD_APP_HOST);

  // FloorBeat IMS, the stock app (ims.floorbeat.in).
  const imsApp = !alertsApp && !dashboardApp && isImsAppHost(requestHost(req), process.env.FACTORY_HOST_SUFFIX, process.env.IMS_APP_HOST);

  const legacyTarget = hostFactory || alertsApp || dashboardApp || imsApp ? undefined : LEGACY_PLATFORM_REDIRECTS[pathname];
  if (legacyTarget) {
    if (legacyTarget.startsWith('/internal') && !internalHostAllowed(req)) {
      return internalHostBlockResponse();
    }
    const url = req.nextUrl.clone();
    url.pathname = legacyTarget;
    return NextResponse.redirect(url);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV !== 'production';
  const liveOrigin = liveImageOrigin({ API_PUBLIC_ORIGIN: process.env.API_PUBLIC_ORIGIN, API_INTERNAL_URL: process.env.API_INTERNAL_URL });
  // FloorBeat IMS's stock photos are shown from, and uploaded straight to, a private R2 bucket by short
  // signed links (lib/ims/photo.ts), and its screens use the camera (QR labels, photos). Allowed on EVERY page
  // this app serves, not only /ims…: the dashboard moves between tabs without loading a new page, and a page
  // keeps the rules it was loaded with, so a person who opened Overview and then tapped Stock would have the
  // camera and the bucket refused (Code Reviewer, 2026-11-27). Only our own pages are served here, the phone
  // still asks before the camera starts, and the microphone and the rest stay refused.
  const photoOrigin = imsPhotoOrigin(process.env.IMS_PHOTO_ORIGIN);

  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    // A camera's live view plays straight from the API (lib/live.ts): its origin, set per environment.
    `img-src 'self' data: blob:${liveOrigin ? ` ${liveOrigin}` : ''}${photoOrigin ? ` ${photoOrigin}` : ''}`,
    `font-src 'self' data:`,
    `connect-src 'self'${photoOrigin ? ` ${photoOrigin}` : ''}${isDev ? ' ws: wss:' : ''}`,
    `worker-src 'self'`,   // the alerts app's service worker (public/alerts-sw.js)
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  const requestHeaders = new Headers(req.headers);
  requestHeaders.delete(PLAIN_LINKS_HEADER);   // ours to set (the dashboard app), never the browser's
  requestHeaders.delete(STAFF_FACTORY_HEADER);   // the same
  requestHeaders.delete(WORKER_HEADER);   // the same
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);

  const secured = () => withSecurity(NextResponse.next({ request: { headers: requestHeaders } }));

  /** Serve another route of the app at this address (the address bar keeps the plain one). */
  const securedRewrite = (path: string) => {
    const url = req.nextUrl.clone();
    url.pathname = path;
    return withSecurity(NextResponse.rewrite(url, { request: { headers: requestHeaders } }));
  };

  function withSecurity(res: NextResponse) {
    applySecurityHeaders(res, csp);
    if (!req.cookies.get(CSRF_COOKIE)) {
      res.cookies.set(CSRF_COOKIE, crypto.randomUUID().replace(/-/g, ''), {
        httpOnly: false,
        secure: !isDev,
        sameSite: 'strict',
        path: '/',
      });
    }
    return res;
  }

  const redirectTo = (path: string) => {
    const url = req.nextUrl.clone();
    url.pathname = path;
    url.search = '';
    return NextResponse.redirect(url);
  };

  /** A redirect to a path that may carry its own query ("/alerts/ntf-1?x=1"). */
  const redirectToPath = (target: string) => {
    const url = req.nextUrl.clone();
    const [path, ...query] = target.split('?');
    url.pathname = path;
    url.search = query.length ? `?${query.join('?')}` : '';
    return NextResponse.redirect(url);
  };

  /** Access JWT expired but refresh cookie may still be valid — renew without flashing the login page. */
  const redirectToSessionRestore = () => {
    const returnPath = `${pathname}${req.nextUrl.search}`;
    const next = safeNextPath(returnPath) ?? '/';
    const url = req.nextUrl.clone();
    url.pathname = '/api/auth/session-restore';
    url.search = `?next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(url);
  };

  // Renewing the session silently makes sense only when it is this address's own session.
  let restoreAllowed = true;

  // Not signed in (or the cookies did not come: a click from an email is cross-site and they
  // are SameSite=Strict): the factory login, which renews the session if it can and comes back.
  const redirectToLogin = (factoryId: string) => {
    if (restoreAllowed && req.cookies.get(REFRESH_COOKIE)?.value) return redirectToSessionRestore();
    const [path, query] = loginRedirectPath(factoryId, pathname, req.nextUrl.search).split('?');
    const url = req.nextUrl.clone();
    url.pathname = path;
    url.search = query ? `?${query}` : '';
    return NextResponse.redirect(url);
  };

  const redirectToInternalLogin = () => {
    if (req.cookies.get(REFRESH_COOKIE)?.value) return redirectToSessionRestore();
    const url = req.nextUrl.clone();
    url.pathname = '/internal/login';
    const next = safeNextPath(`${pathname}${req.nextUrl.search}`);
    url.search = next ? `?next=${encodeURIComponent(next)}` : '';
    return NextResponse.redirect(url);
  };

  let identity = await getIdentity(req);

  // FloorBeat Alerts, the phone app (alerts.floorbeat.in): its pages at plain addresses — / the
  // inbox, /alerts/<id> one alert, /settings, /install — served from the app's /alerts-app/… inside.
  // Any account signs in here; the staff console is not served. The sign-in has no address of its
  // own: signed out, the address asked for shows it in place, so an iPhone's Safari is never sent
  // to a "login" page before the app is installed (the user, 2026-11-21), and the page is still
  // the one asked for once signed in. An old /login link goes to the page it named, or to /.
  if (alertsApp) {
    const inner = pathname.match(/^\/alerts-app(\/.*)?$/);
    if (inner) return redirectTo(inner[1] ?? '/');
    if (pathname === '/internal' || pathname.startsWith('/internal/')) return internalHostBlockResponse();
    if (/^\/(f|factories)(\/|$)/.test(pathname)) return redirectTo('/');
    if (/^\/install\/?$/.test(pathname)) return securedRewrite('/alerts-app/install');
    if (pathname === '/reset-password' || pathname === '/reset-password/') return secured();
    if (/^\/login\/?$/.test(pathname)) return redirectToPath(afterSignIn(req.nextUrl.searchParams.get('next')));
    if (!identity) {
      if (req.cookies.get(REFRESH_COOKIE)?.value) return redirectToSessionRestore();
      return securedRewrite('/alerts-app/login');
    }
    const page = pathname === '/' || /^\/alerts\/?$/.test(pathname) ? '' : pathname;   // /alerts is the inbox too
    return securedRewrite(`/alerts-app${page}`);
  }

  // FloorBeat, the dashboard as a phone app (dashboard.floorbeat.in): one address for every factory.
  // Signed out, the address asked for shows the sign-in in place (an email and a password; which
  // factory is asked only when they fit more than one). Signed in, it is the person's own factory at
  // plain addresses, as at a factory's own address: / its overview, /alerts, /machines/… (served from
  // /factories/<id>/… inside, the factory being the one the session is at). Our staff belong to no
  // factory: they pick one and use its long addresses.
  if (dashboardApp) {
    if (/^\/dashboard-app(\/|$)/.test(pathname)) return redirectTo('/');
    // the alerts' screens live at /inbox here, the stock's at /ims (their inner addresses are never shown)
    const alertsInner = pathname.match(/^\/alerts-app(\/.*)?$/);
    if (alertsInner) return redirectTo(`/inbox${alertsInner[1] ?? ''}`);
    const stockInner = pathname.match(/^\/ims-app(\/.*)?$/);
    if (stockInner) return redirectTo(`/ims${stockInner[1] ?? ''}`);
    // the Team app's (attendance) at /attendance
    const teamInner = pathname.match(/^\/attendance-app(\/.*)?$/);
    if (teamInner) return redirectTo(`/attendance${teamInner[1] ?? ''}`);
    if (pathname === '/reset-password' || pathname === '/reset-password/') return secured();
    const long = pathname.match(/^\/(f|factories)\/([^/]+)(\/.*)?$/);
    const authPage = /^\/(login|signup|forgot-password)\/?$/.test(pathname);
    if (!identity) {
      if (req.cookies.get(REFRESH_COOKIE)?.value) return redirectToSessionRestore();
      // An address of the sign-in pages of a factory, or the console: the app's own sign-in, at /.
      if (authPage || long?.[1] === 'f' || pathname.startsWith('/internal')) return redirectTo('/');
      return securedRewrite('/dashboard-app/login');
    }
    if (authPage || pathname.startsWith('/internal')) return redirectTo('/');
    // the devices this account is signed in on, for every account (the owner, 2026-12-18: "device management page")
    if (/^\/devices\/?$/.test(pathname)) return securedRewrite('/dashboard-app/devices');
    const inbox = pathname.match(/^\/inbox(\/.*)?$/);
    if (isStaffRole(identity.role)) {
      // our staff belong to no factory: the factories at /, then a factory's home screen of apps at its long address
      // (the owner, 2026-11-27: "in desktop too i need list of apps in the next step"), its Stock the Stock app of its
      // own there too, its pages the dashboard's; no alerts of their own (their alerts are the factory's Alerts page)
      if (long?.[1] === 'factories') {
        const rest = long[3] ?? '';
        // the pages served from the apps' own screens are told which factory (the address's; the session has none)
        if (/^\/apps\/?$/.test(rest)) {
          requestHeaders.set(STAFF_FACTORY_HEADER, decodeSegment(long[2]));
          return securedRewrite(`/dashboard-app/home/${long[2]}`);
        }
        const stock = rest.match(/^\/ims(\/.*)?$/);
        if (stock) {
          const page = stock[1] && stock[1] !== '/' ? stock[1] : '';
          if (!page) return redirectTo(`/factories/${long[2]}/ims/stock`);
          if (/^\/login\/?$/.test(page)) return redirectTo(`/factories/${long[2]}/apps`);
          requestHeaders.set(STAFF_FACTORY_HEADER, decodeSegment(long[2]));
          return securedRewrite(`/ims-app${page}`);
        }
        // its Team app (attendance from the fingerprint terminal, 2026-12-18): the factory people's own screens,
        // for the factory named in the address; there only while attendance is on for it (the app's layout)
        const team = rest.match(/^\/attendance(\/.*)?$/);
        if (team) {
          requestHeaders.set(STAFF_FACTORY_HEADER, decodeSegment(long[2]));
          return securedRewrite(`/attendance-app${team[1] && team[1] !== '/' ? team[1] : ''}`);
        }
        // its alerts: the Alerts app of its own too (the owner, 2026-11-28), the factory's alerts and their
        // settings; the dashboard's Alerts page leads there (in the staff console it stays the dashboard's)
        const alerts = rest.match(/^\/inbox(\/.*)?$/);
        if (alerts) {
          const page = alerts[1] && alerts[1] !== '/' ? alerts[1] : '';
          // its tabs: the alerts, a day's stops (the Stop summary, 2026-12-18) and their settings
          const tab = /^\/(settings|stops)\/?$/.exec(page)?.[1] ?? null;
          if (page && !tab) return redirectTo(`/factories/${long[2]}/inbox`);
          requestHeaders.set(STAFF_FACTORY_HEADER, decodeSegment(long[2]));
          return securedRewrite(`/dashboard-app/alerts/${long[2]}${tab ? `/${tab}` : ''}`);
        }
        if (/^\/alerts\/?$/.test(rest)) return redirectTo(`/factories/${long[2]}/inbox`);
        return secured();
      }
      return pathname === '/' ? securedRewrite('/dashboard-app/factories') : redirectTo('/');
    }
    const plant = identity.factoryId;
    if (!plant) return securedRewrite('/dashboard-app/login');
    // A worker's sign-in opens their alerts and the Team app, and nothing else (the owner, 2026-12-24: "workers ->
    // having access to alert app, teams app"): the dashboard's pages and the stock lead them to their home screen.
    const worker = isWorkerRole(identity.role);
    if (worker) requestHeaders.set(WORKER_HEADER, '1');   // the home screen's tiles (dashboard-app/home)
    // the app's home screen at its root (a tile for each of the person's apps), the dashboard's overview at
    // /overview, their alerts (the alerts app's screens) at /inbox and the stock (the IMS app's) at /ims
    if (pathname === '/') return securedRewrite(`/dashboard-app/home/${encodeURIComponent(plant)}`);
    // an old link to the home screen; our staff's address of a factory's apps (/factories/<id>/apps), theirs at /
    if (/^\/(home|apps)\/?$/.test(pathname)) return redirectTo('/');
    // a client with several plants (the owner, 2026-12-20): each app's tile opens a page of cards, one per plant and
    // one Overall (/plants/<app>), the latter at /overall/<app>; a person with one plant is sent on to the app there
    const cards = pathname.match(/^\/(plants|overall)(?:\/(alerts|dashboard|stock|attendance))?\/?$/);
    if (cards && worker && !workerApp(cards[2])) return redirectTo('/');
    if (cards) return cards[2] ? securedRewrite(`/dashboard-app/${cards[1]}/${cards[2]}`) : redirectTo(`/${cards[1]}/dashboard`);
    if (inbox) {
      const page = !inbox[1] || inbox[1] === '/' || /^\/alerts\/?$/.test(inbox[1]) ? '' : inbox[1];   // /inbox/alerts is the inbox too
      return securedRewrite(`/alerts-app${page}`);
    }
    // the stock (FloorBeat IMS) is an app of its own here too, as the alerts are (the owner, 2026-11-27: "separate
    // looking app, not inside dashboard"): its screens at /ims/add and /ims/stock, served from the IMS app's
    // /ims-app/… inside; /ims opens on the stock, and the IMS app's own sign-in is not served
    const stock = pathname.match(/^\/ims(\/.*)?$/);
    if (stock) {
      if (worker) return redirectTo('/');   // the stock is not a worker's
      const page = stock[1] && stock[1] !== '/' ? stock[1] : '';
      if (!page) return redirectTo('/ims/stock');
      if (/^\/login\/?$/.test(page)) return redirectTo('/');
      return securedRewrite(`/ims-app${page}`);
    }
    // the Team app (attendance and the factory's workers) is an app of its own here too: its screens at
    // /attendance, /attendance/workers…, served from /attendance-app/… inside
    const team = pathname.match(/^\/attendance(\/.*)?$/);
    if (team) return securedRewrite(`/attendance-app${team[1] && team[1] !== '/' ? team[1] : ''}`);
    if (long) {
      // their own factory's long address: the same page at its plain address (the factory's apps, where its own
      // address leads, lib/one-app.ts: their home screen at /); another factory's: their home screen
      const same = decodeSegment(long[2]).toLowerCase() === plant.toLowerCase();
      // A company's admin opens another plant of the company at its long address: its dashboard's pages, as our staff
      // do (the API refuses a plant that is not the company's). The apps are not served there: Alerts, Stock and Team
      // show the company's plants themselves (their plant filter), so their addresses lead to the app's own.
      if (!same && long[1] === 'factories' && identity.role === 'admin' && identity.companyId) {
        const rest = long[3] ?? '';
        const app = /^\/(apps|inbox|ims|attendance)(?:\/|$)/.exec(rest)?.[1];
        if (app) return redirectTo(app === 'apps' ? '/' : `/${app}`);
        return secured();
      }
      const own = same && long[1] === 'factories' ? (long[3] ?? '/overview') : '/';
      const url = req.nextUrl.clone();
      url.pathname = /^\/apps\/?$/.test(own) ? '/' : own;
      if (!same) url.search = '';
      return NextResponse.redirect(url);
    }
    if (/^\/team(\/|$)/.test(pathname) && identity.role !== 'admin') return redirectTo('/');
    if (worker) return redirectTo('/');   // every other address here is a page of the dashboard: not a worker's
    requestHeaders.set(PLAIN_LINKS_HEADER, '1');
    const page = /^\/overview\/?$/.test(pathname) ? '' : pathname;
    return securedRewrite(`/factories/${plant}${page}`);
  }

  // FloorBeat IMS, the stock app (ims.floorbeat.in): its pages at plain addresses — / the home,
  // /stock the available stock — served from the app's /ims-app/… inside, for the person's own
  // factory (the session's). Signed out, the address asked for shows the sign-in in place, as in
  // the other two apps. The staff console and the dashboard's long addresses are not served here.
  if (imsApp) {
    // The stock is the FloorBeat app's Stock now (lib/one-app.ts, the owner 2026-12-04): this address leads there.
    const app = floorBeatOrigin(req);
    if (app) return NextResponse.redirect(`${app}${imsAddressTarget(pathname, req.nextUrl.search)}`);
    const inner = pathname.match(/^\/ims-app(\/.*)?$/);
    if (inner) return redirectTo(inner[1] ?? '/');
    if (pathname === '/reset-password' || pathname === '/reset-password/') return secured();
    const authPage = /^\/(login|signup|forgot-password)\/?$/.test(pathname);
    const elsewhere = pathname === '/internal' || pathname.startsWith('/internal/') || /^\/(f|factories)(\/|$)/.test(pathname);
    if (!identity) {
      if (req.cookies.get(REFRESH_COOKIE)?.value) return redirectToSessionRestore();
      if (authPage || elsewhere) return redirectTo('/');
      return securedRewrite('/ims-app/login');
    }
    if (authPage || elsewhere) return redirectTo('/');
    return securedRewrite(`/ims-app${pathname === '/' ? '' : pathname}`);
  }

  // A factory's own address (<factory>.floorbeat.in): that factory alone, at plain addresses —
  // /login to sign in, / its dashboard, /energy, /machines/… its pages (served from the app's
  // /f/<id>/… and /factories/<id>/… inside). Someone signed in for another factory counts as
  // signed out here, and is never renewed into a loop.
  if (hostFactory) {
    // Its sign-in and its pages are the FloorBeat app's now, for every kind of account (lib/one-app.ts, the owner
    // 2026-12-04): there at the factory's long address. Its sign-up, "forgot password" and reset pages stay here.
    const app = floorBeatOrigin(req);
    const into = app ? factoryAddressTarget(hostFactory, pathname, req.nextUrl.search) : null;
    if (into) return NextResponse.redirect(`${app}${into}`);
    if (identity && !isStaffRole(identity.role) && identity.factoryId?.toLowerCase() !== hostFactory) {
      identity = null;
      restoreAllowed = false;
    }
    // An address in the app's own form (/f/<id>/login, /factories/<id>/energy): the same page at its
    // plain address; another factory's: the dashboard.
    const inner = pathname.match(/^\/(?:f|factories)\/([^/]+)(\/.*)?$/);
    if (inner) {
      const same = decodeSegment(inner[1]).toLowerCase() === hostFactory;
      const url = req.nextUrl.clone();
      url.pathname = same ? (inner[2] ?? '/') : '/';
      if (!same) url.search = '';
      return NextResponse.redirect(url);
    }
    if (pathname === '/internal' || pathname.startsWith('/internal/')) return internalHostBlockResponse();
    if (pathname === '/reset-password' || pathname === '/reset-password/') return secured();
    const auth = pathname.match(/^\/(login|signup|forgot-password)\/?$/);
    if (auth) {
      if (identity) return redirectTo('/');
      return securedRewrite(`/f/${hostFactory}/${auth[1]}`);
    }
    if (!identity) {
      if (restoreAllowed && req.cookies.get(REFRESH_COOKIE)?.value) return redirectToSessionRestore();
      const next = pathname === '/' ? null : safeNextPath(`${pathname}${req.nextUrl.search}`);
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.search = next ? `?next=${encodeURIComponent(next)}` : '';
      return NextResponse.redirect(url);
    }
    if (/^\/team(\/|$)/.test(pathname) && identity.role !== 'super_admin' && identity.role !== 'admin') return redirectTo('/');
    return securedRewrite(`/factories/${hostFactory}${pathname === '/' ? '' : pathname}`);
  }

  // The customer Worker on an address that is not a factory's (app.floorbeat.in, gone; workers.dev):
  // a link to a factory goes to that factory's own address, a staff reset link to the staff console,
  // anything else to the website. Old emails keep working.
  const factorySuffix = process.env.FACTORY_HOST_SUFFIX?.trim();
  if (factorySuffix && !hostFactory && !internalHostAllowed(req)) {
    const scheme = req.nextUrl.protocol;
    const rest = `${pathname}${req.nextUrl.search}`;
    const page = pathname.match(/^\/(?:factories|f)\/([^/]+)(\/.*)?$/);
    const linked = page ? decodeSegment(page[1]).toLowerCase() : req.nextUrl.searchParams.get('factory')?.trim().toLowerCase();
    // a factory's page: the FloorBeat app's (lib/one-app.ts); its sign-up, "forgot password" and reset: its own address
    const app = floorBeatOrigin(req);
    const into = page && linked && app ? factoryAddressTarget(linked, `${page[2] ?? '/'}`, req.nextUrl.search) : null;
    if (into) return NextResponse.redirect(`${app}${into}`);
    if ((page || pathname === '/reset-password') && linked && isFactorySubdomain(linked)) {
      const plain = page ? `${page[2] ?? '/'}${req.nextUrl.search}` : rest;
      return NextResponse.redirect(`${scheme}//${linked}${factorySuffix.startsWith('.') ? '' : '.'}${factorySuffix}${plain}`);
    }
    const staffUrl = process.env.STAFF_URL?.trim();
    if (pathname === '/reset-password' && staffUrl) return NextResponse.redirect(`${new URL(staffUrl).origin}${rest}`);
    const marketingUrl = process.env.MARKETING_URL?.trim();
    if (marketingUrl) return NextResponse.redirect(marketingUrl);
  }

  // Public pages of a factory: sign in, sign up and "forgot password" (a signed-in person is sent home).
  const isFactoryAuthPage = /^\/f\/[^/]+\/(login|signup|forgot-password)\/?$/.test(pathname);
  const isInternalLogin = pathname === '/internal/login' || pathname === '/internal/forgot-password';
  if (isInternalLogin) {
    if (!internalHostAllowed(req)) {
      return internalHostBlockResponse();
    }
    if (identity) return redirectTo(homeFor(identity, req));
    return secured();
  }
  if (isFactoryAuthPage) {
    if (identity) return redirectTo(homeFor(identity, req));
    return secured();
  }

  const facMatch = pathname.match(/^\/factories\/([^/]+)(?:\/(.*))?$/);
  if (facMatch) {
    const factoryId = facMatch[1];
    const sub = facMatch[2] ?? '';
    if (!identity) return redirectToLogin(factoryId);
    const allowed =
      isStaffRole(identity.role) || identity.factoryId === factoryId;
    if (!allowed) return redirectTo(homeFor(identity, req));
    if (sub.startsWith('team')) {
      const isAdmin =
        identity.role === 'super_admin' ||
        (identity.role === 'admin' && identity.factoryId === factoryId);
      if (!isAdmin) return redirectTo(`/factories/${factoryId}`);
    }
    return secured();
  }

  if (pathname === '/internal/settings') {
    if (!internalHostAllowed(req)) return internalHostBlockResponse();
    return redirectTo('/internal/health');
  }

  if (pathname === '/internal/devices' || pathname === '/internal/devices/') {
    if (!internalHostAllowed(req)) return internalHostBlockResponse();
    const url = req.nextUrl.clone();
    url.pathname = '/internal/nodes';
    return NextResponse.redirect(url);
  }

  if (pathname === '/internal' || pathname.startsWith('/internal/')) {
    if (!internalHostAllowed(req)) {
      return internalHostBlockResponse();
    }
    if (!cfAccessOk(req)) {
      return new NextResponse(cfAccessBlockMessage(), { status: 403 });
    }
    if (!identity) return redirectToInternalLogin();
    if (!isStaffRole(identity.role)) return redirectTo(homeFor(identity, req));
    // superadmin.floorbeat.in is the super admin's, admin.floorbeat.in the staff's (STAFF_HOST_ROLES).
    const staffHosts = parseStaffHostRoles(process.env.STAFF_HOST_ROLES);
    if (!staffRoleAllowedOnHost(requestHost(req), identity.role, staffHosts)) {
      const own = staffHostForRole(identity.role, staffHosts);
      if (!own) return internalHostBlockResponse();
      const port = requestHost(req).split(':')[1];   // none in production; kept for a local run
      return NextResponse.redirect(`${req.nextUrl.protocol}//${own}${port ? `:${port}` : ''}/internal`);
    }
    if (
      isInternalWritePath(pathname) &&
      identity.role === 'internal_viewer'
    ) {
      return redirectTo('/internal');
    }
    if (pathname.startsWith('/internal/audit') && identity.role !== 'super_admin') {
      return redirectTo('/internal');
    }
    return secured();
  }

  const fMatch = pathname.match(/^\/f\/([^/]+)(?:\/(.*))?$/);
  if (fMatch) {
    const factoryId = fMatch[1];
    if (!identity) return redirectToLogin(factoryId);
    const allowed =
      isStaffRole(identity.role) || identity.factoryId === factoryId;
    if (!allowed) return redirectTo(homeFor(identity, req));
    return secured();
  }

  if (pathname === '/') {
    if (!identity) {
      if (internalHostAllowed(req)) return redirectTo('/internal/login');
      // Only where this Worker writes the hint: on stage/dev the cookie present
      // on floorbeat.in is production's and names a production factory.
      const hinted = process.env.SESSION_HINT_COOKIE_DOMAIN?.trim()
        ? req.cookies.get(SESSION_HINT_COOKIE)?.value
        : undefined;
      if (hinted && FACTORY_HOME_RE.test(hinted)) return redirectTo(hinted);
      const marketingUrl = process.env.MARKETING_URL?.trim();
      if (marketingUrl) return NextResponse.redirect(marketingUrl);
      return secured();
    }
    const staffUrl = process.env.STAFF_URL?.trim();
    if (staffUrl && isStaffRole(identity.role) && !internalHostAllowed(req)) {
      return NextResponse.redirect(staffUrl);
    }
    const home = homeFor(identity, req);
    if (home === pathname) return secured();
    return redirectTo(home);
  }

  return secured();
}

/**
 * What the page may use of the phone: the camera, for the page itself only (FloorBeat IMS reads pallet and
 * location QR codes and takes stock photos: lib/ims, components/ims-app/qr-scanner.tsx), on every page, as the
 * dashboard reaches its Stock tab without loading a new page; nothing else. next.config.ts sets the same.
 */
export const PERMISSIONS_POLICY = 'camera=(self), microphone=(), geolocation=(), browsing-topics=()';

function applySecurityHeaders(res: NextResponse, csp: string) {
  res.headers.set('Content-Security-Policy', csp);
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  res.headers.set(
    'Strict-Transport-Security',
    'max-age=63072000; includeSubDomains; preload',
  );
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  res.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.[^/]+$).*)'],
};
