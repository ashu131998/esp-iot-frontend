/**
 * A session ended somewhere else (lib/session-over.ts): which answers of /api/auth/me say, for certain, that
 * nobody is signed in, and that the page is loaded again for it once, never in a loop.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SESSION_OVER_KEY, SESSION_OVER_RETRY_MS, mayReloadNow, reloadForSessionOver, saysNobody } from '@/lib/session-over';

describe('saysNobody', () => {
  it('a 200 with no user: nobody, for certain', () => {
    expect(saysNobody(200, { user: null })).toBe(true);
    expect(saysNobody(200, {})).toBe(true);
  });

  it('a user, the API not answering, or anything else: not certain', () => {
    expect(saysNobody(200, { user: { user_id: 'u1' } })).toBe(false);
    expect(saysNobody(503, { user: null, unavailable: true })).toBe(false);
    expect(saysNobody(200, { user: null, unavailable: true })).toBe(false);
    expect(saysNobody(500, { user: null })).toBe(false);
    expect(saysNobody(200, null)).toBe(false);
    expect(saysNobody(200, 'nobody')).toBe(false);
  });
});

describe('mayReloadNow', () => {
  const NOW = 1_800_000_000_000;
  it('never done, or long enough ago: yes', () => {
    expect(mayReloadNow(null, NOW)).toBe(true);
    expect(mayReloadNow('', NOW)).toBe(true);
    expect(mayReloadNow('not a time', NOW)).toBe(true);
    expect(mayReloadNow(String(NOW - SESSION_OVER_RETRY_MS), NOW)).toBe(true);
  });

  it('done a moment ago: no (a browser that keeps its cookies must not loop)', () => {
    expect(mayReloadNow(String(NOW - 1), NOW)).toBe(false);
    expect(mayReloadNow(String(NOW - SESSION_OVER_RETRY_MS + 1), NOW)).toBe(false);
  });

  it('a note from the future (the clock was changed): yes', () => {
    expect(mayReloadNow(String(NOW + 60_000), NOW)).toBe(true);
  });
});

describe('reloadForSessionOver', () => {
  afterEach(() => vi.unstubAllGlobals());

  function browser(stored: string | null = null, { broken = false } = {}) {
    const notes = new Map<string, string>(stored === null ? [] : [[SESSION_OVER_KEY, stored]]);
    const reload = vi.fn();
    vi.stubGlobal('window', {
      location: { reload },
      sessionStorage: {
        getItem: (k: string) => { if (broken) throw new Error('denied'); return notes.get(k) ?? null; },
        setItem: (k: string, v: string) => { notes.set(k, v); },
      },
    });
    return { reload, notes };
  }

  it('loads the page again and notes when', () => {
    const { reload, notes } = browser();
    expect(reloadForSessionOver(5_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(notes.get(SESSION_OVER_KEY)).toBe('5000000');
  });

  it('not twice in a row', () => {
    const { reload } = browser('5000000');
    expect(reloadForSessionOver(5_000_500)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(reloadForSessionOver(5_000_000 + SESSION_OVER_RETRY_MS)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a browser that refuses to keep the note, or no browser at all: never', () => {
    const { reload } = browser(null, { broken: true });
    expect(reloadForSessionOver()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    expect(reloadForSessionOver()).toBe(false);
  });
});
