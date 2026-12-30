#!/usr/bin/env node
/**
 * After a deploy: open the links customers get (the welcome email's button and its backup, reset
 * links) and the ways people mangle them (www, a lost "app." subdomain, capital letters in the
 * factory ID). Every one must reach a working page; any dead end fails the deploy run, and GitHub
 * emails about the failed run.
 *
 *   node scripts/smoke-public-links.mjs [--only site|app]
 *
 * Everyone signs in at the FloorBeat app (dashboard.floorbeat.in: a work email, never a factory ID) and lands on
 * their apps; a factory's own address (<id>.floorbeat.in), ims.floorbeat.in and the old app.floorbeat.in lead there
 * (since 2026-12-04), only the staff console keeps its own. SITE_ORIGIN (https://floorbeat.in), FACTORY_HOST_SUFFIX (.floorbeat.in),
 * OLD_APP_ORIGIN (https://app.floorbeat.in), STAFF_ORIGIN (https://ops.floorbeat.in) and SMOKE_FACTORY_ID
 * (factory-01, the demo factory) can be set for another environment. Each check is retried for about
 * a minute, while a fresh deploy spreads across Cloudflare.
 */
const SITE = (process.env.SITE_ORIGIN ?? 'https://floorbeat.in').replace(/\/$/, '');
const ID = process.env.SMOKE_FACTORY_ID ?? 'factory-01';
const SUFFIX = process.env.FACTORY_HOST_SUFFIX ?? '.floorbeat.in';
/** The factory's own address: it leads into the FloorBeat app; its "forgot password" and reset pages stay. */
const APP = `https://${ID}${SUFFIX}`;
const OLD_APP = (process.env.OLD_APP_ORIGIN ?? 'https://app.floorbeat.in').replace(/\/$/, '');
/** The FloorBeat Alerts app (the phone app): alerts.<suffix>. */
const ALERTS = (process.env.ALERTS_ORIGIN ?? `https://alerts${SUFFIX}`).replace(/\/$/, '');
/** The FloorBeat app (the dashboard on a phone): dashboard.<suffix>. */
const DASHBOARD = (process.env.DASHBOARD_ORIGIN ?? `https://dashboard${SUFFIX}`).replace(/\/$/, '');
const STAFF = (process.env.STAFF_ORIGIN ?? 'https://ops.floorbeat.in').replace(/\/$/, '');
/** The stock app's old address: ims.<suffix>, which leads to the app's Stock. */
const IMS = (process.env.IMS_ORIGIN ?? `https://ims${SUFFIX}`).replace(/\/$/, '');
/** The pages behind a WhatsApp message's button: link.<suffix>, with no sign-in. */
const LINK = (process.env.LINK_ORIGIN ?? `https://link${SUFFIX}`).replace(/\/$/, '');
/** The factory in the app: its apps (signed out, the app's sign-in in place). */
const IN_APP = `${DASHBOARD}/factories/${ID}`;
// The FloorBeat app's sign-in says how it signs in: by a code on WhatsApp where that is on (production since
// 2026-12-19), else by work email (components/dashboard-app/login-form.tsx). Either one is the sign-in page.
const SIGN_IN = ['Sign in with your mobile number', 'Sign in with your work email'];
const WWW = SITE.replace('://', '://www.');
const UPPER = ID.toUpperCase();
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
/** Tries per check: 6 (about a minute) after a deploy; SMOKE_ATTEMPTS=1 for a quick look. */
const ATTEMPTS = Math.max(1, Number(process.env.SMOKE_ATTEMPTS ?? 6));

/** Fetch without following redirects, then follow them by hand: the first hop and the end. */
async function open(url) {
  const hops = [];
  let current = url;
  for (let i = 0; i < 6; i += 1) {
    const res = await fetch(current, { redirect: 'manual', headers: { 'User-Agent': 'FloorBeat link check' }, signal: AbortSignal.timeout(20_000) });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      const next = new URL(location, current).toString();
      hops.push({ status: res.status, to: next });
      current = next;
      continue;
    }
    return { hops, status: res.status, url: current, body: await res.text() };
  }
  throw new Error('more than 5 redirects');
}

