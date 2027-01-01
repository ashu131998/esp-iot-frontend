/**
 * Who did something, as the pages say it (lib/who.ts; the owner, 2026-12-31: "why my email is being shown?"): never an email
 * address, and that every page that names somebody asks this rule.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { englishTranslator, makeTranslator } from '@/lib/i18n/translate';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import { whoDid } from '@/lib/who';

const { t } = englishTranslator;

describe('who did it', () => {
  it('a name as it is; an email address is an admin, in the person\'s language; nobody is nobody', () => {
    for (const name of ['Ravi', 'Vikram Singh', 'meena', 'superadmin']) expect(whoDid(name, t)).toBe(name);
    expect(whoDid('  Ravi ', t)).toBe('Ravi');
    for (const email of ['owner@example.in', ' Owner.Name+1@Example.co.in ', 'a@b']) expect(whoDid(email, t)).toBe('Admin');
    for (const nobody of [null, undefined, '', '  ']) expect(whoDid(nobody, t)).toBeNull();
    expect(whoDid('owner@example.in', makeTranslator(hi, 'hi').t)).toBe('एडमिन');
    expect(whoDid('owner@example.in', makeTranslator(gu, 'gu').t)).toBe('એડમિન');
  });
});

describe('every page of the factory\'s app that names who did something', () => {
  const SRC = join(__dirname, '..', '..', 'components');
  /** What the server says of who did something: a name, or what they sign in with. */
  const DOER = /\b(reported_by_name|fixed_by_name|selected_by_name|created_by|raised_by|made_by|m\.author|consent\??\.by|event\.by|removed\??\.by)\b/g;
  const files = (dir: string, out: string[] = []): string[] => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      // the staff console shows our own staff whom to answer
      if (statSync(path).isDirectory()) { if (!['__tests__', 'internal', 'admin'].includes(name)) files(path, out); } else if (name.endsWith('.tsx')) out.push(path);
    }
    return out;
  };

  it('asks this rule, each time', () => {
    const past: string[] = [];
    let seen = 0;
    for (const path of files(SRC)) {
      readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        for (const m of line.matchAll(DOER)) {
          seen += 1;
          const before = line.slice(0, m.index);
          // whoDid(<something>.reported_by_name, t): the name is in its brackets
          if (!/whoDid\([\w.?]*$/.test(before)) past.push(`${relative(SRC, path)}:${i + 1} ${line.trim().slice(0, 120)}`);
        }
      });
    }
    expect(past).toEqual([]);
    expect(seen).toBeGreaterThan(10);
  });
});
