'use client';

import { useQuery } from '@tanstack/react-query';

import { Field, Select } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useT } from '@/lib/i18n/context';
import { isMultiPlant, plantName, type Plant } from '@/lib/plants';

/** The plants a person has: a company's admin, every plant of the company; anyone else, none to choose between. */
export function usePlants(): Plant[] {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['auth-plants'],
    queryFn: ({ signal }) => api.authPlants({ signal }),
    enabled: Boolean(user?.company_id),
    staleTime: 5 * 60_000,
  });
  return query.data?.plants ?? [];
}

/**
 * "Plant", in every form that adds a person, for a company's admin with several plants (the owner, 2026-12-20: "while
 * onboarding new employee also, we will ask for this plant"): which plant the worker or the account belongs to. It
 * starts on the plant the form was opened in. Anyone with one plant is not asked: nothing is drawn.
 *
 * `here`: the plant the form was opened in; picking another says where the person will be found afterwards.
 */
export function PlantField({ value, onChange, here }: { value: string; onChange: (factoryId: string) => void; here: string }) {
  const { t } = useT();
  const plants = usePlants();
  if (!isMultiPlant(plants)) return null;
  return (
    <Field label={t('Plant')}>
      <Select value={value} onChange={(e) => onChange(e.target.value)} data-plant-field>
        {plants.map((p) => <option key={p.factory_id} value={p.factory_id}>{p.name}</option>)}
      </Select>
      {value !== here && (
        <p className="text-xs text-muted">{t('They are added at {plant}: open that plant to see them.', { plant: plantName(plants, value) })}</p>
      )}
    </Field>
  );
}
