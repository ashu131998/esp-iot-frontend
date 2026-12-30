/**
 * The staff console's AI models card (components/internal/ai-models-card.tsx), rendered with fixed answers (server
 * render). The owner, 2026-12-30: each organisation's own, off until he switches one on, Claude Opus with a switch of its
 * own; our super admin alone changes it, other staff read it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { aiModelsKey, type AiModel, type AiModels } from '@/lib/ai-models';

const auth = { isSuperAdmin: true };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth, getClientCsrf: () => 'csrf' }));

const { AiModelsCard } = await import('@/components/internal/ai-models-card');

const F = 'main-plant';
const answer = (models: Array<Partial<AiModel>> = [{}, {}, {}], organisation: Partial<AiModels['organisation']> = {}): AiModels => ({
  organisation: { company_id: 'inani-marbles', name: 'Inani Marbles', plants: 1, ...organisation },
  models: [
    { key: 'ai_haiku', label: 'Claude Haiku', maker: 'Anthropic', does: 'Checks how many blocks are on a trolley.', on: false, ready: true, ...models[0] },
    { key: 'ai_opus', label: 'Claude Opus', maker: 'Anthropic', does: 'Counts when Haiku is not sure.', on: false, ready: true, ...models[1] },
    { key: 'ai_gemini', label: 'Gemini Flash-Lite', maker: 'Google', does: 'Checks the photo of a new truck.', note: 'On the free plan Google may use them.', on: false, ready: true, ...models[2] },
  ],
});
function render(seed: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, retryOnMount: false } } });
  seed(client);
  return renderToString(<QueryClientProvider client={client}><AiModelsCard factoryId={F} /></QueryClientProvider>).replaceAll('<!-- -->', '');
}
const card = (data: AiModels) => render((c) => c.setQueryData(aiModelsKey(F), data));
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** The switches: [name, on, can be changed]. */
const switchesOf = (html: string) => [...html.matchAll(/<button type="button" role="switch" aria-checked="(true|false)" aria-label="([^"]*)"( disabled="")?/g)]
  .map((m) => [m[2], m[1] === 'true', !m[3]]);
const stateOf = (html: string) => /data-ai-state="true">([^<]*)</.exec(html)?.[1];

describe('the AI models card', () => {
  it('all off to begin with: a switch for each model, its maker, what it is asked, whose pictures', () => {
    const html = card(answer());
    expect(switchesOf(html)).toEqual([['Claude Haiku', false, true], ['Claude Opus', false, true], ['Gemini Flash-Lite', false, true]]);
    expect(stateOf(html)).toBe('All off');
    const text = textOf(html);
    expect(text).toContain('Which AI models may see the camera pictures of Inani Marbles.');
    expect(text).toContain('Claude Haiku · Anthropic Checks how many blocks are on a trolley.');
    expect(text).toContain('Gemini Flash-Lite · Google Checks the photo of a new truck. On the free plan Google may use them.');
    expect(html).toContain('data-ai-models="inani-marbles"');
    expect(html).not.toContain('data-ai-no-key');
  });

  it('one on: its switch, and how many are', () => {
    const html = card(answer([{ on: true }, {}, {}], { plants: 2 }));
    expect(switchesOf(html).map((s) => s[1])).toEqual([true, false, false]);
    expect(stateOf(html)).toBe('1 of 3 on');
    expect(textOf(html)).toContain('One setting for all its 2 plants.');
  });

  it('on without a key on the server: said on that model, and only while it is on', () => {
    const html = card(answer([{ on: true, ready: false }, { on: false, ready: false }, { on: true }]));
    expect(html.match(/data-ai-no-key/g)).toHaveLength(1);
    expect(textOf(html)).toContain('Checks how many blocks are on a trolley. This server has no key for it yet, so it is not asked.');
  });

  it('other staff read it: no switch of theirs moves', () => {
    auth.isSuperAdmin = false;
    try {
      const html = card(answer([{ on: true }, {}, {}]));
      expect(switchesOf(html)).toEqual([['Claude Haiku', true, false], ['Claude Opus', false, false], ['Gemini Flash-Lite', false, false]]);
      expect(textOf(html)).toContain('Only the super admin changes this.');
    } finally {
      auth.isSuperAdmin = true;
    }
    expect(textOf(card(answer()))).not.toContain('Only the super admin');
  });

  it('while it loads, and when it cannot be read: no switch is drawn, so none looks off that is on', () => {
    const loading = render(() => {});
    expect(textOf(loading)).toContain('Loading…');
    const failed = render((client) => {
      const query = client.getQueryCache().build(client, { queryKey: aiModelsKey(F) });
      query.setState({ ...query.state, status: 'error', error: new Error('away'), fetchStatus: 'idle' });
    });
    expect(textOf(failed)).toContain('Could not load them.');
    for (const html of [loading, failed]) expect(html).not.toContain('role="switch"');
  });
});
