/**
 * Timing marks for measuring the app on a phone (a build made with EXPO_PUBLIC_FB_PERF=1): "[perf] <name> <ms>" in the
 * phone's log (adb logcat -s ReactNativeJS). Off in every normal build: nothing is logged, nothing is kept.
 */
const ON = process.env.EXPO_PUBLIC_FB_PERF === '1';

export function mark(name: string): void {
  if (ON) console.log(`[perf] ${name} ${Date.now()}`);
}
