/**
 * A machine's stop reasons on its own page (components/factory/stop-reasons-button.tsx), rendered with sample data (server
 * render): the button, for those who can change the factory; the sheet, each reason in a box with its bin; and that every
 * list of stops and the reason pop-up show a reason in the person's language and offer the machine's own.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { alertsQueryKeys } from '@/lib/alerts-queries';
import { reasonWords } from '@/lib/alerts-app/view';
import { LocaleProvider } from '@/lib/i18n/context';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import { makeTranslator } from '@/lib/i18n/translate';

const auth = { canWriteFactory: true };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth }));
vi.mock('@/components/ui/sheet', () => ({ Sheet: ({ title, children }: { title: string; children: ReactNode }) => <div data-sheet={title}>{children}</div> }));

const { StopReasonsButton, StopReasonsSheet } = await import('@/components/factory/stop-reasons-button');
const { GiveReasonSheet } = await import('@/components/alerts/reason-choice');

const GANGSAW = [
  'Block change', 'No block to cut', 'Blade change or tightening', 'Blade or segment broken', 'Block cracked or moved', 'Water or slurry problem',
  'Power cut', 'Electrical fault', 'Mechanical fault', 'Hydraulic fault', 'Maintenance', 'Operator break', 'Other',
];
const reason = (title: string) => ({ code: title.toLowerCase().replace(/\W+/g, '_'), title });
const client = new QueryClient();
const render = (node: ReactNode, locale: 'en' | 'hi' | 'gu' = 'en') => renderToString(
  <QueryClientProvider client={client}>
    <LocaleProvider locale={locale} messages={{ en: null, hi, gu }[locale]}>{node}</LocaleProvider>
  </QueryClientProvider>,
).replaceAll('<!-- -->', '');
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const boxes = (html: string) => [...html.matchAll(/<input[^>]* value="([^"]*)"/g)].map((m) => m[1]);
const sheet = (titles: string[], locale: 'en' | 'hi' | 'gu' = 'en') => render(
  <StopReasonsSheet factoryId="inani" machineId="saw" machine="Gangsaw 1" reasons={titles.map(reason)} onSaved={() => {}} onClose={() => {}} />, locale,
);

describe('the button', () => {
  const button = (titles: string[]) => render(<StopReasonsButton factoryId="inani" machineId="saw" machine="Gangsaw 1" reasons={titles.map(reason)} />);

  it('is there for those who can change the factory, once the server says what they are', () => {
    expect(words(button(GANGSAW))).toBe('Stop reasons');
    expect(button([])).toBe('');
    auth.canWriteFactory = false;
    try { expect(button(GANGSAW)).toBe(''); } finally { auth.canWriteFactory = true; }
  });
});

describe('the sheet', () => {
  it('each reason in a box, with its bin; one more can be added; nothing changed, nothing to save', () => {
    const html = sheet(['Block change', 'Crane busy', 'Other']);
    expect(html).toContain('data-sheet="Stop reasons for Gangsaw 1"');
    expect(boxes(html)).toEqual(['Block change', 'Crane busy', 'Other']);
    for (const name of ['Delete Block change', 'Delete Crane busy', 'Delete Other']) expect(html).toContain(`aria-label="${name}"`);
    expect(words(html)).toBe('When this machine stops, its workers pick one of these. A stop that already has a reason keeps it. Add a reason Cancel Save');
    expect(html).toMatch(/<button(?=[^>]* disabled="")[^>]*>Save<\/button>/);
  });

  it('in Hindi and Gujarati, a gangsaw\'s reasons too; somebody\'s own stays as written', () => {
    for (const locale of ['hi', 'gu'] as const) {
      const html = sheet([...GANGSAW, 'Crane busy'], locale);
      expect(boxes(html).filter((text) => /[A-Za-z]/.test(text)), locale).toEqual(['Crane busy']);
      expect(new Set(boxes(html)).size, locale).toBe(GANGSAW.length + 1);
      expect(words(html), locale).not.toMatch(/[A-Za-z]{3}/);
    }
  });
});

describe('where a stop is given its reason', () => {
  it('that machine\'s own reasons are offered, not another\'s', () => {
    client.setQueryData(alertsQueryKeys.downtimeReasons('inani'), {
      reasons: ['Material shortage', 'Block change', 'Other'].map(reason), general: ['Material shortage', 'Other'].map(reason), machines: { saw: ['Block change', 'Other'].map(reason) },
    });
    const offered = (machineId: string) => [...render(
      <GiveReasonSheet factoryId="inani" stop={{ report_id: 'r1', machine_id: machineId, machine_name: 'M' }} onClose={() => {}} />,
    ).matchAll(/role="radio"[\s\S]*?truncate">([^<]*)</g)].map((m) => m[1]);
    expect(offered('saw')).toEqual(['Block change', 'Other']);
    expect(offered('cutter')).toEqual(['Material shortage', 'Other']);
  });

  it('every reason of ours has its own words in both languages', () => {
    for (const messages of [hi, gu]) {
      const { t } = makeTranslator(messages, 'hi');
      const shown = GANGSAW.map((title) => reasonWords(title, t));
      expect(shown.filter((text) => /[A-Za-z]/.test(text))).toEqual([]);
      expect(new Set(shown).size).toBe(GANGSAW.length);
    }
  });
});
