/**
 * Timing marks for measuring the app on a phone (a build made with EXPO_PUBLIC_FB_PERF=1): "[perf] <name> <ms>" in the
 * phone's log (adb logcat -s ReactNativeJS). Off in every normal build: nothing is logged, nothing is kept.
 */
const ON = process.env.EXPO_PUBLIC_FB_PERF === '1';

export function mark(name: string): void {
  if (ON) console.log(`[perf] ${name} ${Date.now()}`);
}

/** How long a call to the API took, in a perf build's log: "[net] POST /v1/auth/switch 200 187ms". */
export function netMark(method: string, path: string, status: number, startedAt: number): void {
  if (ON) console.log(`[net] ${method} ${path.split('?')[0]} ${status} ${Date.now() - startedAt}ms`);
}
