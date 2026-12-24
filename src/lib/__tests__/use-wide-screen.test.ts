/**
 * The screen's two questions (lib/use-wide-screen.ts): a phone held upright or wider (sm), a computer's screen or
 * not (lg). React is told when the answer changes, and stops being told when it lets go.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COMPUTER_SCREEN, WIDE_SCREEN, screenQuery } from '@/lib/use-wide-screen';

/** A window whose screen is `width` px wide: its media queries answer from that, and keep who listens. */
function windowOf(width: number) {
  const listening = new Map<string, Set<() => void>>();
  const matchMedia = (media: string) => ({
    matches: width >= Number(/min-width: (\d+)px/.exec(media)?.[1] ?? Infinity),
    addEventListener: (_: 'change', fn: () => void) => { listening.set(media, (listening.get(media) ?? new Set()).add(fn)); },
    removeEventListener: (_: 'change', fn: () => void) => { listening.get(media)?.delete(fn); },
  });
  vi.stubGlobal('window', { matchMedia });
  return listening;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('screenQuery', () => {
  it('a computer\'s screen from 1024 px (where an app\'s sidebar shows), a wide one from 640 px', () => {
    expect(COMPUTER_SCREEN).toBe('(min-width: 1024px)');
    expect(WIDE_SCREEN).toBe('(min-width: 640px)');
    for (const [width, computer, wide] of [[390, false, false], [800, false, true], [1023, false, true], [1024, true, true], [1440, true, true]] as const) {
      windowOf(width);
      expect(screenQuery(COMPUTER_SCREEN).matches(), `${width} px`).toBe(computer);
      expect(screenQuery(WIDE_SCREEN).matches(), `${width} px`).toBe(wide);
    }
  });

  it('React is told when the screen changes, on the right question, and stops being told when it lets go', () => {
    const listening = windowOf(1440);
    const onChange = () => {};
    const stop = screenQuery(COMPUTER_SCREEN).subscribe(onChange);
    expect([...(listening.get(COMPUTER_SCREEN) ?? [])]).toEqual([onChange]);
    expect(listening.get(WIDE_SCREEN)).toBeUndefined();
    stop();
    expect(listening.get(COMPUTER_SCREEN)?.size).toBe(0);
  });
});
