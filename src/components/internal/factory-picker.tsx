'use client';

import { useMemo, useState } from 'react';

import { Field, Select } from '@/components/ui/input';
import { factoryOnPick, organisationOf, organisationsOf } from '@/lib/organisations';
import type { Factory } from '@/lib/types';

/**
 * Where a board or a box goes, in two steps (the owner, 2026-12-20): the Organisation (a client: a company, or a factory
 * under none), then, once it is chosen, its Factory. An organisation with one factory picks it at once. A board already
 * somewhere starts on its organisation and factory.
 */
export function FactoryPicker({ factories, value, onChange, skip = [] }: {
  factories: Factory[];
  value: string;
  onChange: (factoryId: string) => void;
  /** Factory ids never offered (the boards' "unclaimed" place). */
  skip?: string[];
}) {
  const skipKey = skip.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `skip` by its contents (a new array each render)
  const orgs = useMemo(() => organisationsOf(factories, skip), [factories, skipKey]);
  const [picked, setPicked] = useState<string | null>(null);
  // the organisation shown: the one picked here, else the current factory's (known once the list is here)
  const orgKey = picked ?? organisationOf(orgs, value);
  const org = orgs.find((o) => o.key === orgKey);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Organisation">
        <Select
          aria-label="Organisation"
          value={orgKey}
          onChange={(e) => {
            const next = orgs.find((o) => o.key === e.target.value);
            setPicked(e.target.value);
            onChange(factoryOnPick(next));
          }}
        >
          <option value="">Choose…</option>
          {orgs.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
        </Select>
      </Field>
      {org && (
        <Field label="Factory">
          <Select aria-label="Factory" value={value} onChange={(e) => onChange(e.target.value)}>
            {org.factories.length > 1 && <option value="">Choose…</option>}
            {org.factories.map((f) => <option key={f.factory_id} value={f.factory_id}>{f.name}</option>)}
          </Select>
        </Field>
      )}
    </div>
  );
}
