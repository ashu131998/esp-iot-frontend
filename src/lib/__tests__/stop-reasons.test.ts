/**
 * A machine's own stop reasons as its page holds them (lib/stop-reasons.ts): the owner, 2026-12-30, "in the machine page, i
 * also need a place where i can add/edit/delete stop reasons".
 */
import { describe, expect, it } from 'vitest';

import { hi } from '@/lib/i18n/messages/hi';
import { englishTranslator, makeTranslator } from '@/lib/i18n/translate';
import { REASONS_MAX, problemOf, reasonsChanged, reasonsOfMachine, reasonsToSave, rowsOf, withNewRow, type ReasonRow } from '@/lib/stop-reasons';

const { t } = englishTranslator;
const hindi = makeTranslator(hi, 'hi');
const reason = (title: string) => ({ code: title.toLowerCase().replace(/\W+/g, '_'), title });
const LIST = ['Block change', 'Power cut', 'Crane busy', 'Other'].map(reason);
const typed = (rows: ReasonRow[], key: number, text: string) => rows.map((r) => (r.key === key ? { ...r, text } : r));

describe('which reasons a machine has', () => {
  it('its own list; the general one when it has none; from a server that only has one list, that', () => {
    const all = { reasons: [reason('A'), reason('B'), reason('C')], general: [reason('A')], machines: { saw: [reason('B'), reason('C')] } };
    expect(reasonsOfMachine(all, 'saw')).toEqual([reason('B'), reason('C')]);
    expect(reasonsOfMachine(all, 'loom')).toEqual([reason('A')]);
    expect(reasonsOfMachine({ reasons: [reason('A')] }, 'saw')).toEqual([reason('A')]);
    for (const none of [null, undefined]) expect(reasonsOfMachine(none, 'saw')).toEqual([]);
  });
});

describe('changing them', () => {
  it('nothing touched: nothing to save, in whatever language they show', () => {
    expect(reasonsChanged(rowsOf(LIST, t), LIST, t)).toBe(false);
    const rows = rowsOf(LIST, hindi.t);
    expect(rows.map((r) => r.text)).toEqual(['ब्लॉक बदलना', 'बिजली गई', 'Crane busy', 'अन्य']);
    expect(reasonsChanged(rows, LIST, hindi.t)).toBe(false);
  });

  it('one typed over is as typed; the others stay ours, so they still show in every language', () => {
    const rows = typed(rowsOf(LIST, hindi.t), 1, '  लाइट   गई ');
    expect(reasonsToSave(rows, hindi.t)).toEqual(['Block change', 'लाइट गई', 'Crane busy', 'Other']);
    expect(reasonsChanged(rows, LIST, hindi.t)).toBe(true);
    // typed back as it was: nothing changed after all
    expect(reasonsChanged(typed(rows, 1, 'बिजली गई'), LIST, hindi.t)).toBe(false);
  });

  it('one is added before "Other", or last where there is no "Other"; left empty it is none', () => {
    const rows = withNewRow(rowsOf(LIST, t));
    expect(rows.map((r) => [r.key, r.title])).toEqual([[0, 'Block change'], [1, 'Power cut'], [2, 'Crane busy'], [4, null], [3, 'Other']]);
    expect(reasonsChanged(rows, LIST, t)).toBe(false);
    expect(problemOf(rows, t)).toBeNull();
    expect(reasonsToSave(typed(rows, 4, 'Oil change'), t)).toEqual(['Block change', 'Power cut', 'Crane busy', 'Oil change', 'Other']);
    expect(withNewRow(rowsOf([reason('Tea')], t)).map((r) => r.title)).toEqual(['Tea', null]);
    expect(withNewRow([])).toEqual([{ key: 0, title: null, text: '' }]);
  });

  it('taken out: the rest in their order', () => {
    const rows = rowsOf(LIST, t).filter((r) => r.key !== 0);
    expect(reasonsToSave(rows, t)).toEqual(['Power cut', 'Crane busy', 'Other']);
    expect(reasonsChanged(rows, LIST, t)).toBe(true);
  });
});

describe('why it cannot be saved', () => {
  it('none left; one emptied, or a letter; the same twice; too many', () => {
    const rows = rowsOf(LIST, t);
    expect(problemOf(rows, t)).toBeNull();
    expect(problemOf([], t)).toEqual({ kind: 'none' });
    expect(problemOf(withNewRow([]), t)).toEqual({ kind: 'none' });
    expect(problemOf(typed(rows, 1, '  '), t)).toEqual({ kind: 'length', key: 1 });
    expect(problemOf(typed(rows, 2, 'x'), t)).toEqual({ kind: 'length', key: 2 });
    expect(problemOf(typed(rows, 2, 'x'.repeat(61)), t)).toEqual({ kind: 'length', key: 2 });
    expect(problemOf(typed(rows, 2, ' power  CUT'), t)).toEqual({ kind: 'twice', key: 2 });
    const many = Array.from({ length: REASONS_MAX }, (_, i) => reason(`Reason ${i}`));
    expect(problemOf(rowsOf(many, t), t)).toBeNull();
    expect(problemOf(typed(withNewRow(rowsOf(many, t)), REASONS_MAX, 'One more'), t)).toEqual({ kind: 'many' });
  });

  it('the same reason in two languages is still told apart from a new one: ours stays ours', () => {
    const rows = typed(withNewRow(rowsOf(LIST, hindi.t)), 4, 'Power cut');
    expect(problemOf(rows, hindi.t)).toEqual({ kind: 'twice', key: 4 });   // it is "बिजली गई" already
  });
});