const CHECKS = [
  // The website
  { part: 'site', name: 'website home', url: `${SITE}/`, status: 200, contains: 'Machine Monitoring as a Service' },
  { part: 'site', name: 'website login: the app\'s sign-in, no factory ID', url: `${SITE}/login`, firstHop: `${DASHBOARD}/`, status: 200, contains: SIGN_IN },
  { part: 'site', name: 'privacy policy', url: `${SITE}/privacy`, status: 200, contains: 'Grievance Officer' },
  { part: 'site', name: 'terms of service', url: `${SITE}/terms`, status: 200, contains: 'Terms of Service' },
  { part: 'site', name: 'security page', url: `${SITE}/security`, status: 200, contains: 'Security at FloorBeat' },
  { part: 'site', name: 'www website login', url: `${WWW}/login`, firstHop: `${DASHBOARD}/`, status: 200, endsAt: `${DASHBOARD}/` },
  { part: 'site', name: 'old website login link with the factory ID', url: `${SITE}/login?factory=${ID}`, firstHop: `${DASHBOARD}/`, status: 200, contains: SIGN_IN },
  { part: 'site', name: 'the old factory-ID page is gone', url: `${SITE}/login.html`, firstHop: `${DASHBOARD}/`, status: 200 },
  { part: 'site', name: 'staff sign in: the staff console\'s own', url: `${SITE}/login/staff`, firstHop: `${STAFF}/internal/login`, status: 200, endsAt: `${STAFF}/internal/login` },
  { part: 'site', name: 'sign-in link without its address', url: `${SITE}/f/${ID}/login`, firstHop: `${APP}/login`, status: 200 },
  { part: 'site', name: 'sign-in link on www without its address', url: `${WWW}/f/${ID}/login`, firstHop: `${APP}/login`, status: 200 },
  { part: 'site', name: 'factory reset link without its address', url: `${SITE}/reset-password?token=smoke&factory=${ID}`, firstHop: `${APP}/reset-password?token=smoke&factory=${ID}`, status: 200 },
  { part: 'site', name: 'staff reset link without its address', url: `${SITE}/reset-password?token=smoke`, firstHop: `${STAFF}/reset-password?token=smoke`, status: 200 },
  { part: 'site', name: 'wrong address offers the login', url: `${SITE}/no-such-page-smoke`, status: 404, contains: 'Log in to your factory' },
  // The factory's own address leads into the app at that factory (its sign-in in place, then its apps); its
  // "forgot password" and reset pages stay; the old app address's links lead into the app too
  { part: 'app', name: 'factory address (the email button)', url: `${APP}/`, status: 200, endsAt: `${IN_APP}/apps`, contains: SIGN_IN },
  { part: 'app', name: 'factory sign-in link', url: `${APP}/login`, status: 200, endsAt: `${IN_APP}/apps`, contains: SIGN_IN },
  { part: 'app', name: 'factory sign-in link with the page asked for', url: `${APP}/login?next=%2Fenergy`, status: 200, endsAt: `${IN_APP}/energy`, contains: SIGN_IN },
  { part: 'app', name: 'a factory page while signed out', url: `${APP}/energy`, status: 200, endsAt: `${IN_APP}/energy`, contains: SIGN_IN },
  { part: 'app', name: 'the long sign-in address', url: `${APP}/f/${ID}/login`, status: 200, endsAt: `${IN_APP}/apps` },
  { part: 'app', name: 'the long address with the ID in capitals', url: `${APP}/f/${UPPER}/login`, status: 200, endsAt: `${IN_APP}/apps` },
  { part: 'app', name: 'forgot-password page (stays at the factory\'s address)', url: `${APP}/forgot-password`, status: 200, endsAt: `${APP}/forgot-password`, lacks: 'Factory not found' },
  { part: 'app', name: 'password reset page', url: `${APP}/reset-password?token=smoke&factory=${ID}`, status: 200 },
  { part: 'app', name: 'old app sign-in link (old emails)', url: `${OLD_APP}/f/${ID}/login`, firstHop: `${IN_APP}/apps`, status: 200 },
  { part: 'app', name: 'old app factory link (old emails)', url: `${OLD_APP}/f/${ID}`, firstHop: `${IN_APP}/apps`, status: 200, endsAt: `${IN_APP}/apps` },
  { part: 'app', name: 'old app dashboard link (old emails)', url: `${OLD_APP}/factories/${ID}/results`, firstHop: `${IN_APP}/results`, status: 200, endsAt: `${IN_APP}/results` },
  { part: 'app', name: 'the stock app\'s address: Stock in the app', url: `${IMS}/`, firstHop: `${DASHBOARD}/ims/stock`, status: 200, endsAt: `${DASHBOARD}/ims/stock`, contains: SIGN_IN },
  // The FloorBeat Alerts app: its sign-in, its inbox while signed out, what a phone installs from
  // The alerts app has no sign-in address: signed out, its own address shows the sign-in in place.
  { part: 'app', name: 'alerts app while signed out', url: `${ALERTS}/`, status: 200, endsAt: `${ALERTS}/`, contains: 'FloorBeat Alerts' },
  { part: 'app', name: 'alerts app old sign-in link', url: `${ALERTS}/login`, status: 200, firstHop: `${ALERTS}/`, endsAt: `${ALERTS}/` },
  { part: 'app', name: 'alerts app manifest', url: `${ALERTS}/alerts-app.webmanifest`, status: 200, contains: '"FloorBeat Alerts"' },
  { part: 'app', name: 'alerts app service worker', url: `${ALERTS}/alerts-sw.js`, status: 200, contains: 'showNotification' },
  { part: 'app', name: 'Android asset link', url: `${ALERTS}/.well-known/assetlinks.json`, status: 200, contains: 'in.floorbeat.alerts' },
  { part: 'app', name: 'the staff console is not the app', url: `${ALERTS}/internal/login`, status: 404 },
  // The FloorBeat app (the dashboard on a phone): signed out, the address asked for shows its sign-in in place.
  { part: 'app', name: 'dashboard app while signed out', url: `${DASHBOARD}/`, status: 200, endsAt: `${DASHBOARD}/`, contains: SIGN_IN },
  { part: 'app', name: 'dashboard app, a page asked for while signed out', url: `${DASHBOARD}/alerts`, status: 200, endsAt: `${DASHBOARD}/alerts`, contains: SIGN_IN },
  { part: 'app', name: 'dashboard app old sign-in link', url: `${DASHBOARD}/login`, status: 200, firstHop: `${DASHBOARD}/`, endsAt: `${DASHBOARD}/` },
  { part: 'app', name: 'dashboard app manifest', url: `${DASHBOARD}/dashboard-app.webmanifest`, status: 200, contains: '"FloorBeat"' },
  { part: 'app', name: 'dashboard app Android asset link (the one app, FloorBeat 3.0.0)', url: `${DASHBOARD}/.well-known/assetlinks.json`, status: 200, contains: 'in.floorbeat.alerts' },
  { part: 'app', name: 'the app\'s alerts while signed out', url: `${DASHBOARD}/inbox`, status: 200, endsAt: `${DASHBOARD}/inbox`, contains: SIGN_IN },
  // a WhatsApp message's button opens a small page with no sign-in; one that is not a link of ours says so there
  { part: 'app', name: 'a WhatsApp link that is not ours', url: `${LINK}/stop/not-a-link-of-ours`, status: 404, endsAt: `${LINK}/stop/not-a-link-of-ours`, contains: 'This link does not open anything' },
  { part: 'app', name: 'a WhatsApp link of a truck that is not ours', url: `${LINK}/truck/not-a-link-of-ours`, status: 404, endsAt: `${LINK}/truck/not-a-link-of-ours`, contains: 'This link does not open anything' },
  { part: 'app', name: 'the WhatsApp links\' address by itself: the website', url: `${LINK}/`, firstHop: `${SITE}/`, status: 200 },
  { part: 'site', name: 'app download page', url: `${SITE}/app`, status: 200, contains: 'Download FloorBeat for Android' },
  { part: 'site', name: 'Android APK download (the one app)', url: `${SITE}/downloads/floorbeat.apk`, status: 200 },
  // the two apps' downloads from before they became one, in emails and messages already sent
  { part: 'site', name: 'old Alerts APK link', url: `${SITE}/downloads/floorbeat-alerts.apk`, firstHop: `${SITE}/downloads/floorbeat.apk`, status: 200 },
  { part: 'site', name: 'old dashboard app APK link', url: `${SITE}/downloads/floorbeat-dashboard.apk`, firstHop: `${SITE}/downloads/floorbeat.apk`, status: 200 },
];

