import { describe, expect, it } from 'vitest';

import { HOME_REFRESH_MS, tileGrid } from '@/components/dashboard-app/home-screen';

/**
 * The FloorBeat app's home screen (components/dashboard-app/home-screen.tsx). Its cards carry an icon and a name only
 * (the owner, 2026-12-20: "no need to show any information on the cards, except number of alerts on bell icon").
 */
describe('the home screen', () => {
  it('the bell\'s unread count is asked for again every minute while the home screen shows', () => {
    expect(HOME_REFRESH_MS).toBe(60_000);
  });

  it('two tiles side by side, three in a row, four two by two and then in one row', () => {
    expect(tileGrid(2)).toBe('md:grid-cols-2');
    expect(tileGrid(3)).toBe('md:grid-cols-3');
    expect(tileGrid(4)).toBe('md:grid-cols-2 xl:grid-cols-4');
  });
});
