import { describe, expect, it } from 'vitest';

import { factoryOnPick, organisationOf, organisationsOf } from '@/lib/organisations';

/** The staff console's Organisation → Factory picker (2026-12-20): lib/organisations.ts. */
const INANI = { company_id: 'inani-marbles', name: 'Inani Marbles' };
const DEMO = { company_id: 'demo-textiles', name: 'Demo Textiles' };
const FACTORIES = [
  { factory_id: 'demo-panipat', name: 'Demo Textile Mill – Panipat', company: DEMO },
  { factory_id: 'inani-marbles', name: 'Main Plant', company: INANI },
  { factory_id: 'factory-01', name: 'Demo Textile Mill', company: DEMO },
  { factory_id: 'factory-pune-01', name: 'Pune Assembly Plant', company: null },
  { factory_id: 'factory-a', name: null },
  { factory_id: 'unclaimed', name: null },
];

describe('organisations and their factories', () => {
  it('a company is an organisation with its factories; a factory under none is an organisation of its own; by name', () => {
    const orgs = organisationsOf(FACTORIES, ['unclaimed']);
    expect(orgs.map((o) => [o.key, o.name, o.factories.map((f) => f.name)])).toEqual([
      ['company:demo-textiles', 'Demo Textiles', ['Demo Textile Mill', 'Demo Textile Mill – Panipat']],
      ['factory:factory-a', 'factory-a', ['factory-a']],   // no name: its id
      ['company:inani-marbles', 'Inani Marbles', ['Main Plant']],
      ['factory:factory-pune-01', 'Pune Assembly Plant', ['Pune Assembly Plant']],
    ]);
  });

  it('a place never offered (the boards\' "unclaimed") is left out', () => {
    expect(organisationsOf(FACTORIES, ['unclaimed']).flatMap((o) => o.factories.map((f) => f.factory_id))).not.toContain('unclaimed');
  });

  it('a factory\'s organisation: Inani\'s Main Plant is under Inani Marbles; none for an unknown or empty one', () => {
    const orgs = organisationsOf(FACTORIES);
    expect(organisationOf(orgs, 'inani-marbles')).toBe('company:inani-marbles');
    expect(organisationOf(orgs, 'factory-pune-01')).toBe('factory:factory-pune-01');
    expect(organisationOf(orgs, 'gone')).toBe('');
    expect(organisationOf(orgs, '')).toBe('');
    expect(organisationOf(orgs, null)).toBe('');
  });

  it('an organisation with one factory picks it at once; one with several waits for the choice', () => {
    const orgs = organisationsOf(FACTORIES);
    expect(factoryOnPick(orgs.find((o) => o.key === 'company:inani-marbles'))).toBe('inani-marbles');
    expect(factoryOnPick(orgs.find((o) => o.key === 'company:demo-textiles'))).toBe('');
    expect(factoryOnPick(undefined)).toBe('');
  });
});
