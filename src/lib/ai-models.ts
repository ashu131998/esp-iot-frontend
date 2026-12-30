/**
 * Which other companies' AI models may see an organisation's camera pictures, for the card on a factory's page in the
 * staff console (the owner, 2026-12-30: "i need these to be controlled for individual organisation to use claude haiku
 * and gemini or not"). One setting for the organisation, whichever of its plants it is opened from; each model is off
 * until our super admin switches it on. The server lists the models and says what each is asked (query-api
 * src/ai-models.js), so a change there needs none here.
 *
 * Pure: tested in lib/__tests__/ai-models.test.ts.
 */

export interface AiModel {
  key: string;
  label: string;
  /** Whose model it is: where the pictures go. */
  maker: string;
  /** What it is asked, in words. */
  does: string;
  note?: string;
  on: boolean;
  /** The server has a key for it. Without one it is not asked, on or off. */
  ready: boolean;
}

export interface AiModels {
  organisation: { company_id: string | null; name: string; plants: number };
  models: AiModel[];
}

/** Every factory's card, and one factory's. */
export const AI_MODELS_KEY = 'admin-ai-models';
export const aiModelsKey = (factoryId: string) => [AI_MODELS_KEY, factoryId] as const;

/** What the card is about: whose pictures, at how many plants, and what happens with every model off. */
export function aiIntro({ organisation: { name, plants }, models }: AiModels): string {
  const makers = [...new Set(models.map((m) => m.maker))].join(' or ');
  return `Which AI models may see the camera pictures of ${name}${plants > 1 ? `. One setting for all its ${plants} plants` : ''}. `
    + `With all of them off no picture goes to ${makers}: our own code counts alone, and a trolley with several blocks says Please check.`;
}

/** How many are on, in a word or two. */
export function aiState(models: readonly AiModel[]): string {
  const on = models.filter((m) => m.on).length;
  return on === 0 ? 'All off' : on === models.length ? 'All on' : `${on} of ${models.length} on`;
}
