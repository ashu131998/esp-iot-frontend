/**
 * The first-start steps after signing in, for a person with the Alerts app (as the website's NotificationsGate does
 * inside the installed app, then its BatteryFirst): the app opens once the phone rings. Notifications first (on only
 * when allowed and the app can be pushed: src/lib/alerts-app/push.ts nativePushState, notificationsStep), then, once,
 * the phone maker's battery set-up (src/lib/alerts-app/native.ts batteryStepNeeded). Pure: __tests__/setup-gate.test.ts.
 */
import { batteryStepNeeded, type NativeHello } from '@/lib/alerts-app/native';
import { nativePushState, notificationsStep } from '@/lib/alerts-app/push';

export { BATTERY_DONE_KEY, batterySettingsCall, batterySteps } from '@/lib/alerts-app/native';

export type SetupStep = 'turn-on' | 'blocked' | 'battery' | 'app';

/**
 * Where the first start stands: turning notifications on, notifications blocked, the battery set-up, or the app.
 * Without the phone's answer (a build without the app's own code) nothing is held back; a build without its Firebase
 * project cannot be pushed, so it is not held back either (notificationsStep 'server-off').
 */
export function setupStep(hello: NativeHello | null, batteryDone: boolean): SetupStep {
  if (!hello) return 'app';
  const step = notificationsStep(nativePushState(hello));
  if (step === 'turn-on' || step === 'blocked') return step;
  if (step !== 'app') return 'app';
  return batteryStepNeeded(hello, batteryDone) ? 'battery' : 'app';
}
