/**
 * The devices page (components/account/devices-screen.tsx), rendered on the server with its list: each device as
 * people know it, this one marked, when each was last used and signed in, a Sign out for each, every other device out
 * at once; in Hindi too. The dashboard sidebar's account footer leads there in the FloorBeat app.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { SignedInDevice } from '@/lib/auth-types';
import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';
import { englishTranslator } from '@/lib/i18n/translate';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/overview',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: { user_id: 'u1', username: 'omprakashji', role: 'admin', factory_id: 'inani' }, loading: false, logout: vi.fn() }),
}));

const { DEVICES_QUERY_KEY, DevicesScreen, deviceKind, deviceName } = await import('@/components/account/devices-screen');
const { SidebarUserFooter } = await import('@/components/auth/sidebar-user-footer');

const DEVICES: SignedInDevice[] = [
  { device: 'd-phone', browser: 'FloorBeat app', os: 'Android', signed_in_at: '2026-12-01T04:30:00.000Z', last_used_at: '2026-12-18T05:00:00.000Z', plants: ['inani'], current: true },
  { device: 'd-laptop', browser: 'Chrome', os: 'Windows', signed_in_at: '2026-12-10T04:30:00.000Z', last_used_at: '2026-12-17T10:00:00.000Z', plants: ['inani'], current: false },
  { device: 'd-old', browser: null, os: null, signed_in_at: null, last_used_at: null, plants: [], current: false },
];

function render(node: ReactNode, { devices = DEVICES, lang = 'en' }: { devices?: SignedInDevice[] | null; lang?: 'en' | 'hi' } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (devices) client.setQueryData(DEVICES_QUERY_KEY, { devices });
  return renderToString(
    <LocaleProvider locale={lang} messages={lang === 'hi' ? hi : null}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </LocaleProvider>,
  ).replaceAll('<!-- -->', '');
}

describe('a device as people know it', () => {
  const t = englishTranslator.t;
  it('its browser on its system; what it said; else unknown', () => {
    expect(deviceName({ browser: 'Chrome', os: 'Android' }, t)).toBe('Chrome on Android');
    expect(deviceName({ browser: 'FloorBeat app', os: 'Android' }, t)).toBe('FloorBeat app on Android');
    expect(deviceName({ browser: 'Safari', os: null }, t)).toBe('Safari');
    expect(deviceName({ browser: null, os: 'iPhone' }, t)).toBe('iPhone');
    expect(deviceName({ browser: null, os: null }, t)).toBe('Unknown device');
    expect(deviceKind('iPhone')).toBe('phone');
    expect(deviceKind('Android')).toBe('phone');
    expect(deviceKind('iPad')).toBe('tablet');
    expect(deviceKind('Windows')).toBe('computer');
    expect(deviceKind(null)).toBe('computer');
  });
});

describe('the devices page', () => {
  it('each device, this one first and marked, when used and signed in, a Sign out each, every other device out', () => {
    const html = render(<DevicesScreen />);
    expect(html).toContain('Your devices');
    expect(html).toContain('You stay signed in on each device for a month after you last use it.');
    expect(html).toContain('FloorBeat app on Android');
    expect(html).toContain('Chrome on Windows');
    expect(html).toContain('Unknown device');
    expect(html.match(/This device/g)).toHaveLength(1);
    expect(html.indexOf('FloorBeat app on Android')).toBeLessThan(html.indexOf('Chrome on Windows'));
    expect(html).toContain('Last used ');
    expect(html).toContain('Signed in ');
    expect(html.match(/>Sign out</g)).toHaveLength(3);
    expect(html).toContain('Sign out of all other devices');
    expect(html).toContain('href="/"');   // back home
  });

  it('only this device: no "all other devices"', () => {
    const html = render(<DevicesScreen />, { devices: [DEVICES[0]] });
    expect(html).toContain('This device');
    expect(html).not.toContain('Sign out of all other devices');
  });

  it('while the list loads: its shape', () => {
    expect(render(<DevicesScreen />, { devices: null })).toContain('aria-busy="true"');
  });

  it('in Hindi', () => {
    const html = render(<DevicesScreen />, { lang: 'hi' });
    expect(html).toContain('आपके डिवाइस');
    expect(html).toContain('Android पर FloorBeat ऐप');
    expect(html).toContain('यह डिवाइस');
    expect(html).toContain('बाकी सभी डिवाइस से साइन आउट करें');
  });
});

describe('the dashboard sidebar\'s account footer', () => {
  it('in the FloorBeat app it leads to the devices page; elsewhere (the staff console) it just says signed in', () => {
    const inApp = render(<SidebarUserFooter factoryId="inani" devicesHref="/devices" />);
    expect(inApp).toContain('href="/devices"');
    expect(inApp).toContain('Your devices');
    const console = render(<SidebarUserFooter />);
    expect(console).not.toContain('/devices');
    expect(console).toContain('Signed in');
  });
});
