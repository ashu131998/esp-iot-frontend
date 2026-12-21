/**
 * The first start after the update from 3.0.1: its web view's language and mockSession carry over (lib/adopt.ts).
 */
const mockCookieJar = { value: '' };
const mockNative = {
  cookies: jest.fn(() => mockCookieJar.value),
  clearCookies: jest.fn(async () => { mockCookieJar.value = ''; return true; }),
  setCookie: jest.fn(async (_url: string, cookie: string) => { mockCookieJar.value = cookie.split(';')[0]; return true; }),
};
jest.mock('../../modules/floorbeat-native', () => ({ __esModule: true, default: mockNative }));
jest.mock('../lib/config', () => ({ APP_URL: 'https://dashboard.floorbeat.in' }));
jest.mock('../lib/i18n', () => ({ webLanguageCookie: (l: string) => `fb_lang=${l}; Path=/` }));
const mockStore = new Map<string, string>();
jest.mock('../lib/storage', () => ({
  kv: { get: (k: string) => mockStore.get(k) ?? null, set: (k: string, v: string) => void mockStore.set(k, v), remove: (k: string) => void mockStore.delete(k) },
}));
const mockSession = { state: { status: 'out' } as { status: string }, signedIn: jest.fn() };
jest.mock('../lib/session', () => ({ session: mockSession }));

// Required after the test doubles exist (an import would run before them).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { adoptLanguage, adoptSession, canAdoptSession } = require('../lib/adopt') as typeof import('../lib/adopt');

const user = { user_id: 'u1', role: 'admin', factory_id: 'factory-01' };
const answer = { access_token: 'a', refresh_token: 'r', expires_in: 900, user };

beforeEach(() => {
  mockStore.clear();
  mockCookieJar.value = '';
  mockSession.state = { status: 'out' };
  jest.clearAllMocks();
});

describe('the old app’s language', () => {
  it('is taken when the app has none yet', () => {
    mockCookieJar.value = 'esp_csrf=x; fb_lang=gu; esp_refresh=old';
    adoptLanguage();
    expect(mockStore.get('fb_lang')).toBe('gu');
  });
  it('never replaces a language chosen in the app, nor takes an unknown one', () => {
    mockStore.set('fb_lang', 'hi');
    mockCookieJar.value = 'fb_lang=gu';
    adoptLanguage();
    expect(mockStore.get('fb_lang')).toBe('hi');
    mockStore.clear();
    mockCookieJar.value = 'fb_lang=fr';
    adoptLanguage();
    expect(mockStore.has('fb_lang')).toBe(false);
  });
});

describe('the old app’s session', () => {
  it('is there to carry over only when signed out here and signed in in the web view', () => {
    mockCookieJar.value = 'esp_refresh=old';
    expect(canAdoptSession()).toBe(true);
    mockSession.state = { status: 'in' };
    expect(canAdoptSession()).toBe(false);
    mockSession.state = { status: 'out' };
    mockCookieJar.value = 'fb_lang=hi';
    expect(canAdoptSession()).toBe(false);
  });

  it('is traded for the app’s own, and the web view signs in afresh (its language kept)', async () => {
    mockCookieJar.value = 'fb_lang=hi; esp_refresh=old%3Dtoken';
    const post = jest.fn(async () => ({ status: 200, data: answer }));
    await expect(adoptSession(post)).resolves.toBe(true);
    expect(post).toHaveBeenCalledWith('/v1/auth/refresh', { refresh_token: 'old=token' });
    expect(mockSession.signedIn).toHaveBeenCalledWith(answer);
    expect(mockNative.clearCookies).toHaveBeenCalled();
    expect(mockCookieJar.value).toBe('fb_lang=hi');
  });

  it('is dropped when the API refuses it (signed out, or expired)', async () => {
    mockCookieJar.value = 'esp_refresh=old';
    await expect(adoptSession(async () => ({ status: 401, data: null }))).resolves.toBe(false);
    expect(mockSession.signedIn).not.toHaveBeenCalled();
    expect(mockNative.clearCookies).toHaveBeenCalled();
  });

  it('is kept for the next start when the API cannot be reached', async () => {
    mockCookieJar.value = 'esp_refresh=old';
    await expect(adoptSession(async () => { throw new TypeError('Network request failed'); })).resolves.toBe(false);
    await expect(adoptSession(async () => ({ status: 503, data: null }))).resolves.toBe(false);
    expect(mockNative.clearCookies).not.toHaveBeenCalled();
    expect(mockCookieJar.value).toBe('esp_refresh=old');
  });
});
