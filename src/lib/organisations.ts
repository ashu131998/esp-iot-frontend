/**
 * Organisations and their factories, for the staff console's pickers (the owner, 2026-12-20, on the board's Claim/Move
 * window: "instead of factory dropdown, it will be organisation dropdown, organisation will be parent, and its child is
 * factory, as soon as i select organisation another dropdown should be created for its factories"). An organisation is
 * a company (a client); a factory under no company is an organisation of its own, with itself as its one factory.
 *
 * Pure: tested in lib/__tests__/organisations.test.ts.
 */

export interface OrgFactory {
  factory_id: string;
  name: string;
}

export interface Organisation {
  /** "company:<id>", or "factory:<id>" for a factory under no company. */
  key: string;
  name: string;
  factories: OrgFactory[];
}

type FactoryLike = { factory_id: string; name?: string | null; company?: { company_id: string; name: string } | null };

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });

/**
 * Every organisation with its factories, by name (`skip`: factory ids never offered, such as the boards' "unclaimed"
 * place). A factory with no name is called by its id.
 */
export function organisationsOf(factories: readonly FactoryLike[], skip: readonly string[] = []): Organisation[] {
  const orgs = new Map<string, Organisation>();
  for (const f of factories) {
    if (skip.includes(f.factory_id)) continue;
    const factory = { factory_id: f.factory_id, name: f.name?.trim() || f.factory_id };
    const key = f.company ? `company:${f.company.company_id}` : `factory:${f.factory_id}`;
    const org = orgs.get(key) ?? { key, name: f.company ? f.company.name : factory.name, factories: [] };
    org.factories.push(factory);
    orgs.set(key, org);
  }
  return [...orgs.values()].map((o) => ({ ...o, factories: [...o.factories].sort(byName) })).sort(byName);
}

/** The organisation a factory belongs to (its key), or '' for none of them. */
export function organisationOf(orgs: readonly Organisation[], factoryId: string | null | undefined): string {
  if (!factoryId) return '';
  return orgs.find((o) => o.factories.some((f) => f.factory_id === factoryId))?.key ?? '';
}

/** The factory to pick once an organisation is chosen: its only one, else none yet. */
export function factoryOnPick(org: Organisation | undefined): string {
  return org && org.factories.length === 1 ? org.factories[0].factory_id : '';
}
