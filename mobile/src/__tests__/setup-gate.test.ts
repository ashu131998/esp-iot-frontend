/** The first start after signing in (lib/setup.ts): notifications first, then the battery set-up once, then the app. */
import { BATTERY_DONE_KEY, batterySettingsCall, setupStep } from '../lib/setup';

const hello = (over: Partial<{ notifications: 'on' | 'off' | 'blocked'; push: boolean; unrestricted: boolean; autostart: boolean; maker: string }> = {}) => ({
  version: '4.0.0', notifications: 'on' as const, push: true, maker: 'xiaomi', unrestricted: false, autostart: true, android: 34, ...over,
});

describe('the first start', () => {
  it('asks for notifications until the phone rings', () => {
    expect(setupStep(hello({ notifications: 'off' }), false)).toBe('turn-on');
    expect(setupStep(hello({ notifications: 'off' }), true)).toBe('turn-on');
    expect(setupStep(hello({ notifications: 'blocked' }), true)).toBe('blocked');
  });

  it('then the battery set-up, once, where the phone needs it', () => {
    expect(setupStep(hello(), false)).toBe('battery');
    expect(setupStep(hello(), true)).toBe('app');
    expect(setupStep(hello({ unrestricted: true, autostart: false }), false)).toBe('app');   // nothing to do
    expect(setupStep(hello({ unrestricted: true, autostart: true }), false)).toBe('battery'); // the maker's own switch
  });

  it('never holds the app back when the phone cannot be pushed or does not answer', () => {
    expect(setupStep(hello({ push: false, unrestricted: true, autostart: false }), false)).toBe('app');
    expect(setupStep(hello({ push: false }), false)).toBe('battery');   // the website's BatteryFirst follows 'server-off' too
    expect(setupStep(null, false)).toBe('app');
  });

  it('opens the maker\'s own screen when there is one, and remembers the set-up under the website\'s key', () => {
    expect(batterySettingsCall(hello())).toBe('openAutostartSettings');
    expect(batterySettingsCall(hello({ autostart: false }))).toBe('openBatterySettings');
    expect(BATTERY_DONE_KEY).toBe('fb-alerts-battery-done');
  });
});
