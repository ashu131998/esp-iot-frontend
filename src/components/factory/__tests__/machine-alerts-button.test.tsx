/**
 * The WhatsApp alerts of a machine on its own page (components/factory/machine-alerts-button.tsx), rendered with sample
 * data (server render): the button that says whether they are on, for those who can change it and where messages can go at
 * all; the sheet with the machine's own workers first, who cannot be ticked and why; Hindi and Gujarati.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { LocaleProvider } from '@/lib/i18n/context';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import type { AlertWorker, MachineAlerts } from '@/lib/machine-alerts';

const auth = { canWriteFactory: true };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth }));
vi.mock('@/components/ui/sheet', () => ({ Sheet: ({ title, children }: { title: string; children: ReactNode }) => <div data-sheet={title}>{children}</div> }));

const { MachineAlertsButton, MachineAlertsSheet } = await import('@/components/factory/machine-alerts-button');

const worker = (id: string, more: Partial<AlertWorker> = {}): AlertWorker => ({
  worker_id: id, name: id, department: null, shift: null, works_here: false, number_ok: true, chosen: false, ...more,
});
const NIGHT = { name: 'Night Shift', label: '8 pm to 8 am', by_day: false };
const alerts = (more: Partial<MachineAlerts> = {}): MachineAlerts => ({
  machine_id: 'cutter-1', machine: 'Cutter 1', available: true, on: true,
  workers: [worker('Ravi', { works_here: true, chosen: true, shift: NIGHT, department: 'Cutting' }), worker('Amit', { number_ok: false }), worker('Sita')], ...more,
});
const render = (node: ReactNode, locale: 'en' | 'hi' | 'gu' = 'en') => renderToString(
  <QueryClientProvider client={new QueryClient()}>
    <LocaleProvider locale={locale} messages={{ en: null, hi, gu }[locale]}>{node}</LocaleProvider>
  </QueryClientProvider>,
).replaceAll('<!-- -->', '');
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const button = (set: MachineAlerts | null, locale: 'en' | 'hi' | 'gu' = 'en') => render(<MachineAlertsButton factoryId="inani" alerts={set} />, locale);
const sheet = (set: MachineAlerts, locale: 'en' | 'hi' | 'gu' = 'en') => render(<MachineAlertsSheet factoryId="inani" alerts={set} onSaved={() => {}} onClose={() => {}} />, locale);
const CANNOT_SAVE = /<button(?=[^>]* disabled="")[^>]*>Save<\/button>/;
const ticks = (html: string) => [...html.matchAll(/data-alert-worker="([^"]+)"[\s\S]*?<input type="checkbox"([^>]*)>/g)].map((m) => [m[1], / checked=""/.test(m[2]) ? 'ticked' : '', / disabled=""/.test(m[2]) ? 'cannot' : ''].filter(Boolean).join(' '));

describe('the button', () => {
  it('says off, or how many workers get them', () => {
    expect(words(button(alerts({ on: false })))).toBe('WhatsApp alerts Off');
    expect(words(button(alerts()))).toBe('WhatsApp alerts 1 worker');
    expect(words(button(alerts({ workers: [worker('a', { chosen: true }), worker('b', { chosen: true })] })))).toBe('WhatsApp alerts 2 workers');
  });

  it('is not there for somebody who only reads, where nothing can be sent from, or when the server does not say', () => {
    expect(button(null)).toBe('');
    expect(button(alerts({ available: false }))).toBe('');
    auth.canWriteFactory = false;
    try { expect(button(alerts())).toBe(''); } finally { auth.canWriteFactory = true; }
  });
});

describe('the sheet', () => {
  it('on: who gets them, this machine\'s own workers first; one with no number cannot be ticked, and it says why', () => {
    const html = sheet(alerts());
    expect(html).toContain('data-sheet="WhatsApp alerts for Cutter 1"');
    expect(html).toContain('role="switch" aria-checked="true" aria-label="Send WhatsApp alerts"');
    expect(ticks(html)).toEqual(['Ravi ticked', 'Amit cannot', 'Sita']);
    expect(words(html)).toContain('Who gets them Each one gets them only during their own shift. Works on this machine Ravi Cutting Other workers Amit No mobile number WhatsApp can use Sita');
    expect(html).toContain('data-shift-sign="moon"');
    // nothing changed yet: nothing to save
    expect(html).toMatch(CANNOT_SAVE);
  });

  it('one who was ticked before their number went can still be taken off', () => {
    expect(ticks(sheet(alerts({ workers: [worker('Amit', { number_ok: false, chosen: true })] })))).toEqual(['Amit ticked']);
  });

  it('off: only the switch, and nobody listed', () => {
    const html = sheet(alerts({ on: false }));
    expect(html).toContain('aria-checked="false"');
    expect(html).not.toContain('data-alert-worker');
    expect(words(html)).toContain('When this machine stops for 2 minutes, and when it runs again. The message has a link to give the reason.');
  });

  it('on with nobody ticked cannot be saved, and says so; a factory with no workers is told where to add them', () => {
    const none = sheet(alerts({ workers: [worker('Sita')] }));
    expect(words(none)).toContain('Choose at least one worker.');
    expect(none).toMatch(CANNOT_SAVE);
    expect(words(none)).not.toContain('Other workers');                      // one kind: no heading
    const empty = words(sheet(alerts({ workers: [] })));
    expect(empty).toContain('No workers yet. Add them in the Team app first.');
    expect(empty).not.toContain('Choose at least one worker.');
  });

  it('in Hindi and Gujarati', () => {
    expect(words(button(alerts({ on: false }), 'hi'))).toBe('WhatsApp अलर्ट बंद');
    expect(words(button(alerts(), 'gu'))).toBe('WhatsApp અલર્ટ 1 કારીગર');
    for (const locale of ['hi', 'gu'] as const) expect(words(sheet(alerts(), locale))).not.toMatch(/Send|Who gets|Other workers|Save|Cancel|Each one/);
  });
});
