/**
 * The page of one stop, behind the button of a "machine stopped" or "running again" WhatsApp message
 * (link.floorbeat.in/stop/<link>; query-api notify/stop-page.js says what is on it): the machine, when it stopped and when
 * it ran again, and why. The reason is picked, then submitted; it is given once, by anyone, and never changed after, as on
 * the app's own pages (components/alerts/reason-choice.tsx). In the language the message went in.
 */
import { durationWords, reasonWords } from '@/lib/alerts-app/view';
import { formatDateTime } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locale';
import type { Translator } from '@/lib/i18n/translate';

import { TICK, html, linkPage, type Html } from './html';

/** What the server says of the stop (GET /v1/public/stops/:link). */
export interface StopPage {
  machine: string;
  factory: string;
  stopped_at: string;
  /** null while it is still stopped. */
  running_at: string | null;
  /** null until somebody gave it. */
  reason: { code: string; label: string } | null;
  /** The ones to pick from, in English as the server names them. */
  reasons: { code: string; label: string }[];
  language: Locale;
  open_until: string;
}

/** What just happened, for the words under the reason: this person gave it ('saved'), or somebody had before them ('before'). */
export type JustDone = 'saved' | 'before' | null;

const minutesOf = (from: string, to: string) => (new Date(to).getTime() - new Date(from).getTime()) / 60_000;

function facts(stop: StopPage, { t, locale }: Translator): Html {
  const row = (name: string, value: string) => html`<div><dt>${name}</dt><dd>${value}</dd></div>`;
  return html`<section><h1>${stop.machine}</h1><p class="muted">${stop.factory}</p>
    <p class="state ${stop.running_at ? 'good' : 'bad'}">${stop.running_at ? t('Running again') : t('Stopped')}</p>
    <dl>${row(t('Stopped at'), formatDateTime(stop.stopped_at, locale))}${stop.running_at && [
      row(t('Running from'), formatDateTime(stop.running_at, locale)),
      row(t('Stopped for'), durationWords(minutesOf(stop.stopped_at, stop.running_at), t)),
    ]}</dl></section>`;
}

/** The question, or its answer. */
function why(stop: StopPage, { t }: Translator, just: JustDone): Html {
  if (stop.reason) {
    return html`<section><h2>${t('Why did it stop?')}</h2><p class="done next">${TICK}${reasonWords(stop.reason.label, t)}</p>
      <p class="muted next">${just === 'before' ? t('Someone already gave the reason. It cannot be changed.') : just === 'saved' ? t('Thank you, the reason is saved. You can go back to WhatsApp.') : t('The reason is saved. It cannot be changed.')}</p></section>`;
  }
  return html`<form method="post"><fieldset><legend>${t('Why did it stop?')}</legend>${stop.reasons.map((r) => html`
    <label><input type="radio" name="reason" value="${r.code}" required>${reasonWords(r.label, t)}</label>`)}</fieldset>
    <button type="submit">${t('Submit')}</button><p class="hint">${t('Check before you submit: the reason cannot be changed later.')}</p></form>`;
}

export function stopPageHtml(stop: StopPage, tr: Translator, just: JustDone = null): string {
  return linkPage({ title: `${stop.machine} · FloorBeat`, locale: tr.locale, body: html`${facts(stop, tr)}${why(stop, tr, just)}` });
}

/** Why there is no page: the link is over, or is not one of ours, or the server could not be asked (then it can be tried again). */
export type NoPage = 'over' | 'unknown' | 'trouble';

export function noPageHtml(why: NoPage, { t, locale }: Translator): string {
  const [title, words] = why === 'over'
    ? [t('This link is over'), t('A link from WhatsApp works for one day.')]
    : why === 'unknown'
      ? [t('This link does not open anything'), t('Open it again from the WhatsApp message.')]
      : [t('Could not open the page'), t('Check the internet connection, then try again.')];
  return linkPage({
    title: 'FloorBeat', locale,
    body: html`<section><h1>${title}</h1><p class="muted next">${words}</p>${why === 'trouble' && html`<a class="button" href="">${t('Try again')}</a>`}</section>`,
  });
}
