/** The board's Claim/Move window: Organisation, then its Factory (2026-12-20), rendered (server render). */
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { FactoryPicker } from '@/components/internal/factory-picker';
import type { Factory } from '@/lib/types';

const f = (factory_id: string, name: string, company: { company_id: string; name: string } | null) => ({ factory_id, name, company }) as unknown as Factory;
const FACTORIES = [
  f('inani-marbles', 'Main Plant', { company_id: 'inani-marbles', name: 'Inani Marbles' }),
  f('factory-01', 'Demo Textile Mill', { company_id: 'demo-textiles', name: 'Demo Textiles' }),
  f('demo-panipat', 'Demo Textile Mill – Panipat', { company_id: 'demo-textiles', name: 'Demo Textiles' }),
  f('unclaimed', 'unclaimed', null),
];
const render = (value: string) => renderToString(<FactoryPicker factories={FACTORIES} value={value} onChange={() => {}} skip={['unclaimed']} />).replace(/<!-- -->/g, '');

describe('the Organisation → Factory picker', () => {
  it('a new board: the organisations to choose from, no factory list until one is chosen', () => {
    const html = render('');
    expect(html).toContain('>Organisation<');
    expect(html).toContain('>Demo Textiles</option>');
    expect(html).toContain('>Inani Marbles</option>');
    expect(html).not.toContain('>Main Plant</option>');
    expect(html).not.toContain('aria-label="Factory"');
    expect(html).not.toContain('unclaimed');
  });

  it('a board moved from Inani\'s Main Plant: its organisation chosen, its factory shown under it', () => {
    const html = render('inani-marbles');
    expect(html).toMatch(/<option value="company:inani-marbles" selected="">Inani Marbles<\/option>/);
    expect(html).toContain('aria-label="Factory"');
    expect(html).toMatch(/<option value="inani-marbles" selected="">Main Plant<\/option>/);
    expect(html).not.toContain('>Demo Textile Mill</option>');   // only that organisation's factories
  });

  it('an organisation with several factories lists them all, to pick one', () => {
    const html = render('demo-panipat');
    expect(html).toContain('>Demo Textile Mill</option>');
    expect(html).toMatch(/<option value="demo-panipat" selected="">Demo Textile Mill – Panipat<\/option>/);
  });
});
