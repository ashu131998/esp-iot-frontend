import { describe, expect, it } from 'vitest';

import { HOME_REFRESH_MS, runningLine, stockLine, teamLine, tileGrid } from '@/components/dashboard-app/home-screen';

/** The FloorBeat app's home screen: the live line under each tile (components/dashboard-app/home-screen.tsx). */
describe('the home screen tiles\' lines', () => {
  it('the dashboard tile: how many machines run now, of all of them', () => {
    expect(runningLine([{ status: 'up' }, { status: 'down' }, { status: 'estimated' }, { status: 'unknown' }])).toEqual({ running: 2, total: 4 });
    expect(runningLine([{ status: 'off' }, { status: 'no_signal' }])).toEqual({ running: 0, total: 2 });
    // a factory with no machines yet, and the answer not in yet
    expect(runningLine([])).toEqual({ running: 0, total: 0 });
    expect(runningLine(undefined)).toBeNull();
  });

  it('the stock tile: each unit\'s quantity in stock, units never added together', () => {
    expect(stockLine([{ unit: 'm', qty: 1240 }, { unit: 'pcs', qty: 36 }], 'en')).toBe('1,240 m · 36 pcs');
    expect(stockLine([{ unit: 'm', qty: 12.5 }], 'en')).toBe('12.5 m');
    expect(stockLine([{ unit: 'kg', qty: 125000 }], 'hi')).toBe('1,25,000 kg');   // Indian grouping
  });

  it('the stock tile says nothing in stock when nothing is counted', () => {
    expect(stockLine([], 'en')).toBeNull();
    expect(stockLine(undefined, 'en')).toBeNull();
    expect(stockLine([{ unit: 'm', qty: null }, { unit: 'pcs', qty: 0 }], 'en')).toBeNull();   // not counted, or none left
    expect(stockLine([{ unit: 'm', qty: null }, { unit: 'pcs', qty: 4 }], 'en')).toBe('4 pcs');
  });

  it('the lines are asked for again every minute while the home screen shows', () => {
    expect(HOME_REFRESH_MS).toBe(60_000);
  });
});

describe('the Team tile and the grid of four', () => {
  const counts = (total: number, inside: number) => ({ total, in: inside, left: 0, not_come: 0, exit_missing: 0 });

  it('who is in now, of those who can punch; nothing until the answer is here', () => {
    expect(teamLine({ counts: counts(50, 42), terminals: [] })).toEqual({ kind: 'in', in: 42, total: 50 });
    expect(teamLine(undefined)).toBeNull();
  });

  it('nobody to count: no terminal yet, or nobody registered yet', () => {
    expect(teamLine({ counts: counts(0, 0), terminals: [] })).toEqual({ kind: 'no_terminal' });
    expect(teamLine({ counts: counts(0, 0), terminals: [{} as never] })).toEqual({ kind: 'nobody' });
  });

  it('two tiles side by side, three in a row, four two by two and then in one row', () => {
    expect(tileGrid(2)).toBe('md:grid-cols-2');
    expect(tileGrid(3)).toBe('md:grid-cols-3');
    expect(tileGrid(4)).toBe('md:grid-cols-2 xl:grid-cols-4');
  });
});
