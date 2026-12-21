/**
 * Every word the app's own screens show through t() / tn() has Hindi and Gujarati, on the website (src/lib/i18n/messages)
 * or the app's own (lib/app-messages.ts), with every {placeholder} kept: as the website's i18n-coverage test, for the app.
 * The app's names for apps (lib/app-look.ts APP_NAME) go through t() too.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';

import { APP_NAME } from '../lib/app-names';
import { APP_GU, APP_HI } from '../lib/app-messages';

const SRC = join(__dirname, '..');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== '__tests__') sourceFiles(path, out);
    } else if (/\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

const STRING = String.raw`'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"`;
const T_CALL = new RegExp(String.raw`(?<![A-Za-z0-9_$.])t\(\s*(?:${STRING})`, 'g');
const TN_CALL = new RegExp(String.raw`(?<![A-Za-z0-9_$.])tn\(\s*[^,]+,\s*(?:${STRING})\s*,\s*(?:${STRING})`, 'g');
const unescape = (s: string) => s.replace(/\\(['"\\])/g, '$1');

function keysIn(source: string): string[] {
  const keys: string[] = [];
  for (const m of source.matchAll(T_CALL)) keys.push(unescape(m[1] ?? m[2] ?? ''));
  for (const m of source.matchAll(TN_CALL)) keys.push(unescape(m[1] ?? m[2] ?? ''), unescape(m[3] ?? m[4] ?? ''));
  return keys.filter(Boolean);
}

const used = new Map<string, string>();
for (const file of sourceFiles(SRC)) {
  for (const key of keysIn(readFileSync(file, 'utf8'))) if (!used.has(key)) used.set(key, relative(SRC, file));
}
for (const name of Object.values(APP_NAME)) used.set(name, 'lib/app-look.ts');

const HI = { ...hi, ...APP_HI };
const GU = { ...gu, ...APP_GU };
const holes = (s: string) => [...s.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]).sort().join(',');

describe('the app’s words', () => {
  it('finds the words it checks', () => {
    expect(used.size).toBeGreaterThan(40);
  });

  it('has Hindi and Gujarati for every word, placeholders kept', () => {
    const missing: string[] = [];
    for (const [key, file] of used) {
      for (const [lang, messages] of [['hi', HI], ['gu', GU]] as const) {
        const text = messages[key];
        if (!text) missing.push(`${lang}: "${key}" (${file})`);
        else if (holes(text) !== holes(key)) missing.push(`${lang}: "${key}" loses a placeholder (${file})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('keeps the app’s own words in both languages', () => {
    expect(Object.keys(APP_HI).sort()).toEqual(Object.keys(APP_GU).sort());
  });
});
