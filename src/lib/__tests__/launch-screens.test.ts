/**
 * The FloorBeat app's launch screens on iPhones and iPads (lib/launch-screens.ts; the owner, 2026-12-21: "instead i
 * want to see whitescreen with logo"): every picture is there at its screen's own pixels, each screen asks for its own
 * (portrait, and iPads also landscape), the owner's iPhone among them; and the app's page head gives them to iPhones and
 * iPads only, at the app's address.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { LAUNCH_SCREENS } from '@/lib/launch-screens';

const PUBLIC = join(__dirname, '..', '..', '..', 'public');

/** A PNG's width and height, from its header. */
function pngSize(file: string): [number, number] {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

const MEDIA = /^screen and \(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\) and \(orientation: (portrait|landscape)\)$/;

describe('the launch screens', () => {
  it('each picture is there, at its screen\'s own pixels, held the way its media query says', () => {
    for (const { url, media } of LAUNCH_SCREENS) {
      const m = MEDIA.exec(media);
      expect(m, media).not.toBeNull();
      const [, w, h, ratio, orientation] = m!;
      const [pw, ph] = pngSize(join(PUBLIC, url));
      const [cw, ch] = orientation === 'portrait' ? [Number(w), Number(h)] : [Number(h), Number(w)];
      expect([pw, ph], url).toEqual([cw * Number(ratio), ch * Number(ratio)]);
      expect(url).toBe(`/launch/launch-${pw}x${ph}.png`);
    }
  });

  it('one picture per screen and way of holding it; none left over in public/launch', () => {
    const medias = LAUNCH_SCREENS.map((s) => s.media);
    expect(new Set(medias).size).toBe(medias.length);
    const files = readdirSync(join(PUBLIC, 'launch')).sort();
    expect(files).toEqual(LAUNCH_SCREENS.map((s) => s.url.replace('/launch/', '')).sort());
  });

  it('today\'s iPhones are covered, the owner\'s (402 x 874, 3x) among them; iPads both ways', () => {
    for (const [w, h, r] of [[402, 874, 3], [440, 956, 3], [393, 852, 3], [430, 932, 3], [390, 844, 3], [375, 667, 2]]) {
      expect(LAUNCH_SCREENS.some((s) => s.media.includes(`(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`)), `${w}x${h}@${r}`).toBe(true);
    }
    const pad = LAUNCH_SCREENS.filter((s) => s.media.includes('(device-width: 820px) and (device-height: 1180px)'));
    expect(pad.map((s) => /orientation: (\w+)/.exec(s.media)![1]).sort()).toEqual(['landscape', 'portrait']);
  });
});

const request = vi.hoisted(() => ({ host: 'dashboard.floorbeat.in', userAgent: '' }));
vi.mock('server-only', () => ({}));
vi.mock('@/app/globals.css', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: request.host, 'user-agent': request.userAgent }), cookies: async () => ({ get: () => undefined }) }));
vi.mock('next/font/google', () => ({ Geist: () => ({ variable: 'font-sans' }), Geist_Mono: () => ({ variable: 'font-mono' }) }));
vi.mock('@/lib/server/session-user', () => ({ sessionUser: async () => null }));
vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'en', getMessages: async () => null }));

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36';

describe('the app\'s page head', () => {
  const before = process.env.FACTORY_HOST_SUFFIX;
  afterEach(() => { process.env.FACTORY_HOST_SUFFIX = before; request.host = 'dashboard.floorbeat.in'; request.userAgent = ''; });

  it('an iPhone at the app\'s address: the launch screens with the Home Screen settings', async () => {
    process.env.FACTORY_HOST_SUFFIX = 'floorbeat.in';
    request.userAgent = IPHONE;
    const { generateMetadata } = await import('@/app/layout');
    const meta = await generateMetadata();
    expect(meta.appleWebApp).toMatchObject({ capable: true, startupImage: LAUNCH_SCREENS });
  }, 30_000);   // the root layout is loaded here: on a busy computer that takes longer than a test's usual 5 s

  it('Android (it has the APK), and any other address: no launch screens', async () => {
    process.env.FACTORY_HOST_SUFFIX = 'floorbeat.in';
    const { generateMetadata } = await import('@/app/layout');
    request.userAgent = ANDROID;
    const android = await generateMetadata();
    expect(android.appleWebApp).toMatchObject({ capable: true });
    expect((android.appleWebApp as { startupImage?: unknown }).startupImage).toBeUndefined();
    request.userAgent = IPHONE;
    request.host = 'factory-01.floorbeat.in';
    const factory = await generateMetadata();
    expect(factory.appleWebApp).toBeUndefined();
  });
});
