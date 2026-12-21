/**
 * Moving the app to another plant of the company (lib/plant-switch.ts): the pass, its trade, the new session, the old
 * one signed out with its own token, the web view reset; nothing changed when the move fails.
 */
jest.mock('../../modules/floorbeat-native', () => ({ __esModule: true, default: {} }));
jest.mock('../lib/api', () => ({ api: jest.fn(), postOpen: jest.fn(), USER_AGENT: 'FloorBeat/test (Android)' }));
jest.mock('../lib/session', () => ({ session: {} }));
jest.mock('../lib/i18n', () => ({ chosenLocale: () => null, webLanguageCookie: () => '' }));

import { AlertsApiError } from '@/lib/alerts-app/api-error';

import { movePlant, passToken, type SwitchDeps } from '../lib/plant-switch';

const NEW = { access_token: 'a-new', refresh_token: 'r-new', expires_in: 900, user: { factory_id: 'makrana' } };

function deps(over: Partial<SwitchDeps> = {}) {
  const calls: string[] = [];
  const d: SwitchDeps = {
    sessionPlant: () => 'kishangarh',
    accessToken: async () => { calls.push('access'); return 'a-old'; },
    refreshToken: () => 'r-old',
    askPass: async (plant) => { calls.push(`switch ${plant}`); return { url: 'https://makrana.floorbeat.in/api/auth/handoff?token=pass%2E1' }; },
    tradePass: async (token) => { calls.push(`handoff ${token}`); return { status: 200, data: NEW }; },
    signedIn: (answer) => { calls.push(`signed in ${answer.refresh_token}`); },
    signOut: async (access, refresh) => { calls.push(`sign out ${access} ${refresh}`); },
    resetWebView: async () => { calls.push('web view reset'); },
    ...over,
  };
  return { d, calls };
}

describe('the pass in the switch answer', () => {
  it('is read from its url, decoded', () => {
    expect(passToken('https://x.floorbeat.in/api/auth/handoff?token=abc.def')).toBe('abc.def');
    expect(passToken('/api/auth/handoff?next=%2F&token=a%2Bb')).toBe('a+b');
    expect(passToken('https://x.floorbeat.in/api/auth/handoff')).toBeNull();
    expect(passToken(undefined)).toBeNull();
    expect(passToken('?token=%E0%A4')).toBeNull();
  });
});

describe('moving to another plant', () => {
  it('trades a pass for a session there, then signs the old one out with its own token, then resets the web view', async () => {
    const { d, calls } = deps();
    await movePlant('makrana', d);
    expect(calls).toEqual([
      'access',
      'switch makrana',
      'handoff pass.1',
      'signed in r-new',
      'sign out a-old r-old',
      'web view reset',
    ]);
  });

  it('does nothing for the plant the session is at', async () => {
    const { d, calls } = deps();
    await movePlant('kishangarh', d);
    expect(calls).toEqual([]);
  });

  it('keeps the session as it was when the pass is refused or cannot be traded', async () => {
    const refusedPass = deps({ askPass: async () => { throw new AlertsApiError('You do not have access to this factory', 403); } });
    await expect(movePlant('makrana', refusedPass.d)).rejects.toThrow('You do not have access to this factory');
    expect(refusedPass.calls.some((c) => c.startsWith('signed in') || c.startsWith('sign out'))).toBe(false);

    const noPass = deps({ askPass: async () => ({ url: 'https://makrana.floorbeat.in/' }) });
    await expect(movePlant('makrana', noPass.d)).rejects.toBeInstanceOf(AlertsApiError);

    const used = deps({ tradePass: async () => ({ status: 401, data: { error: 'This link has been used: switch again' } }) });
    await expect(movePlant('makrana', used.d)).rejects.toMatchObject({ status: 401, message: 'This link has been used: switch again' });
    expect(used.calls.some((c) => c.startsWith('signed in') || c.startsWith('sign out') || c === 'web view reset')).toBe(false);

    const malformed = deps({ tradePass: async () => ({ status: 200, data: { ok: true } }) });
    await expect(movePlant('makrana', malformed.d)).rejects.toBeInstanceOf(AlertsApiError);
  });

  it('stands at the new plant even when the old session cannot be signed out or the web view reset', async () => {
    const { d, calls } = deps({
      signOut: async () => { throw new TypeError('Network request failed'); },
      resetWebView: async () => { throw new Error('no web view'); },
    });
    await expect(movePlant('makrana', d)).resolves.toBeUndefined();
    expect(calls).toContain('signed in r-new');
  });

  it('signs nothing out without the old session\'s tokens', async () => {
    const { d, calls } = deps({ refreshToken: () => null });
    await movePlant('makrana', d);
    expect(calls.some((c) => c.startsWith('sign out'))).toBe(false);
    expect(calls).toContain('web view reset');
  });
});
