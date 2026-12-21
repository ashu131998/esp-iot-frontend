/** The Overall page's calls (lib/overall.ts): the website's addresses, asked of the API straight. */
jest.mock('../lib/api', () => ({ api: jest.fn() }));

import { ALERTS_BY_PLANT_PATH, attendanceTodayPath, availabilityPath, stockTotalsPath } from '../lib/overall';

describe('the Overall page asks the API', () => {
  it('for a plant\'s availability over its own shift now, in ISO times', () => {
    const from = new Date('2026-12-21T00:30:00.000Z');
    const to = new Date('2026-12-21T04:05:06.789Z');
    expect(availabilityPath('inani-makrana', from, to)).toBe(
      '/v1/factories/inani-makrana/metrics/availability?from=2026-12-21T00%3A30%3A00.000Z&to=2026-12-21T04%3A05%3A06.789Z',
    );
  });

  it('for a plant\'s stock totals, its attendance today, and the person\'s alerts by plant', () => {
    expect(stockTotalsPath('demo-panipat')).toBe('/v1/factories/demo-panipat/ims/stock?limit=1');
    expect(attendanceTodayPath('inani-marbles')).toBe('/v1/factories/inani-marbles/attendance/today');
    expect(ALERTS_BY_PLANT_PATH).toBe('/v1/me/alerts/plants');
  });

  it('never lets a plant id reach past its own path', () => {
    expect(stockTotalsPath('a/../b')).toBe('/v1/factories/a%2F..%2Fb/ims/stock?limit=1');
  });
});
