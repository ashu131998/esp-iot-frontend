import { describe, expect, it } from 'vitest';

import { homeTitle, overallHref, plantCardsApp, plantTitle, plantsHref } from '@/lib/dashboard-app';
import { handoffHref } from '@/lib/plant-switch';
import {
  OVERALL_REFRESH_MS, companyNameOf, headingFactory, isMultiPlant, overallFigures, plantFigures, plantName, plantsWithApp, sumByUnit, telHref, unionTiles,
  type Plant,
} from '@/lib/plants';
import { DEFAULT_SHIFTS } from '@/lib/shifts';

/** A client with several plants (the owner, 2026-12-20): lib/plants.ts. */
const KISHANGARH: Plant = { factory_id: 'inani-kishangarh', name: 'Kishangarh' };
const MAKRANA: Plant = { factory_id: 'inani-makrana', name: 'Makrana' };
const BOTH = [KISHANGARH, MAKRANA];

describe('plants to choose between', () => {
  it('two or more: a company\'s admin; one (or none yet): nothing changes anywhere', () => {
    expect(isMultiPlant(BOTH)).toBe(true);
    expect(isMultiPlant([KISHANGARH])).toBe(false);
    expect(isMultiPlant([])).toBe(false);
    expect(isMultiPlant(undefined)).toBe(false);
  });

  it('a plant by its name; an unknown id never shows', () => {
    expect(plantName(BOTH, 'inani-makrana')).toBe('Makrana');
    expect(plantName(BOTH, 'other')).toBe('');
    expect(plantName(BOTH, null)).toBe('');
  });
});

describe('calling a worker', () => {
  it('a number becomes a link that calls it: digits, with the + kept', () => {
    expect(telHref('+91 98765 43210')).toBe('tel:+919876543210');
    expect(telHref('098765-43210')).toBe('tel:09876543210');
    expect(telHref(' (0141) 234 5678 ')).toBe('tel:01412345678');
  });

  it('no number, or too few digits to be one: nothing to call', () => {
    expect(telHref(null)).toBeNull();
    expect(telHref('')).toBeNull();
    expect(telHref('n/a')).toBeNull();
    expect(telHref('12345')).toBeNull();
  });
});

describe('the home screen of several plants', () => {
  it('an app on at any plant has its tile, in the usual order', () => {
    expect(unionTiles([['alerts', 'dashboard'], ['dashboard', 'attendance'], ['stock', 'dashboard']])).toEqual(['alerts', 'dashboard', 'stock', 'attendance']);
    expect(unionTiles([['dashboard']])).toEqual(['dashboard']);
  });
});

describe('the Overall page\'s figures', () => {
  const m = (status: string, availability_percent: number | null) => ({ status, availability_percent });

  it('a plant: running, stopped and silent machines now, and this shift\'s availability as its dashboard has it', () => {
    expect(plantFigures([m('up', 90), m('down', 40), m('unknown', null), m('estimated', 80)])).toEqual({
      running: 2, stopped: 1, noSignal: 1, total: 4, availability: 70,
    });
    expect(plantFigures([])).toEqual({ running: 0, stopped: 0, noSignal: 0, total: 0, availability: null });
    expect(plantFigures(undefined)).toBeNull();
  });

  it('every plant: machines added up, availability by the same rule over every machine (never a mean of means)', () => {
    const big = [m('up', 90), m('up', 90), m('up', 90)];   // a plant of three at 90 %
    const small = [m('down', 30)];                        // a plant of one at 30 %
    expect(overallFigures([big, small])).toEqual({ running: 3, stopped: 1, noSignal: 0, total: 4, availability: 75 });
    // the mean of the two plants' means would be 60: not what is shown
  });

  it('no total until every plant has answered', () => {
    expect(overallFigures([[m('up', 90)], undefined])).toBeNull();
    expect(overallFigures([])).toBeNull();
  });
});

describe('the pages after each app\'s tile (2026-12-20: "new pages: just coming aftr the 4 apps")', () => {
  it('each app has its page of plant cards and its Overall page', () => {
    expect(plantsHref('dashboard')).toBe('/plants/dashboard');
    expect(plantsHref('attendance')).toBe('/plants/attendance');
    expect(overallHref('stock')).toBe('/overall/stock');
    expect(overallHref('alerts')).toBe('/overall/alerts');
  });

  it('only the four apps have them', () => {
    for (const app of ['alerts', 'dashboard', 'stock', 'attendance']) expect(plantCardsApp(app)).toBe(app);
    expect(plantCardsApp('team')).toBeNull();
    expect(plantCardsApp('')).toBeNull();
    expect(plantCardsApp(undefined)).toBeNull();
  });

  it('another plant opens by a one-time pass traded here, landing on the app that was asked for', () => {
    expect(handoffHref('https://inani-makrana.floorbeat.in/api/auth/handoff?token=abc.def%2B1', '/attendance'))
      .toBe('/api/auth/handoff?token=abc.def%2B1&next=%2Fattendance');
    expect(handoffHref('/api/auth/handoff?token=t1', '/ims/stock')).toBe('/api/auth/handoff?token=t1&next=%2Fims%2Fstock');
  });
});

