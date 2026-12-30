/**
 * The words of the staff console's AI models card (lib/ai-models.ts): whose pictures, at how many plants, where they go,
 * and how many models are on. What each model is asked comes from the server.
 */
import { describe, expect, it } from 'vitest';

import { aiIntro, aiModelsKey, aiState, type AiModel, type AiModels } from '@/lib/ai-models';

const model = (key: string, maker: string, on = false): AiModel => ({ key, label: key, maker, does: 'Looks.', on, ready: true });
const three = (...on: boolean[]) => [model('ai_haiku', 'Anthropic', on[0]), model('ai_opus', 'Anthropic', on[1]), model('ai_gemini', 'Google', on[2])];
const answer = (over: Partial<AiModels['organisation']> = {}): AiModels => ({
  organisation: { company_id: 'inani-marbles', name: 'Inani Marbles', plants: 1, ...over }, models: three(),
});

describe('what the card is about', () => {
  it('names the organisation, and what happens with every model off', () => {
    expect(aiIntro(answer())).toBe(
      'Which AI models may see the camera pictures of Inani Marbles. With all of them off no picture goes to Anthropic or Google: '
      + 'our own code counts alone, and a trolley with several blocks says Please check.',
    );
  });

  it('with several plants it says that one setting covers them all', () => {
    expect(aiIntro(answer({ name: 'Shree Group', plants: 3 }))).toContain('the camera pictures of Shree Group. One setting for all its 3 plants. With all');
  });
});

describe('how many are on', () => {
  it('none, some, all', () => {
    expect(aiState(three(false, false, false))).toBe('All off');
    expect(aiState(three(true, false, false))).toBe('1 of 3 on');
    expect(aiState(three(true, true, false))).toBe('2 of 3 on');
    expect(aiState(three(true, true, true))).toBe('All on');
    expect(aiState([])).toBe('All off');
  });
});

it('each factory\'s card is kept apart, all of them under one name', () => {
  expect(aiModelsKey('inani-main')).toEqual(['admin-ai-models', 'inani-main']);
});
