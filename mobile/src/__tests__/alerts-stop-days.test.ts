import { PICK_DAYS, pickableDays } from '../lib/stop-days';

describe('the days "Pick a day" offers', () => {
  it('starts the day before yesterday and goes back a day at a time', () => {
    expect(pickableDays('2026-03-02', 4)).toEqual(['2026-02-28', '2026-02-27', '2026-02-26', '2026-02-25']);
  });

  it('crosses a year, and offers PICK_DAYS by default', () => {
    expect(pickableDays('2026-01-01', 2)).toEqual(['2025-12-30', '2025-12-29']);
    expect(pickableDays('2026-12-21')).toHaveLength(PICK_DAYS);
    expect(pickableDays('2026-12-21', 0)).toEqual([]);
  });
});
