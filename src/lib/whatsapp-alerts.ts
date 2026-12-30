/**
 * What is told on WhatsApp and to whom (the owner, 2026-12-30: "for all the machine there is no requirement of enabling
 * whatsapp alerts", "all machine as well as all workers"): a machine's stops, set on its own page ("better on the individual
 * machine page"), and the trucks a lidar monitor sees, set at its list of them ("also, i need alert for truck entry"). On or
 * off, and which workers get them. The server keeps it and does the sending (query-api notify/whatsapp-alerts.js,
 * notify/worker-messages.js). Pure.
 */

export interface AlertWorker {
  worker_id: string;
  name: string;
  department: string | null;
  shift: { name: string; label: string | null; by_day: boolean } | null;
  /** Of a machine's: their own details say they work on this kind of machine, so they come first. */
  works_here: boolean;
  /** WhatsApp can dial their mobile number; without one no message reaches them. */
  number_ok: boolean;
  chosen: boolean;
}

export interface WhatsAppAlerts {
  /** Messages go out from this server for this factory: not where WhatsApp is not set up, nor at a demo factory. */
  available: boolean;
  on: boolean;
  /** Everybody who works at the factory. */
  workers: AlertWorker[];
}

/** What the sheet holds, and what is sent: both, as they are to be. */
export interface AlertsForm { on: boolean; workers: string[] }

export function alertsFormOf(alerts: WhatsAppAlerts): AlertsForm {
  return { on: alerts.on, workers: alerts.workers.filter((w) => w.chosen).map((w) => w.worker_id) };
}

/** How many workers are told now: those ticked, while it is on. */
export function toldCount(alerts: WhatsAppAlerts): number {
  return alerts.on ? alerts.workers.filter((w) => w.chosen).length : 0;
}

/** Ticked or not ticked any more, the others as they were. */
export function withWorker(form: AlertsForm, workerId: string, chosen: boolean): AlertsForm {
  const others = form.workers.filter((id) => id !== workerId);
  return { ...form, workers: chosen ? [...others, workerId] : others };
}

/** Something was changed, so there is something to save. */
export function alertsChanged(form: AlertsForm, alerts: WhatsAppAlerts): boolean {
  const now = alertsFormOf(alerts);
  return form.on !== now.on || form.workers.length !== now.workers.length || form.workers.some((id) => !now.workers.includes(id));
}

/** Why it cannot be saved as it is: on, with nobody ticked. The server refuses that too. */
export function nobodyChosen(form: AlertsForm): boolean {
  return form.on && form.workers.length === 0;
}

/** Those who work on this machine, and the others; one list without a heading when there is only one kind. */
export function workerGroups(workers: readonly AlertWorker[]): { here: AlertWorker[]; others: AlertWorker[]; named: boolean } {
  const here = workers.filter((w) => w.works_here);
  const others = workers.filter((w) => !w.works_here);
  return { here, others, named: here.length > 0 && others.length > 0 };
}

/** Where a monitor's setting is kept in the page's cache. */
export const truckAlertsQueryKey = (factoryId: string, boardId: string) => ['truck-alerts', factoryId, boardId] as const;
