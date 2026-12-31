/**
 * Which part of FloorBeat an address serves (production):
 *  - <factory>.floorbeat.in: that factory alone, its sign-in and everything else (FACTORY_HOST_SUFFIX
 *    on the customer Worker);
 *  - superadmin.floorbeat.in: the staff console for the super admin; admin.floorbeat.in: the staff
 *    console for FloorBeat's staff (STAFF_HOST_ROLES on the staff Worker);
 *  - alerts.floorbeat.in: the FloorBeat Alerts phone app (any account; ALERTS_APP_HOST for a local run);
 *  - dashboard.floorbeat.in: the FloorBeat app, the dashboard on a phone: one address for every factory,
 *    the person's own factory once signed in (DASHBOARD_APP_HOST for a local run);
 *  - ims.floorbeat.in: FloorBeat IMS, the stock app (pallets, locations, stock), the person's own
 *    factory once signed in (IMS_APP_HOST for a local run);
 *  - link.floorbeat.in: the small pages behind a WhatsApp message's button, for anybody who has the link, with no
 *    sign-in (LINK_HOST for a local run). An address the FloorBeat app does not claim: on a phone that has the app
 *    these still open as a web page (lib/link-pages);
 *  - app, ops, www, api and every stage- / dev- address: FloorBeat's own, never a factory.
 * The backend keeps the same reserved list (query-api/src/factory-host.js) for new factory IDs.
 */

/** Addresses FloorBeat keeps for itself: no factory may be called this. */
export const RESERVED_SUBDOMAINS: ReadonlySet<string> = new Set([
  'app', 'ops', 'www', 'api', 'admin', 'superadmin', 'staff', 'internal', 'console', 'dashboard', 'portal',
  'login', 'signin', 'signup', 'auth', 'sso', 'id', 'account', 'accounts', 'my',
  'mail', 'email', 'smtp', 'imap', 'pop', 'mx', 'webmail', 'autodiscover', 'autoconfig',
  'status', 'health', 'docs', 'help', 'support', 'blog', 'news', 'legal', 'privacy', 'terms',
  'sales', 'hello', 'billing', 'pay', 'payments', 'shop', 'store', 'partners',
  'cdn', 'static', 'assets', 'media', 'files', 'img', 'images', 'download', 'downloads',
  'mqtt', 'broker', 'emqx', 'ota', 'firmware', 'boards', 'grafana', 'metrics', 'monitor', 'monitoring',
  'webhook', 'webhooks', 'hooks', 'push', 'alerts', 'ims', 'm', 'mobile', 'link', 'links',
  'dev', 'stage', 'staging', 'test', 'testing', 'sandbox', 'beta', 'preview', 'demo-app', 'localhost',
]);

/** Prefixes kept for FloorBeat's environments (stage-ops, dev-app, api-stage …) and for punycode. */
export const RESERVED_PREFIXES: readonly string[] = ['stage-', 'dev-', 'api-', 'xn--'];

/** One DNS label: lowercase letters, digits and hyphens, a letter or digit at each end, up to 63. */
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Whether a factory ID can be its own address (<id>.floorbeat.in). */
export function isFactorySubdomain(id: string): boolean {
  const label = id.trim().toLowerCase();
  return LABEL_RE.test(label) && !RESERVED_SUBDOMAINS.has(label) && !RESERVED_PREFIXES.some((p) => label.startsWith(p));
}

/** Why a new factory ID cannot be its address, or null when it can. */
export function factorySubdomainProblem(id: string): string | null {
  const label = id.trim().toLowerCase();
  if (!LABEL_RE.test(label)) {
    return 'Lowercase letters, digits and hyphens, starting and ending with a letter or digit (up to 63): it becomes the factory\'s address';
  }
  if (RESERVED_SUBDOMAINS.has(label) || RESERVED_PREFIXES.some((p) => label.startsWith(p))) {
    return `"${label}" is kept for FloorBeat itself: pick another ID`;
  }
  return null;
}

const bare = (hostname: string) => hostname.trim().toLowerCase().split(':')[0] ?? '';

/**
 * The factory an address belongs to: "shree-mills.floorbeat.in" → "shree-mills" (suffix ".floorbeat.in").
 * Null for FloorBeat's own addresses, anything else, or when no suffix is set (stage, dev, local).
 */
export function factoryFromHost(hostname: string | null | undefined, suffix: string | null | undefined): string | null {
  const s = (suffix ?? '').trim().toLowerCase();
  if (!hostname || !s) return null;
  const dotted = s.startsWith('.') ? s : `.${s}`;
  const host = bare(hostname);
  if (!host.endsWith(dotted)) return null;
  const label = host.slice(0, -dotted.length);
  return isFactorySubdomain(label) ? label : null;
}

/**
 * Who may use each staff address: "superadmin.floorbeat.in=super_admin;admin.floorbeat.in=internal_admin,internal_viewer".
 * A staff address not listed takes every staff role (ops, workers.dev, local).
 */
