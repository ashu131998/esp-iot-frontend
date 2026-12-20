'use client';

import { FactoryIdHint } from '@/components/internal/onboard/factory-id-hint';
import { Button } from '@/components/ui/button';
import { CardHeader } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { MAX_SETUP_PLANTS, newPlant, plantLabel, plantProblems, suggestPlantId, type PlantDraft } from '@/lib/onboarding';

/**
 * The form's Plants step (the owner, 2026-12-20: "one client has different plant, so when onboarding each factory, we
 * should ask details of plant also"): the client's plants, one at least. Each becomes a factory of the company with its
 * own ID (its address), dashboard, machines, boards and workers; the company's admins have every plant. With several,
 * the later steps ask each line, board and worker for its plant.
 */
export function PlantsStep({ plants, referredBy, companyName, takenIds, tried, onChange }: {
  plants: PlantDraft[];
  referredBy: string;
  /** The company picked or entered on the step before: a plant's suggested ID starts with it. */
  companyName: string;
  takenIds: string[];
  tried: boolean;
  onChange: (next: { plants?: PlantDraft[]; referred_by?: string }) => void;
}) {
  const problems = plantProblems(plants, takenIds);
  const setPlant = (key: string, patch: Partial<PlantDraft>) => onChange({ plants: plants.map((p) => (p.key === key ? { ...p, ...patch } : p)) });
  return (
    <>
      <CardHeader
        title="Plants"
        description="The client's plants. One is enough; add each plant of a client with several. Every plant gets its own address, dashboard, machines, boards and workers, and the company's admins have all of them."
      />
      <div className="space-y-4">
        {plants.map((p, i) => (
          <div key={p.key} className="rounded-lg border p-3" data-plant-row={i}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold">{plants.length > 1 ? `Plant ${i + 1}` : 'Plant'}</span>
              {plants.length > 1 && (
                <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${plantLabel(p, i)}`} onClick={() => onChange({ plants: plants.filter((x) => x.key !== p.key) })}>
                  Remove
                </Button>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Plant name">
                <Input
                  autoFocus={i === 0}
                  aria-label={`Plant ${i + 1} name`}
                  value={p.name}
                  placeholder={i === 0 ? 'Shree Ganesh Textiles, Surat' : 'Unit 2, Bhiwandi'}
                  onChange={(e) => setPlant(p.key, { name: e.target.value, ...(p.idEdited ? {} : { factory_id: suggestPlantId(companyName, e.target.value) }) })}
                />
                {tried && problems[i].name && <p className="text-xs text-red-600">{problems[i].name}</p>}
              </Field>
              <Field label="Location">
                <Input aria-label={`Plant ${i + 1} location`} value={p.location} placeholder="Surat, Gujarat" onChange={(e) => setPlant(p.key, { location: e.target.value })} />
              </Field>
              <div className="md:col-span-2">
                <Field label="Plant ID">
                  <Input
                    aria-label={`Plant ${i + 1} ID`}
                    value={p.factory_id}
                    placeholder="shree-ganesh-textiles-surat"
                    className="font-mono"
                    onChange={(e) => setPlant(p.key, { idEdited: true, factory_id: e.target.value.toLowerCase() })}
                  />
                  {(tried || (p.factory_id && problems[i].factory_id)) && problems[i].factory_id && <p className="text-xs text-red-600">{problems[i].factory_id}</p>}
                  <FactoryIdHint id={p.factory_id} />
                </Field>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="mt-3"
        disabled={plants.length >= MAX_SETUP_PLANTS}
        onClick={() => onChange({ plants: [...plants, newPlant()] })}
      >
        + Add another plant
      </Button>
      {plants.length > 1 && (
        <p className="mt-2 text-xs text-muted">With several plants, the next steps ask each line, board and worker for its plant. Shifts, the look, the subscription, the WiFi list and the reports are the same for every plant.</p>
      )}
      <div className="mt-6">
        <Field label="Referred by (partner, optional)">
          <Input value={referredBy} maxLength={120} placeholder="Patel Engineering Works, Surat" onChange={(e) => onChange({ referred_by: e.target.value })} />
        </Field>
      </div>
    </>
  );
}

/** "Plant", for a line, a board or a worker of a client with several plants: which plant it is at (the first unless picked). */
export function PlantPick({ plants, value, onChange, label }: { plants: PlantDraft[]; value: string | undefined; onChange: (plantKey: string) => void; label: string }) {
  const picked = plants.some((p) => p.key === value) ? value : plants[0]?.key ?? '';
  return (
    <select
      aria-label={label}
      value={picked}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full rounded-md border bg-white px-2 text-sm"
      data-plant-pick
    >
      {plants.map((p, i) => <option key={p.key} value={p.key}>{plantLabel(p, i)}</option>)}
    </select>
  );
}
