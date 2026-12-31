/**
 * The reasons a machine's stop can be given: each machine has its own list, changed on its own page (the owner, 2026-12-30:
 * "in the machine page, i also need a place where i can add/edit/delete stop reasons"). The server has the standard ones
 * of each kind and keeps what was changed (query-api stop-reasons.js). Pure.
 */
import { reasonWords } from '@/lib/alerts-app/view';
import type { Translator } from '@/lib/i18n/translate';
import type { DowntimeReason } from '@/lib/types';

/** GET .../downtime-reasons: every reason of the factory together, the general list, and each machine whose list is another one. */
export interface FactoryStopReasons {
  reasons: DowntimeReason[];
  general?: DowntimeReason[];
  machines?: Record<string, DowntimeReason[]>;
}

/** One machine's reasons, in the order they are shown. */
export function reasonsOfMachine(all: FactoryStopReasons | null | undefined, machineId: string): DowntimeReason[] {
  return all?.machines?.[machineId] ?? all?.general ?? all?.reasons ?? [];
}

/** As the server checks it: how many a machine can have, and how long one can be. */
export const REASONS_MAX = 30;
export const REASON_LENGTH = { min: 2, max: 60 } as const;

/**
 * One line of the sheet: the reason as it is kept (`title`: our own ones in English, whatever language shows; null for one
 * just added) and what is in its box.
 */
export interface ReasonRow { key: number; title: string | null; text: string }

export function rowsOf(reasons: readonly DowntimeReason[], t: Translator['t']): ReasonRow[] {
  return reasons.map((r, key) => ({ key, title: r.title, text: reasonWords(r.title, t) }));
}

/** With an empty one added: before "Other" when that is the last, since it is what is left when no other fits. */
export function withNewRow(rows: readonly ReasonRow[]): ReasonRow[] {
  const row = { key: Math.max(-1, ...rows.map((r) => r.key)) + 1, title: null, text: '' };
  return rows.at(-1)?.title === 'Other' ? [...rows.slice(0, -1), row, rows[rows.length - 1]] : [...rows, row];
}

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');

/** What is sent: a reason nobody touched as it was kept (so it still shows in every language), a changed one as typed; an added one left empty is none. */
export function reasonsToSave(rows: readonly ReasonRow[], t: Translator['t']): string[] {
  return rows
    .filter((r) => r.title !== null || tidy(r.text) !== '')
    .map((r) => (r.title !== null && tidy(r.text) === tidy(reasonWords(r.title, t)) ? r.title : tidy(r.text)));
}

export type ReasonsProblem = { kind: 'none' } | { kind: 'length'; key: number } | { kind: 'twice'; key: number } | { kind: 'many' };

/** Why it cannot be saved as it is, and at which line; null when it can. The server refuses the same. */
export function problemOf(rows: readonly ReasonRow[], t: Translator['t']): ReasonsProblem | null {
  const kept = rows.filter((r) => r.title !== null || tidy(r.text) !== '');
  if (kept.length === 0) return { kind: 'none' };
  if (kept.length > REASONS_MAX) return { kind: 'many' };
  const texts = reasonsToSave(kept, t).map((text) => text.toLocaleLowerCase('en'));
  const long = kept.find((r) => tidy(r.text).length < REASON_LENGTH.min || tidy(r.text).length > REASON_LENGTH.max);
  if (long) return { kind: 'length', key: long.key };
  const twice = kept.find((_, i) => texts.indexOf(texts[i]) !== i);
  return twice ? { kind: 'twice', key: twice.key } : null;
}

/** Something was changed, so there is something to save. */
export function reasonsChanged(rows: readonly ReasonRow[], reasons: readonly DowntimeReason[], t: Translator['t']): boolean {
  const next = reasonsToSave(rows, t);
  return next.length !== reasons.length || next.some((title, i) => title !== reasons[i].title);
}
