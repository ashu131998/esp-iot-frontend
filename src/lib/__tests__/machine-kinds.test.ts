/**
 * UT: which machine a board is for (lib/machine-kinds.ts). The owner, 2026-12-28: "while assigning board, you need to
 * ask which machine board is being assigned to: currently one "Cutter" is already there, next is "Gangsaw"".
 */
import { describe, expect, it } from 'vitest';

import {
  NEW_MACHINE, NO_MACHINE, NO_PICK, OTHER_KIND, boardsOnMachines, choiceProblem, claimMachine, kindOfMachine, kindOfType, machineChoice, nextMachineName,
  type MachinePick, type PickFrom,
} from '@/lib/machine-kinds';

const KINDS = [{ id: 'cutter', name: 'Cutter' }, { id: 'gangsaw', name: 'Gangsaw' }];
const CUTTER_1 = { machine_id: 'm-1', name: 'Cutter 1', type: null };          // Inani's, made before there were kinds
const INPUTS = [{ slot: 'I1', type: 'current' }, { slot: 'I2', type: 'current' }, { slot: 'I3', type: 'current' }, { slot: 'P1', type: 'proximity' }];
const from = (over: Partial<PickFrom> = {}): PickFrom => ({ kinds: KINDS, machines: [CUTTER_1], boardsOn: new Map([['m-1', ['revb-372034']]]), inputs: INPUTS, now: [], ...over });
const pick = (over: Partial<MachinePick> = {}): MachinePick => ({ ...NO_PICK, ...over });

describe('the kinds', () => {
  it('a type in any spelling; a machine with no type by its name; the server\'s own rule', () => {
    expect(['cutter', 'Cutter', 'CUTTER '].map((t) => kindOfType(t, KINDS)?.id)).toEqual(['cutter', 'cutter', 'cutter']);
    expect(['gang saw', 'Gang-Saw', 'gangsaw'].map((t) => kindOfType(t, KINDS)?.id)).toEqual(['gangsaw', 'gangsaw', 'gangsaw']);
    expect([kindOfType('loom', KINDS), kindOfType('', KINDS), kindOfType(null, KINDS)]).toEqual([undefined, undefined, undefined]);
    expect(kindOfMachine(CUTTER_1, KINDS)).toBe('cutter');
    expect(kindOfMachine({ type: null, name: 'gang saw 2' }, KINDS)).toBe('gangsaw');
    expect(kindOfMachine({ type: 'loom', name: 'Cutter 1' }, KINDS)).toBe(OTHER_KIND);
    expect(kindOfMachine({ type: '', name: 'Cutting table' }, KINDS)).toBe(OTHER_KIND);
  });

  it('a new one\'s name: one above the highest there is', () => {
    const [cutter, gangsaw] = KINDS;
    expect(nextMachineName(cutter, [CUTTER_1])).toBe('Cutter 2');
    expect(nextMachineName(gangsaw, [CUTTER_1])).toBe('Gangsaw 1');
    expect(nextMachineName(cutter, [{ name: 'cutter 07' }, { name: 'Cutter 3' }, { name: 'Cutter spare 40' }])).toBe('Cutter 8');
    expect(nextMachineName(cutter, [{ name: 'Cutter' }])).toBe('Cutter 2');      // the one without a number is the first
    expect(nextMachineName(undefined, [CUTTER_1])).toBe('');                     // any other machine: the person names it
  });
});

