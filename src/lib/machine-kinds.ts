import type { Machine } from '@/lib/types';

/**
 * Which machine a board is for, asked when it is claimed or moved (the owner, 2026-12-28: "while assigning board, you
 * need to ask which machine board is being assigned to: currently one "Cutter" is already there, next is "Gangsaw",
 * gradually as the product grows, we have more machines"). The kinds are the server's list (query-api
 * machine-kinds.js, GET /v1/admin/machine-kinds): one added there is asked for here with nothing to change.
 *
 * Pure: what is offered, what is chosen until the person says otherwise, and what is sent.
 */

export interface MachineKind { id: string; name: string }

/** A machine that is none of the kinds. */
export const OTHER_KIND = 'other';
/** The board is on no machine yet: a spare, or one on the desk. */
export const NO_MACHINE = 'none';
/** The machine select's "a new one". */
export const NEW_MACHINE = 'new';

/** A machine a board's inputs measure, as the Boards page lists it. */
export interface BoardMachine { machine_id: string; name: string; kind: string; slots: string[] }

type Named = Pick<Machine, 'machine_id' | 'name'> & { type?: string | null };

/** The letters of a word alone: "Gang Saw 1", "gang-saw" and "Gangsaw" are one word. */
const letters = (value: string | null | undefined) => (value ?? '').toLowerCase().replace(/[^\p{L}\p{M}]/gu, '');

/** The kind a type says, in any spelling; undefined for none of them. */
export function kindOfType(type: string | null | undefined, kinds: readonly MachineKind[]): MachineKind | undefined {
  const word = letters(type);
  return word ? kinds.find((k) => letters(k.id) === word || letters(k.name) === word) : undefined;
}

/** Which kind a machine is: by its type; one with no type (made before there were kinds) by its name. The server's own rule. */
export function kindOfMachine(machine: { type?: string | null; name?: string | null }, kinds: readonly MachineKind[]): string {
  if (letters(machine.type)) return kindOfType(machine.type, kinds)?.id ?? OTHER_KIND;
  return kinds.find((k) => letters(machine.name).startsWith(letters(k.name)))?.id ?? OTHER_KIND;
}

/** The name offered for a new machine of a kind: one above the highest there is ("Cutter 2" beside Cutter 1). */
export function nextMachineName(kind: MachineKind | undefined, machines: readonly { name: string }[]): string {
  if (!kind) return '';
  let top = 0;
  for (const m of machines) {
    if (letters(m.name) !== letters(kind.name)) continue;
    top = Math.max(top, Number(/(\d+)\D*$/.exec(m.name)?.[1] ?? 1));   // "Cutter" alone is the first
  }
  return `${kind.name} ${top + 1}`;
}

/** What the person has said so far; null: nothing, and what is likeliest stands (machineChoice). */
export interface MachinePick { kind: string | null; machine: string | null; name: string | null; slot: string | null }
export const NO_PICK: MachinePick = { kind: null, machine: null, name: null, slot: null };

/** What there is to choose from. */
export interface PickFrom {
  kinds: readonly MachineKind[];
  /** The factory's machines. */
  machines: readonly Named[];
  /** The other boards on each machine, by its id. */
  boardsOn: ReadonlyMap<string, readonly string[]>;
  /** The board's inputs, as its settings have them. */
  inputs: readonly { slot: string; type: string }[];
  /** The machines this board is on now, in the factory chosen (none for a new board, or one that moves). */
  now: readonly BoardMachine[];
}

export interface MachineChoice {
  /** A kind's id, OTHER_KIND, NO_MACHINE, or null while nobody has said. */
  kind: string | null;
  /** The factory's machines of that kind. */
  machines: Named[];
  /** One of them, or NEW_MACHINE. */
  machine: string;
  /** The new one's name. */
  name: string;
  /** The input its sensor is on. */
  slot: string;
}

/**
 * The choice as it stands: what the person said, and for the rest what is likeliest. A board that is on a machine
 * stays on it; a new one goes to the first machine of the kind that has no board yet, else to a new one with the next
 * name; its sensor is on the input it was on, else the first current clamp. The kind alone is never guessed for a
 * new board: that is the question.
 */
export function machineChoice(pick: MachinePick, from: PickFrom): MachineChoice {
  const now = from.now[0];
  const kind = pick.kind ?? now?.kind ?? null;
  const machines = kind === null || kind === NO_MACHINE ? [] : from.machines.filter((m) => kindOfMachine(m, from.kinds) === kind);
  const has = (id: string | null | undefined) => machines.some((m) => m.machine_id === id);
  const free = machines.find((m) => (from.boardsOn.get(m.machine_id) ?? []).length === 0);
  let machine = NEW_MACHINE;
  if (pick.machine === NEW_MACHINE || has(pick.machine)) machine = pick.machine as string;
  else if (now && has(now.machine_id)) machine = now.machine_id;
  else if (free) machine = free.machine_id;
  const inputs = from.inputs.map((c) => c.slot);
  const was = from.now.find((m) => m.machine_id === machine)?.slots[0];
  const slot = [pick.slot, was, from.inputs.find((c) => c.type === 'current')?.slot, inputs[0]].find((s) => s && inputs.includes(s)) ?? '';
  return { kind, machines, machine, name: pick.name ?? nextMachineName(from.kinds.find((k) => k.id === kind), from.machines), slot };
}

/** Why the choice cannot be sent yet, in words; null when it can. The first question unanswered is no error: '' (say nothing). */
export function choiceProblem(choice: MachineChoice, from: PickFrom): string | null {
  if (choice.kind === null) return '';
  if (choice.kind === NO_MACHINE) return null;
  if (choice.machine === NEW_MACHINE) {
    const name = choice.name.trim().replace(/\s+/g, ' ');
    if (!name) return 'Give the machine a name.';
    const same = from.machines.find((m) => m.name.trim().toLowerCase() === name.toLowerCase());
    if (same) return `This factory has a ${same.name} already: choose it, or give the new one another name.`;
  }
  return choice.slot ? null : 'Add the input its sensor is on to the channels below.';
}

/** What the claim sends of it (parseBoardMachine reads it): null for a board on no machine yet. */
export type ClaimMachine = { kind: string; machine_id: string; slot: string } | { kind: string; name: string; slot: string } | null;
export function claimMachine(choice: MachineChoice): ClaimMachine {
  if (choice.kind === null || choice.kind === NO_MACHINE) return null;
  return choice.machine === NEW_MACHINE
    ? { kind: choice.kind, name: choice.name.trim(), slot: choice.slot }
    : { kind: choice.kind, machine_id: choice.machine, slot: choice.slot };
}

/** The boards on each machine of a factory, by machine id, `except` this one. */
export function boardsOnMachines(
  boards: readonly { board_id: string; factory_id: string | null; machines?: BoardMachine[] }[], factoryId: string, except: string,
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const b of boards) {
    if (b.factory_id !== factoryId || b.board_id === except) continue;
    for (const m of b.machines ?? []) out.set(m.machine_id, [...(out.get(m.machine_id) ?? []), b.board_id]);
  }
  return out;
}