function verdict(check, got) {
  const problems = [];
  if (got.status !== check.status) problems.push(`ended with ${got.status}, expected ${check.status}`);
  if (check.firstHop && got.hops[0]?.to !== check.firstHop) problems.push(`first went to ${got.hops[0]?.to ?? 'nowhere'}, expected ${check.firstHop}`);
  if (check.endsAt && got.url !== check.endsAt) problems.push(`ended at ${got.url}, expected ${check.endsAt}`);
  // `contains`: a text the page must show, or a list of which it must show one
  const wanted = check.contains === undefined ? [] : [check.contains].flat();
  if (wanted.length > 0 && !wanted.some((text) => got.body.includes(text))) problems.push(`page lacks "${wanted.join('" or "')}"`);
  if (check.lacks && got.body.includes(check.lacks)) problems.push(`page shows "${check.lacks}"`);
  return problems;
}

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
let failed = 0;
for (const check of CHECKS.filter((c) => !only || c.part === only)) {
  let problems = [];
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      problems = verdict(check, await open(check.url));
    } catch (err) {
      problems = [`could not open: ${err.message}`];
    }
    if (problems.length === 0) break;
    if (attempt < ATTEMPTS) await sleep(10_000);
  }
  if (problems.length === 0) {
    console.log(`ok    ${check.name}  ${check.url}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${check.name}  ${check.url}\n      ${problems.join('\n      ')}`);
  }
}
if (failed) {
  console.error(`\n${failed} link check(s) failed: a customer following these would hit a dead end.`);
  process.exit(1);
}
console.log('\nevery link check passed');
