/**
 * The page of one truck that came in, behind the button of its WhatsApp message (link.floorbeat.in/truck/<link>; query-api
 * truck-entry.js says what is on it): its photo and when it came, and the four questions the owner asked for (2026-12-30:
 * "i question size of truck, stone in that, etc"): its number, its size, the stone and how many blocks. Answered once, by
 * whoever is first; then the page shows the answers, and they can be put right from here while the link opens. In the
 * language the message went in. An ordinary form, like every link page (html.ts).
 */
import { formatDateTime } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locale';
import type { Translator } from '@/lib/i18n/translate';
import { truckSizeWord, type TruckDetails } from '@/lib/truck-entry';

import type { JustDone } from './answer';
import { TICK, html, linkPage, type Html, type Piece } from './html';

/** What the server says of the truck (GET /v1/public/trucks/:link). */
export interface TruckPage {
  /** The machine its camera is at, when it is at one ("Gate 1"). */
  gate: string | null;
  factory: string;
  came_at: string;
  /** Its photo is there (…/photo). */
  photo: boolean;
  /** null until somebody answered; `rev`: which answer it is, sent back with one that puts it right. */
  details: (TruckDetails & { rev: number }) | null;
  sizes: string[];
  /** Named at this factory lately: offered while the stone's name is typed. */
  stones: string[];
  language: Locale;
  open_until: string;
}

/** The questions, by their names in the form. */
export const TRUCK_FIELDS = ['number', 'size', 'stone', 'blocks'] as const;
export type TruckField = (typeof TRUCK_FIELDS)[number];
/** What is in the form's boxes. */
export type TruckForm = Partial<Record<TruckField, string>>;

function facts(truck: TruckPage, link: string, { t, locale }: Translator): Html {
  return html`<section><h1>${t('Truck entry')}</h1><p class="muted">${[truck.gate, truck.factory].filter(Boolean).join(' · ')}</p>
    <dl><div><dt>${t('Came in')}</dt><dd>${formatDateTime(truck.came_at, locale)}</dd></div></dl>
    ${truck.photo && html`<img class="photo" src="/truck/${encodeURIComponent(link)}/photo" alt="${t('Photo of the truck')}">`}</section>`;
}

function problemWords(field: TruckField, t: Translator['t']): string {
  switch (field) {
    case 'number': return t("Write the truck's number as it is on its plate.");
    case 'size': return t('Pick the size of the truck.');
    case 'stone': return t('Write the name of the stone.');
    default: return t('Write how many blocks it has, 0 to 99.');
  }
}

/** The questions. `form`: what is in the boxes; `problem`: the answer that could not be; `rev`: which answer this puts right. */
function questions(truck: TruckPage, { t }: Translator, { form, problem, rev }: { form: TruckForm; problem: TruckField | null; rev: number | null }): Html {
  const wrong = (field: TruckField): Piece => problem === field && html`<p class="wrong" role="alert">${problemWords(field, t)}</p>`;
  return html`<form method="post"><h2>${t('What came in?')}</h2>${rev !== null && html`<input type="hidden" name="rev" value="${rev}">`}
    <div class="ask"><label class="name" for="number">${t('Truck number')}</label>
      <input id="number" name="number" type="text" value="${form.number ?? ''}" placeholder="RJ14 GA 1234" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" required>${wrong('number')}</div>
    <fieldset class="ask two"><legend class="name">${t('Truck size')}</legend>${truck.sizes.map((size) => html`
      <label><input type="radio" name="size" value="${size}" required${form.size === size && html` checked`}>${truckSizeWord(size, t)}</label>`)}${wrong('size')}</fieldset>
    <div class="ask"><label class="name" for="stone">${t('Stone name')}</label>
      <input id="stone" name="stone" type="text" value="${form.stone ?? ''}" maxlength="60" autocomplete="off" list="stones">
      <datalist id="stones">${truck.stones.map((name) => html`<option value="${name}"></option>`)}</datalist>${wrong('stone')}</div>
    <div class="ask"><label class="name" for="blocks">${t('Number of blocks')}</label>
      <input id="blocks" name="blocks" type="number" inputmode="numeric" value="${form.blocks ?? ''}" min="0" max="99" step="1" required>
      <p class="tip">${t('0 if the truck is empty')}</p>${wrong('blocks')}</div>
    <button type="submit">${t('Submit')}</button>${rev !== null && html`<a class="quiet" href="?">${t('Cancel')}</a>`}</form>`;
}

/** The answers, and who can still put them right: whoever has a link of this truck. */
function answers(d: TruckDetails, { t }: Translator, just: JustDone): Html {
  const row = (name: string, value: Piece) => html`<div><dt>${name}</dt><dd>${value}</dd></div>`;
  return html`<section><p class="done">${TICK}${just === 'saved' ? t('Saved. Thank you.') : t('The details are saved.')}</p>
    ${just === 'before' && html`<p class="muted next">${t('Someone gave them before you.')}</p>`}
    <dl>${row(t('Truck number'), d.number)}${row(t('Truck size'), truckSizeWord(d.size, t))}${d.stone && row(t('Stone name'), d.stone)}${row(t('Number of blocks'), d.blocks)}</dl>
    ${just === 'saved' && html`<p class="muted next">${t('You can go back to WhatsApp.')}</p>`}
    <a class="quiet" href="?edit=1">${t('Something wrong? Correct it')}</a></section>`;
}

const formOf = (d: TruckDetails | null): TruckForm => (d ? { number: d.number, size: d.size, stone: d.stone ?? '', blocks: String(d.blocks) } : {});

/**
 * `just`: what just happened. `edit`: the answers are being put right. `form`, `problem`: what was sent could not be kept,
 * so it is shown again as it was typed, with what is wrong at its question.
 */
export function truckPageHtml(truck: TruckPage, link: string, tr: Translator, { just = null, edit = false, form = null, problem = null, rev = null }: {
  just?: JustDone; edit?: boolean; form?: TruckForm | null; problem?: TruckField | null; rev?: number | null;
} = {}): string {
  const asking = form !== null || truck.details === null || edit;
  const card = asking
    ? questions(truck, tr, { form: form ?? formOf(truck.details), problem, rev: form !== null ? rev : truck.details?.rev ?? null })
    : answers(truck.details as TruckDetails, tr, just);
  // the photo first, to know which truck it is; but what was just said, or what is wrong, is seen without scrolling
  const seen = asking && problem === null ? [facts(truck, link, tr), card] : [card, facts(truck, link, tr)];
  return linkPage({ title: `${tr.t('Truck entry')} · FloorBeat`, locale: tr.locale, body: html`${seen}` });
}
