/**
 * Our staff's Alerts app for the factory they picked (2026-11-28: "click on alerts after selecting factory ...
 * instead of a separate app"), rendered (server render): the Alerts app's own look, no dashboard around it, the
 * way back to that factory's apps, and its tabs (the factory's alerts, a day's stops since 2026-12-18, their
 * settings) with the open one lit.
 */
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';

const nav = { pathname: '/factories/shree-mills/inbox' };
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ user: null, loading: false, logout: vi.fn(async () => {}), refresh: vi.fn(async () => {}) }), getClientCsrf: () => 'csrf' }));

const { StaffAlertsShell, staffAlertsTab } = await import('@/components/alerts-app/staff-alerts-shell');

const render = (messages: Record<string, string> | null = null) => renderToString(
  <LocaleProvider locale={messages ? 'hi' : 'en'} messages={messages}>
    <StaffAlertsShell factoryId="shree-mills" factoryName="Shree Mills"><p>the factory&apos;s alerts</p></StaffAlertsShell>
  </LocaleProvider>,
).replace(/<!-- -->/g, '');
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
/** The phone's parts of a frame (its top bar, its page, its bottom bar): the computer's sidebar taken out. */
const phone = (html: string) => html.replace(/<aside data-frame="sidebar"[\s\S]*?<\/aside>/, '');

describe('our staff\'s Alerts app', () => {
  it('its own look: Home back to the factory\'s apps, "Alerts", the factory\'s name, three tabs; no dashboard around it', () => {
    nav.pathname = '/factories/shree-mills/inbox';
    const html = render();
    expect(hrefs(phone(html))).toEqual([
      '/factories/shree-mills/apps', '/factories/shree-mills/inbox', '/factories/shree-mills/inbox/stops', '/factories/shree-mills/inbox/settings',
    ]);
    expect(html).toContain('Stop summary');
    expect(html).toMatch(/<a [^>]*href="\/factories\/shree-mills\/apps"[^>]*aria-label="Home"|aria-label="Home"[^>]*href="\/factories\/shree-mills\/apps"/);
    expect(html).toContain('>Alerts</p>');
    expect(html).toContain('Shree Mills');
    expect(html).toContain('the factory&#x27;s alerts');
    expect(phone(html)).not.toContain('All apps');   // on a phone: the way back is the Home button on top
    expect(html).not.toContain('Status Timeline');    // no dashboard around it
  });

  it('the Stop summary tab lit on its page, and only it', () => {
    nav.pathname = '/factories/shree-mills/inbox/stops';
    const html = render();
    expect(html).toMatch(/aria-current="page"[^>]*href="\/factories\/shree-mills\/inbox\/stops"|href="\/factories\/shree-mills\/inbox\/stops"[^>]*aria-current="page"/);
    expect(phone(html).match(/aria-current="page"/g)).toHaveLength(1);
    expect(staffAlertsTab('/dashboard-app/alerts/shree-mills/stops')).toBe('stops');
    expect(staffAlertsTab('/factories/shree-mills/inbox/stops/')).toBe('stops');
    expect(staffAlertsTab('/factories/stops/inbox')).toBe('alerts');   // a factory that happens to be called "stops"
  });

  it('the open tab lit: the alerts, or the settings', () => {
    nav.pathname = '/factories/shree-mills/inbox';
    expect(render()).toMatch(/aria-current="page"[^>]*href="\/factories\/shree-mills\/inbox"|href="\/factories\/shree-mills\/inbox"[^>]*aria-current="page"/);
    nav.pathname = '/factories/shree-mills/inbox/settings';
    expect(render()).toMatch(/aria-current="page"[^>]*href="\/factories\/shree-mills\/inbox\/settings"|href="\/factories\/shree-mills\/inbox\/settings"[^>]*aria-current="page"/);
    // the inner address too (as drawn on the server)
    expect(staffAlertsTab('/dashboard-app/alerts/shree-mills/settings')).toBe('settings');
    expect(staffAlertsTab('/dashboard-app/alerts/shree-mills')).toBe('alerts');
    expect(staffAlertsTab('/factories/shree-mills/inbox/')).toBe('alerts');
  });

  it('in Hindi', () => {
    nav.pathname = '/factories/shree-mills/inbox';
    const html = render(hi);
    expect(html).toContain(`>${hi.Alerts}</p>`);
    expect(html).toContain(hi.Settings);
    expect(html).toContain(hi['Stop summary']);
  });

  it('on a computer: the dashboard\'s dark sidebar (the app, the factory, All apps, its pages), no bottom bar', () => {
    nav.pathname = '/factories/shree-mills/inbox/stops';
    const html = render();
    const side = html.slice(html.indexOf('<aside data-frame="sidebar"'), html.indexOf('</aside>'));
    expect(side).toContain('hidden');
    expect(side).toContain('lg:flex');
    expect(side).toContain('Shree Mills');
    expect(side).toMatch(/href="\/factories\/shree-mills\/apps"[^>]*>[\s\S]*?All apps/);
    expect([...side.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual([
      '/factories/shree-mills/apps', '/factories/shree-mills/inbox', '/factories/shree-mills/inbox/stops', '/factories/shree-mills/inbox/settings',
    ]);
    expect(side.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/<nav aria-label="Main pages" data-frame="bottom-bar" class="[^"]*lg:hidden/);
  });
});