describe('the Stock\'s Overall figures', () => {
  it('the same unit is added up across plants; units are never added to each other; nothing counted is left out', () => {
    expect(sumByUnit([
      [{ unit: 'm', qty: 1200 }, { unit: 'pcs', qty: 30 }],
      [{ unit: 'm', qty: 40 }, { unit: 'kg', qty: null }, { unit: 'pcs', qty: 0 }],
    ])).toEqual([{ unit: 'm', qty: 1240 }, { unit: 'pcs', qty: 30 }]);
    expect(sumByUnit([[], []])).toEqual([]);
  });
});

describe('a plant\'s heading (2026-12-20: "Inani marbels - Main plant ... do string concatenation")', () => {
  const INANI = { name: 'Inani Marbles' };

  it('the organisation, then the plant', () => {
    expect(plantTitle({ name: 'Main Plant', company: INANI }, 'inani-marbles')).toBe('Inani Marbles - Main Plant');
  });

  it('a factory under no organisation, or one named after its organisation: its own name, never twice', () => {
    expect(plantTitle({ name: 'Shree Mills', company: null }, 'shree-mills')).toBe('Shree Mills');
    expect(plantTitle({ name: 'Inani Marbles', company: INANI }, 'inani-marbles')).toBe('Inani Marbles');
    expect(plantTitle({ name: 'Inani Marbles - Main Plant', company: INANI }, 'inani-marbles')).toBe('Inani Marbles - Main Plant');
    expect(plantTitle({ name: null, company: INANI }, 'inani-marbles')).toBe('Inani Marbles - inani-marbles');
  });

  it('the home screen: the organisation alone, with one plant or several; our staff see which plant', () => {
    // the main page: the organisation alone, with several plants or one (the owner, 2026-12-21)
    expect(homeTitle({ name: 'Demo Textile Mill', company: { name: 'Demo Textiles' } }, 'factory-01')).toBe('Demo Textiles');
    expect(homeTitle({ name: 'Main Plant', company: INANI }, 'inani-marbles')).toBe('Inani Marbles');
    expect(homeTitle({ name: 'Main Plant', company: { name: '  Inani Marbles ' } }, 'inani-marbles')).toBe('Inani Marbles');
    // no organisation: the factory's own name
    expect(homeTitle({ name: 'Shree Mills', company: null }, 'shree-mills')).toBe('Shree Mills');
    expect(homeTitle({ name: 'Shree Mills', company: { name: ' ' } }, 'shree-mills')).toBe('Shree Mills');
    // our staff, who opened one plant among many: which plant it is
    expect(homeTitle({ name: 'Main Plant', company: INANI }, 'inani-marbles', { staff: true })).toBe('Inani Marbles - Main Plant');
  });
});

describe('an app\'s plants, for its cards and its Overall page (the website\'s server and the phone app alike)', () => {
  const NIGHT = [{ shift_id: 'N', name: 'Night Shift', start_hour: 20, end_hour: 8, duration_hours: 12, label: '20:00 – 08:00' }];
  const STOCK_ON = { display: { ims: true, alerts_app: true }, shifts: NIGHT };
  const STOCK_OFF = { display: { ims: false, alerts_app: true }, shifts: [] };

  it('only the plants that have the app, each with its own shifts (the defaults without any)', () => {
    expect(plantsWithApp(BOTH, [STOCK_ON, STOCK_OFF], 'stock')).toEqual([{ ...KISHANGARH, shifts: NIGHT }]);
    expect(plantsWithApp(BOTH, [STOCK_ON, STOCK_OFF], 'alerts')).toEqual([{ ...KISHANGARH, shifts: NIGHT }, { ...MAKRANA, shifts: DEFAULT_SHIFTS }]);
    expect(plantsWithApp(BOTH, [STOCK_ON, STOCK_OFF], 'dashboard').map((p) => p.factory_id)).toEqual(['inani-kishangarh', 'inani-makrana']);
  });

  it('a plant whose factory did not answer is left out', () => {
    expect(plantsWithApp(BOTH, [null, STOCK_OFF], 'dashboard').map((p) => p.factory_id)).toEqual(['inani-makrana']);
    expect(plantsWithApp(BOTH, [], 'dashboard')).toEqual([]);
  });

  it('headed by the plant the session is at, else the first that answered; by its company\'s name', () => {
    const a = { factory_id: 'inani-kishangarh', name: 'Kishangarh', company: { name: 'Inani Marbles' } };
    const b = { factory_id: 'inani-makrana', name: 'Makrana', company: { name: 'Inani Marbles' } };
    expect(headingFactory(BOTH, [a, b], 'inani-makrana')).toBe(b);
    expect(headingFactory(BOTH, [a, null], 'inani-makrana')).toBe(a);
    expect(headingFactory(BOTH, [a, b], 'elsewhere')).toBe(a);
    expect(headingFactory(BOTH, [null, null], 'inani-makrana')).toBeNull();
    expect(companyNameOf(b)).toBe('Inani Marbles');
    expect(companyNameOf({ name: 'Shree Mills', company: null })).toBe('Shree Mills');
    expect(companyNameOf(null)).toBe('');
  });

  it('asks again for the Overall figures every minute', () => {
    expect(OVERALL_REFRESH_MS).toBe(60_000);
  });
});
