'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Field, Input, Select } from '@/components/ui/input';
import { api } from '@/lib/api';
import {
  NEW_MACHINE, NO_MACHINE, OTHER_KIND, choiceProblem, kindOfType, type MachineChoice, type MachineKind, type MachinePick, type PickFrom,
} from '@/lib/machine-kinds';
import { cn } from '@/lib/utils';

/** The kinds of machine, the server's list: asked for once, kept for the visit. */
export function useMachineKinds(enabled = true) {
  return useQuery({
    queryKey: ['admin-machine-kinds'],
    queryFn: ({ signal }) => api.adminMachineKinds({ signal }),
    staleTime: Infinity,
    retry: 1,
    enabled,
  });
}

/**
 * Which machine a board is for, in the Claim (or Move) dialog (the owner, 2026-12-28: "while assigning board, you need
 * to ask which machine board is being assigned to"): the kind first, one tap; then a machine of that kind the factory
 * has, or a new one with its name filled in; then the input its sensor is on. The board is linked to it as it is
 * claimed: nothing is left to do under Sensors for a machine with one clamp.
 */
export function BoardMachineFields({ choice, from, onPick }: { choice: MachineChoice; from: PickFrom; onPick: (patch: Partial<MachinePick>) => void }) {
  const kind = from.kinds.find((k) => k.id === choice.kind);
  const kinds: MachineKind[] = [...from.kinds, { id: OTHER_KIND, name: 'Another machine' }, { id: NO_MACHINE, name: 'None yet' }];
  const boards = from.boardsOn.get(choice.machine) ?? [];
  const problem = choiceProblem(choice, from);
  const elsewhere = from.now.flatMap((m) => (m.machine_id === choice.machine ? [] : m.slots.filter((s) => s !== choice.slot).map((s) => `${s} on ${m.name}`)));
  return (
    <div className="mb-4 max-w-xl" data-board-machine={choice.kind ?? ''}>
      <p className="mb-2 text-sm font-medium text-foreground">Which machine is this board for?</p>
      <div role="group" aria-label="Which machine is this board for?" className="flex flex-wrap gap-2">
        {kinds.map((k) => (
          <button
            key={k.id}
            type="button"
            aria-pressed={choice.kind === k.id}
            data-machine-kind={k.id}
            className={cn(
              'inline-flex h-10 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors',
              choice.kind === k.id ? 'border-primary text-foreground ring-1 ring-primary' : 'border-gray-200 text-muted hover:text-foreground',
            )}
            onClick={() => onPick({ kind: k.id, machine: null, name: null })}
          >
            {k.name}
          </button>
        ))}
      </div>
      {choice.kind === NO_MACHINE && <p className="mt-2 text-xs text-muted">A spare, or one on the desk. Put it on its machine later: Move, or Sensors.</p>}
      {choice.kind !== null && choice.kind !== NO_MACHINE && (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Machine">
              <Select aria-label="Machine" value={choice.machine} onChange={(e) => onPick({ machine: e.target.value })}>
                {choice.machines.map((m) => {
                  const on = from.boardsOn.get(m.machine_id) ?? [];
                  return <option key={m.machine_id} value={m.machine_id}>{m.name}{on.length > 0 ? ` (has ${on.join(', ')})` : ''}</option>;
                })}
                <option value={NEW_MACHINE}>{kind ? `A new ${kind.name}` : 'A new machine'}</option>
              </Select>
            </Field>
            {choice.machine === NEW_MACHINE && (
              <Field label="Its name (what the factory sees)">
                <Input aria-label="Its name" value={choice.name} maxLength={60} placeholder={kind ? undefined : 'Polisher 1'} onChange={(e) => onPick({ name: e.target.value })} />
              </Field>
            )}
            <Field label="Its sensor is on">
              <Select aria-label="Its sensor is on" value={choice.slot} onChange={(e) => onPick({ slot: e.target.value })}>
                {from.inputs.map((c) => <option key={c.slot} value={c.slot}>{c.slot} · {c.type === 'current' ? 'current clamp' : c.type === 'proximity' ? 'proximity' : c.type}</option>)}
              </Select>
            </Field>
          </div>
          {problem && <p className="mt-2 text-xs text-red-600" role="alert">{problem}</p>}
          {boards.length > 0 && (
            <p className="mt-2 text-xs text-amber-800" data-machine-taken>
              This machine has {boards.join(', ')} already. With two boards on it, both are measured: choose it only if that is meant.
            </p>
          )}
          {elsewhere.length > 0 && <p className="mt-2 text-xs text-muted" data-stays-linked>Still linked: {elsewhere.join(', ')}. Change that under Sensors.</p>}
        </>
      )}
    </div>
  );
}

/**
 * A machine's type where a machine is made (a factory's Setup page, the setup of a new factory): one of the kinds, or
 * any other word. Kept as text, as it always was; a kind is kept by its name.
 */
export function MachineTypeSelect({ value, onChange, label = 'Type' }: { value: string; onChange: (type: string) => void; label?: string }) {
  const kinds = useMachineKinds().data?.kinds ?? [];
  const known = kindOfType(value, kinds);
  const [typing, setTyping] = useState(false);
  const other = !known && (typing || value.trim() !== '');
  return (
    <div className="space-y-2">
      <Select
        aria-label={label}
        value={known?.id ?? (other ? OTHER_KIND : '')}
        onChange={(e) => {
          setTyping(e.target.value === OTHER_KIND);
          onChange(kinds.find((k) => k.id === e.target.value)?.name ?? '');
        }}
      >
        <option value="">Not said</option>
        {kinds.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
        <option value={OTHER_KIND}>Another…</option>
      </Select>
      {other && <Input aria-label={`${label}: which`} value={value} placeholder="e.g. Loom" onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}
