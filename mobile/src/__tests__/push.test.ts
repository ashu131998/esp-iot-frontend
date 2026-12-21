import { needsRegistering } from '../lib/push';

jest.mock('../../modules/floorbeat-native', () => ({ __esModule: true, default: {} }));
jest.mock('../lib/api', () => ({ api: jest.fn() }));
jest.mock('../lib/i18n', () => ({ chosenLocale: () => 'en' }));
jest.mock('../lib/session', () => ({ session: { state: { status: 'out' } } }));
jest.mock('../lib/storage', () => ({ kv: { getJSON: () => null, setJSON: () => undefined, remove: () => undefined } }));
jest.mock('../lib/config', () => ({ APP_VERSION: '4.0.0' }));

describe('needsRegistering: when the server is told this phone’s push id', () => {
  const last = { fid: 'f1', user: 'u1', locale: 'en', at: 1_000_000 };
  it('tells a first id, a new id, another person or another language at once', () => {
    expect(needsRegistering(null, { fid: 'f1', user: 'u1', locale: 'en' }, 1_000_001)).toBe(true);
    expect(needsRegistering(last, { fid: 'f2', user: 'u1', locale: 'en' }, 1_000_001)).toBe(true);
    expect(needsRegistering(last, { fid: 'f1', user: 'u2', locale: 'en' }, 1_000_001)).toBe(true);
    expect(needsRegistering(last, { fid: 'f1', user: 'u1', locale: 'hi' }, 1_000_001)).toBe(true);
  });
  it('does not tell the same id again within the hour (Firebase announces it on every ask)', () => {
    expect(needsRegistering(last, { fid: 'f1', user: 'u1', locale: 'en' }, 1_000_000 + 3_599_999)).toBe(false);
    expect(needsRegistering(last, { fid: 'f1', user: 'u1', locale: 'en' }, 1_000_000 + 3_600_000)).toBe(true);
  });
  it('never tells an empty id', () => {
    expect(needsRegistering(null, { fid: '', user: 'u1', locale: 'en' }, 0)).toBe(false);
  });
});
