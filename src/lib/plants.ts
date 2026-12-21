/**
 * A client with several plants (the owner, 2026-12-20: "one client has different plant"): one company, each plant a
 * factory of it, with its own machines, boards, shifts, workers and terminal. A company's admin has every plant of the
 * company (GET /v1/auth/plants; the server lets them use any: query-api auth/middleware.js mayUsePlant), everyone
 * else their own plant only. For them each app's tile opens a page of cards first, one per plant and one "Overall"
 * (the owner, 2026-12-20: "new pages: just coming aftr the 4 apps, showing cards for different plants, and one card of
 * overall summary ... only plant wise and overall data in that"); a plant's card opens the app for that plant, as it
 * always looked. No plant filter anywhere. One plant means nothing changes: no cards page.
 *
 * Pure: tested in lib/__tests__/plants.test.ts.
 */
import { appTiles, type AppTile } from '@/lib/dashboard-app';
import { displayOf } from '@/lib/display';
import { DEFAULT_SHIFTS } from '@/lib/shifts';
import type { Factory, Shift } from '@/lib/types';
import { normalizeMachineStatus } from '@/lib/machine-status';

export interface Plant {
  factory_id: string;
  name: string;
}

/** A plant as an app's cards and Overall page need it: with its shifts (its figures are for its own shift now). */
export interface AppPlant extends Plant {
  shifts: Shift[];
}

/** How often an Overall page asks again for each plant's figures. */
export const OVERALL_REFRESH_MS = 60_000;

/** Whether a person has plants to choose between (a company's admin, a company of two or more plants). */
export function isMultiPlant(plants: readonly Plant[] | null | undefined): boolean {
  return (plants?.length ?? 0) >= 2;
}

/** A plant's name by its id ('' for one not among them: the id itself is never shown to factory people). */
export function plantName(plants: readonly Plant[], factoryId: string | null | undefined): string {
  return plants.find((p) => p.factory_id === factoryId)?.name ?? '';
}

/**
 * A phone number as a link that calls it (the owner, 2026-12-20: "phone call should be happening on click"): its
 * digits with a leading +, or null when there is no number to call (fewer than six digits).
 */
export function telHref(phone: string | null | undefined): string | null {
  const raw = String(phone ?? '').trim();
  const plus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return null;
  return `tel:${plus ? '+' : ''}${digits}`;
}

/**
 * The person's plants that have `app` (our staff switch each app per plant), for its cards and Overall page, each
 * with its shifts (the defaults for a plant that has none). `factories[i]` is plant i's factory; one that did not
 * answer is left out.
 */
export function plantsWithApp(
  all: readonly Plant[],
  factories: readonly (Pick<Factory, 'shifts' | 'display' | 'features'> | null | undefined)[],
  app: AppTile,
): AppPlant[] {
  return all.flatMap((p, i) => {
    const factory = factories[i];
    return factory && appTiles(displayOf(factory)).includes(app) ? [{ ...p, shifts: factory.shifts?.length ? factory.shifts : DEFAULT_SHIFTS }] : [];
  });
}

/** The factory those pages are headed by (its company's name, its logo): the plant the session is at, else the first that answered. */
export function headingFactory<F>(all: readonly Plant[], factories: readonly (F | null | undefined)[], sessionPlant: string): F | null {
  return factories[all.findIndex((p) => p.factory_id === sessionPlant)] ?? factories.find(Boolean) ?? null;
}

/** The company's name as those pages show it: its company's, else the factory's own; '' without one. */
export function companyNameOf(factory: { name?: string | null; company?: { name: string } | null } | null | undefined): string {
  return factory?.company?.name ?? factory?.name ?? '';
}

const TILE_ORDER: AppTile[] = ['alerts', 'dashboard', 'stock', 'attendance'];

/** The apps of several plants together, in the home screen's order: an app on at any plant has its tile. */
export function unionTiles(lists: readonly (readonly AppTile[])[]): AppTile[] {
  const on = new Set(lists.flat());
  return TILE_ORDER.filter((tile) => on.has(tile));
}

/** What the Overall page shows of a plant: its machines now and this shift's availability. */
export interface PlantFigures {
  running: number;
  stopped: number;
  /** Machines whose board says nothing now (neither running nor stopped). */
  noSignal: number;
  total: number;
  /** This shift's availability, as the plant's own dashboard has it (the mean of its machines'); null: not known. */
  availability: number | null;
}

type MachineNow = { status: string; availability_percent: number | null };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** A plant's figures from its availability answer (null: not here yet). */
export function plantFigures(machines: readonly MachineNow[] | null | undefined): PlantFigures | null {
  if (!machines) return null;
  const count = (state: string) => machines.filter((m) => normalizeMachineStatus(m.status) === state).length;
  const known = machines.filter((m) => m.availability_percent !== null);
  return {
    running: count('running'),
    stopped: count('stopped'),
    noSignal: count('no_signal'),
    total: machines.length,
    availability: known.length ? round1(known.reduce((s, m) => s + (m.availability_percent ?? 0), 0) / known.length) : null,
  };
}

/**
 * Every plant together: the machines added up, and the availability by the same rule as one plant's (the mean of
 * every machine's that is known), never a mean of the plants' means. Null until every plant's answer is here: a
 * total that leaves a plant out is never shown.
 */
export function overallFigures(perPlant: readonly (readonly MachineNow[] | null | undefined)[]): PlantFigures | null {
  if (perPlant.length === 0 || perPlant.some((m) => !m)) return null;
  return plantFigures(perPlant.flatMap((m) => m ?? []));
}

type UnitQty = { unit: string; qty: number | null };

/** Several plants' stock by unit: the same unit added up across plants, units never added to each other. */
export function sumByUnit(perPlant: readonly (readonly UnitQty[])[]): Array<{ unit: string; qty: number }> {
  const sums = new Map<string, number>();
  for (const units of perPlant) {
    for (const { unit, qty } of units) {
      if (qty !== null && qty > 0) sums.set(unit, (sums.get(unit) ?? 0) + qty);
    }
  }
  return [...sums].map(([unit, qty]) => ({ unit, qty }));
}
