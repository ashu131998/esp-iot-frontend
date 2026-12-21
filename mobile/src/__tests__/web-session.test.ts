/**
 * The web view's own session (lib/web-session.ts): it counts as signed in only at the plant the app is at, so its
 * next page after a plant switch goes through a hand-off and can never show another plant than the app's.
 */
const mockNative = { cookies: jest.fn(() => '') };
jest.mock('../../modules/floorbeat-native', () => ({ __esModule: true, default: mockNative }));
jest.mock('../lib/config', () => ({ APP_URL: 'https://dashboard.floorbeat.in' }));
const mockApi = jest.fn();
jest.mock('../lib/api', () => ({ api: (...args: unknown[]) => mockApi(...args) }));
const mockSession = { state: { status: 'in', user: { factory_id: 'surat' } } as { status: string; user?: { factory_id: string | null } } };
jest.mock('../lib/session', () => ({ session: mockSession }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { handoffUrl, webRefreshToken, webSessionPlant, webSignedIn } = require('../lib/web-session') as typeof import('../lib/web-session');

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const refreshAt = (plant: string | null) => `${b64url({ alg: 'HS256' })}.${b64url({ typ: 'refresh', role: 'admin', factory_id: plant, sub: 'u1' })}.sig`;

beforeEach(() => {
  mockSession.state = { status: 'in', user: { factory_id: 'surat' } };
  mockNative.cookies.mockReturnValue('');
  mockApi.mockReset();
});

describe('the web view’s session', () => {
  it('has none without the website’s cookie', () => {
    mockNative.cookies.mockReturnValue('fb_lang=hi; esp_csrf=x');
    expect(webRefreshToken()).toBeNull();
    expect(webSessionPlant()).toBeNull();
    expect(webSignedIn()).toBe(false);
  });

  it('is signed in at the plant the app is at', () => {
    mockNative.cookies.mockReturnValue(`fb_lang=hi; esp_refresh=${refreshAt('surat')}; esp_csrf=x`);
    expect(webSessionPlant()).toBe('surat');
    expect(webSignedIn()).toBe(true);
  });

  it('is not, once the app moved to another plant: the next page hands off there', () => {
    mockNative.cookies.mockReturnValue(`esp_refresh=${refreshAt('surat')}`);
    mockSession.state = { status: 'in', user: { factory_id: 'bhiwandi' } };
    expect(webSignedIn()).toBe(false);
  });

  it('is not when the app is signed out, at no plant, or the cookie is not a token', () => {
    mockNative.cookies.mockReturnValue(`esp_refresh=${refreshAt('surat')}`);
    mockSession.state = { status: 'out' };
    expect(webSignedIn()).toBe(false);
    mockSession.state = { status: 'in', user: { factory_id: null } };
    expect(webSignedIn()).toBe(false);
    mockSession.state = { status: 'in', user: { factory_id: 'surat' } };
    mockNative.cookies.mockReturnValue('esp_refresh=garbage');
    expect(webSignedIn()).toBe(false);
    mockNative.cookies.mockReturnValue(`esp_refresh=${refreshAt(null)}`);
    expect(webSignedIn()).toBe(false);
  });

  it('hands off at the app’s plant, to the page asked for', async () => {
    mockApi.mockResolvedValue({ url: 'https://surat.floorbeat.in/api/auth/handoff?token=pass.1' });
    await expect(handoffUrl('/overview?x=1')).resolves.toBe('https://dashboard.floorbeat.in/api/auth/handoff?token=pass.1&next=%2Foverview%3Fx%3D1');
    expect(mockApi).toHaveBeenCalledWith('/v1/auth/switch', { method: 'POST', body: { factory_id: 'surat' } });
  });
});
