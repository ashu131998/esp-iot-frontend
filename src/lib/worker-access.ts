/**
 * What a worker's sign-in opens (the owner, 2026-12-24: "workers -> having access to alert app, teams app"): their
 * alerts and the Team app, where the factory has them. Never the dashboard, never the stock: those are for the
 * factory's admin and its operator.
 *
 * On its own, with nothing imported: the edge middleware reads it for every request.
 */

/**
 * Set by the middleware alone, from the verified session, when a worker opens the FloorBeat app (the browser's own
 * copy is dropped there): the home screen then shows a worker's apps even when the API is slow to say who this is.
 */
export const WORKER_HEADER = 'x-floorbeat-worker';

/** The apps a worker's home screen can have. */
export const WORKER_APPS = ['alerts', 'attendance'] as const;

/** Whether somebody signed in as `role` is a worker: the one sign-in that does not open every app of the factory. */
export function isWorkerRole(role: string | null | undefined): boolean {
  return role === 'employee';
}

/** Whether a worker may open the app named `app` ('alerts', 'dashboard', 'stock', 'attendance'). */
export function workerApp(app: string | null | undefined): boolean {
  return (WORKER_APPS as readonly string[]).includes(app ?? '');
}