describe('the choice as it stands', () => {
  it('a new board: which kind is never guessed, and nothing can be sent until it is said', () => {
    const c = machineChoice(NO_PICK, from());
    expect(c.kind).toBeNull();
    expect(c.machines).toEqual([]);
    expect(choiceProblem(c, from())).toBe('');
  });

  it('a Gangsaw where there is none: a new one, its name filled in, on the first current clamp', () => {
    const c = machineChoice(pick({ kind: 'gangsaw' }), from());
    expect(c).toMatchObject({ kind: 'gangsaw', machines: [], machine: NEW_MACHINE, name: 'Gangsaw 1', slot: 'I1' });
    expect(choiceProblem(c, from())).toBeNull();
    expect(claimMachine(c)).toEqual({ kind: 'gangsaw', name: 'Gangsaw 1', slot: 'I1' });
  });

  it('a Cutter where Cutter 1 has its board: a new Cutter 2; where it has none yet, Cutter 1 itself', () => {
    expect(machineChoice(pick({ kind: 'cutter' }), from())).toMatchObject({ machine: NEW_MACHINE, name: 'Cutter 2', machines: [CUTTER_1] });
    const free = from({ boardsOn: new Map() });
    const c = machineChoice(pick({ kind: 'cutter' }), free);
    expect(c.machine).toBe('m-1');
    expect(claimMachine(c)).toEqual({ kind: 'cutter', machine_id: 'm-1', slot: 'I1' });
  });

  it('a board that is on a machine stays on it, on the input it is on, until the person says otherwise', () => {
    const now = from({ now: [{ machine_id: 'm-1', name: 'Cutter 1', kind: 'cutter', slots: ['I3'] }], boardsOn: new Map() });
    expect(claimMachine(machineChoice(NO_PICK, now))).toEqual({ kind: 'cutter', machine_id: 'm-1', slot: 'I3' });
    // another kind: a new machine, and no longer that input by itself
    expect(claimMachine(machineChoice(pick({ kind: 'gangsaw' }), now))).toEqual({ kind: 'gangsaw', name: 'Gangsaw 1', slot: 'I1' });
    // a new Cutter instead of the one it is on
    expect(claimMachine(machineChoice(pick({ machine: NEW_MACHINE }), now))).toEqual({ kind: 'cutter', name: 'Cutter 2', slot: 'I1' });
  });

  it('what the person picks stands: the machine, the name, the input; one that is not there any more does not', () => {
    const c = machineChoice(pick({ kind: 'cutter', machine: 'm-1', slot: 'P1' }), from());
    expect(claimMachine(c)).toEqual({ kind: 'cutter', machine_id: 'm-1', slot: 'P1' });
    expect(claimMachine(machineChoice(pick({ kind: 'cutter', machine: NEW_MACHINE, name: '  Cutter B ' }), from()))).toEqual({ kind: 'cutter', name: 'Cutter B', slot: 'I1' });
    expect(machineChoice(pick({ kind: 'cutter', machine: 'm-gone' }), from()).machine).toBe(NEW_MACHINE);
    expect(machineChoice(pick({ kind: 'cutter', slot: 'I4' }), from()).slot).toBe('I1');       // the channel was taken away
  });

  it('any other machine: the factory\'s machines of no kind of ours, or a new one the person names', () => {
    const mill = from({ machines: [CUTTER_1, { machine_id: 'p-1', name: 'Polisher 1', type: 'polisher' }], boardsOn: new Map([['p-1', ['b']]]) });
    const c = machineChoice(pick({ kind: OTHER_KIND }), mill);
    expect(c.machines.map((m) => m.name)).toEqual(['Polisher 1']);
    expect(c).toMatchObject({ machine: NEW_MACHINE, name: '' });
    expect(choiceProblem(c, mill)).toBe('Give the machine a name.');
  });

  it('none yet: said, sent as null, and nothing else asked', () => {
    const c = machineChoice(pick({ kind: NO_MACHINE }), from({ inputs: [] }));
    expect(choiceProblem(c, from({ inputs: [] }))).toBeNull();
    expect(claimMachine(c)).toBeNull();
    expect(claimMachine(machineChoice(NO_PICK, from()))).toBeNull();
  });

  it('what is wrong with it, in words: a name the factory has, in any case; no input for its sensor', () => {
    const named = (name: string) => choiceProblem(machineChoice(pick({ kind: 'cutter', machine: NEW_MACHINE, name }), from()), from());
    expect(named('CUTTER  1')).toBe('This factory has a Cutter 1 already: choose it, or give the new one another name.');
    expect(named('   ')).toBe('Give the machine a name.');
    expect(named('Cutter 2')).toBeNull();
    const none = from({ inputs: [] });
    expect(choiceProblem(machineChoice(pick({ kind: 'cutter' }), none), none)).toBe('Add the input its sensor is on to the channels below.');
    const pulses = from({ inputs: [{ slot: 'P1', type: 'proximity' }] });
    expect(machineChoice(pick({ kind: 'gangsaw' }), pulses).slot).toBe('P1');                   // no clamp at all: what there is
  });
});

describe('the other boards on each machine', () => {
  const m = (machine_id: string) => ({ machine_id, name: machine_id, kind: 'cutter', slots: ['I1'] });
  it('of that factory, without the board itself', () => {
    const boards = [
      { board_id: 'a', factory_id: 'inani', machines: [m('m-1')] }, { board_id: 'b', factory_id: 'inani', machines: [m('m-1'), m('m-2')] },
      { board_id: 'c', factory_id: 'mill', machines: [m('m-1')] }, { board_id: 'd', factory_id: 'inani' }, { board_id: 'e', factory_id: null },
    ];
    expect(boardsOnMachines(boards, 'inani', 'a')).toEqual(new Map([['m-1', ['b']], ['m-2', ['b']]]));
    expect(boardsOnMachines(boards, 'inani', 'b')).toEqual(new Map([['m-1', ['a']]]));
    expect(boardsOnMachines([], 'inani', 'a').size).toBe(0);
  });
});
