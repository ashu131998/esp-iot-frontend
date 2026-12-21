/**
 * A machine's state as owners read it: Running, Stopped or No signal. Its own file, with no package behind it, so the
 * phone app (mobile/, which loads only its own packages) shares the same rule; lib/utils.ts re-exports it.
 */

/** Owner-facing machine state — only these three labels appear in the UI. */
export type MachineDisplayStatus = 'running' | 'stopped' | 'no_signal';

/** Map API/internal status codes to Running | Stopped | No signal. */
export function normalizeMachineStatus(status: string): MachineDisplayStatus {
  switch (status) {
    case 'up':
    case 'on':
    case 'computed':
    case 'estimated':
    case 'estimated_from_latest':
      return 'running';
    case 'down':
    case 'off':
      return 'stopped';
    default:
      return 'no_signal';
  }
}
