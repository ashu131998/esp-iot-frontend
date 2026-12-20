/**
 * "Plant" in the forms that add a person (the owner, 2026-12-20: "while onboarding new employee also, we will ask for
 * this plant"): asked of a company's admin with several plants, starting on the plant the form was opened in; nobody
 * with one plant is asked.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';

const auth: { user: { company_id: string | null } | null } = { user: { company_id: 'inani' } };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth, getClientCsrf: () => 'csrf' }));

const { PlantField } = await import('@/components/factory/plant-field');

const BOTH = [{ factory_id: 'inani-kishangarh', name: 'Kishangarh' }, { factory_id: 'inani-makrana', name: 'Makrana' }];

function render(value: string, plants: typeof BOTH | null, messages: Record<string, string> | null = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (plants) client.setQueryData(['auth-plants'], { plants, current: 'inani-kishangarh' });
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={messages ? 'hi' : 'en'} messages={messages}>
        <PlantField value={value} onChange={() => {}} here="inani-kishangarh" />
      </LocaleProvider>
    </QueryClientProvider>,
  ).replace(/<!-- -->/g, '');
}

describe('the Plant question', () => {
  it('several plants: asked, every plant offered by name, the form\'s own plant picked', () => {
    const html = render('inani-kishangarh', BOTH);
    expect(html).toContain('Plant');
    expect(html).toMatch(/<option value="inani-kishangarh" selected="">Kishangarh<\/option>/);
    expect(html).toContain('<option value="inani-makrana">Makrana</option>');
    expect(html).not.toContain('open that plant');
    expect(html).not.toContain('inani-kishangarh</');   // never the id as text
  });

  it('another plant picked: where the person will be found is said', () => {
    expect(render('inani-makrana', BOTH)).toContain('They are added at Makrana: open that plant to see them.');
  });

  it('one plant, or the plants not here yet: not asked, nothing drawn', () => {
    expect(render('inani-kishangarh', [BOTH[0]])).toBe('');
    expect(render('inani-kishangarh', null)).toBe('');
  });

  it('in Hindi', () => {
    expect(render('inani-makrana', BOTH, hi)).toContain(hi.Plant);
  });
});
