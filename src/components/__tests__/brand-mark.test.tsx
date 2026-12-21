/**
 * FloorBeat's mark is the dark blue one everywhere (the owner, 2026-12-21: "use blue background icon everywhere, forgot
 * orange icon"): the mark in the pages, the browser's icons, the apple icons, the Alerts app's icons and the website's
 * are the FloorBeat app's own drawing; the orange square is gone.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DashboardAppMark } from '@/components/dashboard-app/app-mark';
import { BrandMark } from '@/components/layout/brand-mark';

const ROOT = join(__dirname, '..', '..', '..');
const file = (p: string) => readFileSync(join(ROOT, p));

describe('the mark everywhere is the dark blue one', () => {
  it('the mark in the pages: the app icon\'s drawing, the same as the app\'s own mark', () => {
    const html = renderToString(<BrandMark />);
    expect(html).toContain('fill="#0f172a"');
    expect(html).toContain('stroke="#f5561e"');      // the pulse: the brand's orange
    expect(html).not.toContain('fill="#f5561e"');    // never the orange square
    expect(html).toBe(renderToString(<DashboardAppMark />));
  });

  it('the browser\'s icons (the app\'s and the website\'s): the dark blue mark', () => {
    for (const svg of ['src/app/icon.svg', 'marketing/public/favicon.svg']) {
      const text = file(svg).toString('utf8');
      expect(text, svg).toContain('fill="#0f172a"');
      expect(text, svg).not.toContain('fill="#f5561e"');
    }
    expect(file('marketing/public/favicon.ico').equals(file('src/app/favicon.ico'))).toBe(true);
  });

  it('the apple icons and the Alerts app\'s icons are the FloorBeat app\'s own pictures', () => {
    const same: Array<[string, string]> = [
      ['public/apple-touch-icon.png', 'public/dashboard-apple-icon.png'],
      ['src/app/alerts-app/apple-icon.png', 'public/dashboard-apple-icon.png'],
      ['marketing/public/apple-touch-icon.png', 'public/dashboard-apple-icon.png'],
      ['public/alerts-icon-192.png', 'public/dashboard-icon-192.png'],
      ['public/alerts-icon-512.png', 'public/dashboard-icon-512.png'],
      ['public/alerts-icon-maskable-512.png', 'public/dashboard-icon-maskable-512.png'],
    ];
    for (const [icon, navy] of same) expect(file(icon).equals(file(navy)), icon).toBe(true);
  });
});