export function parseStaffHostRoles(raw: string | null | undefined): Map<string, string[]> {
  const rules = new Map<string, string[]>();
  for (const part of (raw ?? '').split(';')) {
    const [host, roles] = part.split('=');
    const h = bare(host ?? '');
    const list = (roles ?? '').split(',').map((r) => r.trim()).filter(Boolean);
    if (h && list.length > 0) rules.set(h, list);
  }
  return rules;
}

/** Whether this staff role may use the staff console at this address. */
export function staffRoleAllowedOnHost(hostname: string, role: string, rules: Map<string, string[]>): boolean {
  const roles = rules.get(bare(hostname));
  return !roles || roles.includes(role);
}

/** The staff address where this role belongs (the first one listing it), or null. */
export function staffHostForRole(role: string, rules: Map<string, string[]>): string | null {
  for (const [host, roles] of rules) if (roles.includes(role)) return host;
  return null;
}

/** The FloorBeat Alerts app (the phone app) lives at alerts.<suffix>: alerts.floorbeat.in, alerts.stage.floorbeat.in. */
export const ALERTS_APP_LABEL = 'alerts';

/** The app's address for a factory-address suffix: "alerts.floorbeat.in"; null without one (a local run). */
export function alertsAppHost(suffix: string | null | undefined): string | null {
  const s = (suffix ?? '').trim().toLowerCase();
  if (!s) return null;
  return `${ALERTS_APP_LABEL}${s.startsWith('.') ? s : `.${s}`}`;
}

/**
 * Whether this address is the alerts app's: alerts.<suffix>, or the address named in ALERTS_APP_HOST
 * (a local run: alerts.localhost). A port does not matter.
 */
export function isAlertsAppHost(hostname: string | null | undefined, suffix: string | null | undefined, explicit?: string | null): boolean {
  if (!hostname) return false;
  const host = bare(hostname);
  const named = bare(explicit ?? '');
  if (named && host === named) return true;
  const derived = alertsAppHost(suffix);
  return derived !== null && host === derived;
}

/** The FloorBeat app (the dashboard as a phone app) lives at dashboard.<suffix>: dashboard.floorbeat.in. */
export const DASHBOARD_APP_LABEL = 'dashboard';

/** The dashboard app's address for a factory-address suffix: "dashboard.floorbeat.in"; null without one. */
export function dashboardAppHost(suffix: string | null | undefined): string | null {
  const s = (suffix ?? '').trim().toLowerCase();
  if (!s) return null;
  return `${DASHBOARD_APP_LABEL}${s.startsWith('.') ? s : `.${s}`}`;
}

/**
 * Whether this address is the dashboard app's: dashboard.<suffix>, or the address named in
 * DASHBOARD_APP_HOST (a local run: dashboard.localhost). A port does not matter.
 */
export function isDashboardAppHost(hostname: string | null | undefined, suffix: string | null | undefined, explicit?: string | null): boolean {
  if (!hostname) return false;
  const host = bare(hostname);
  const named = bare(explicit ?? '');
  if (named && host === named) return true;
  const derived = dashboardAppHost(suffix);
  return derived !== null && host === derived;
}

/** FloorBeat IMS (the stock app) lives at ims.<suffix>: ims.floorbeat.in, ims.stage.floorbeat.in. */
export const IMS_APP_LABEL = 'ims';

/** The IMS app's address for a factory-address suffix: "ims.floorbeat.in"; null without one. */
export function imsAppHost(suffix: string | null | undefined): string | null {
  const s = (suffix ?? '').trim().toLowerCase();
  if (!s) return null;
  return `${IMS_APP_LABEL}${s.startsWith('.') ? s : `.${s}`}`;
}

/**
 * Whether this address is the IMS app's: ims.<suffix>, or the address named in IMS_APP_HOST
 * (a local run: ims.localhost). A port does not matter.
 */
export function isImsAppHost(hostname: string | null | undefined, suffix: string | null | undefined, explicit?: string | null): boolean {
  if (!hostname) return false;
  const host = bare(hostname);
  const named = bare(explicit ?? '');
  if (named && host === named) return true;
  const derived = imsAppHost(suffix);
  return derived !== null && host === derived;
}

/** The pages behind a WhatsApp message's button live at link.<suffix>: link.floorbeat.in, link.stage.floorbeat.in. */
export const LINK_LABEL = 'link';

/** Whether this address is theirs: link.<suffix>, or the address named in LINK_HOST (a local run: link.localhost). A port does not matter. */
export function isLinkHost(hostname: string | null | undefined, suffix: string | null | undefined, explicit?: string | null): boolean {
  if (!hostname) return false;
  const host = bare(hostname);
  const named = bare(explicit ?? '');
  if (named && host === named) return true;
  const s = (suffix ?? '').trim().toLowerCase();
  return s !== '' && host === `${LINK_LABEL}${s.startsWith('.') ? s : `.${s}`}`;
}
