/**
 * The settings of a line's machines and the saved ones a worker picks from (line-machine-config.tsx, machine-profile-manager.tsx),
 * rendered with sample data: until 31 December 2026 they were in English whatever language was chosen.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { FactoryRefsProvider } from '@/lib/factory-refs-context';
import { LocaleProvider } from '@/lib/i18n/context';
import { gu } from '@/lib/i18n/messages/gu';
import { hi } from '@/lib/i18n/messages/hi';
import type { Machine, MachineConfigProfile, MachineConfiguration } from '@/lib/types';

vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ canWriteFactory: true }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/configuration' }));
const { LineMachineConfig } = await import('@/components/factory/line-machine-config');
const { MachineProfileManager } = await import('@/components/factory/machine-profile-manager');

const machine = (machine_id: string, name: string) => ({ machine_id, factory_id: 'inani', line_id: 'line-1', name, type: '', devices: {}, target_cycle_time_sec: null, target_units_per_hour: null, voltage_v: 415 }) as Machine;
const machines = [machine('c1', 'Cutter 1'), machine('g1', 'Gangsaw 1')];
const at = '2026-12-07T04:30:00Z';
const setting: MachineConfiguration = { config_id: 'c', factory_id: 'inani', machine_id: 'c1', line_id: 'line-1', key: 'blade_speed', value: 28, unit: 'm/s', description: '', source: 'manual', created_at: at, updated_at: at };
const saved: MachineConfigProfile = { profile_id: 'p', factory_id: 'inani', machine_id: 'g1', name: '20 mm', parameters: [{ key: 'blades', value: 80, unit: '' }], created_at: at, updated_at: at };
const LANGUAGES = { en: null, hi, gu };
const words = (node: ReactNode, locale: 'en' | 'hi' | 'gu') => renderToString(
  <QueryClientProvider client={new QueryClient()}>
    <LocaleProvider locale={locale} messages={LANGUAGES[locale]}>
      <FactoryRefsProvider value={{ machines, lines: [], minDate: null, maxDate: null, shifts: [], display: {} }}>{node}</FactoryRefsProvider>
    </LocaleProvider>
  </QueryClientProvider>,
).replaceAll('<!-- -->', '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const line = (locale: 'en' | 'hi' | 'gu') => words(<LineMachineConfig factoryId="inani" machines={machines} configurations={[setting]} profiles={[saved]} />, locale);
const manager = (locale: 'en' | 'hi' | 'gu', lastAppliedAt = {}) => words(<MachineProfileManager factoryId="inani" machines={machines} profiles={[saved]} lastAppliedAt={lastAppliedAt} />, locale);
/** The English words left once what is the same in every language is out: names, settings as somebody typed them, units. */
const english = (text: string) => text.replace(/Cutter 1|Gangsaw 1|blade_speed|blades|line-1|m\/s|20 mm|\bam\b/gi, '').match(/[A-Za-z]{2,}/g) ?? [];

describe('a line\'s machine settings', () => {
  it('in English: what each machine runs with, and who put it there', () => {
    const text = line('en');
    for (const one of ['Machine settings', '+ Add a setting', 'Cutter 1 None saved yet', 'blade_speed 28 m/s Typed in', 'Gangsaw 1 1 saved', '1 setting Use this', 'No settings in use on this machine yet.']) expect(text).toContain(one);
  });

  it('nothing of it stays English in Hindi or Gujarati', () => {
    expect(english(line('hi'))).toEqual([]);
    expect(english(line('gu'))).toEqual([]);
    expect(line('hi')).toContain(hi['Typed in']);
  });
});

describe('the saved settings', () => {
  it('in English: how many each machine has, and when one was last used', () => {
    const text = manager('en', { p: at });
    for (const one of ['Saved settings', 'Cutter 1 None yet', 'No saved settings for this machine yet.', 'Gangsaw 1 1 saved', '20 mm 1 setting Last used:', 'Edit Delete']) expect(text).toContain(one);
    expect(manager('en')).toContain('Not used yet');
  });

  it('nothing of it stays English in Hindi or Gujarati', () => {
    for (const language of ['hi', 'gu'] as const) {
      expect(english(manager(language))).toEqual([]);
      expect(english(manager(language, { p: at }))).toEqual([]);
    }
  });
});
