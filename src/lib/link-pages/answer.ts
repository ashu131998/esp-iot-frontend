/**
 * What the routes of the pages behind a WhatsApp message's button have in common (app/link): asking the API about a link,
 * with nothing of this browser's (no cookie, no session) sent along, since the link is the permission and the API checks it
 * (query-api message-link-routes.js); the words in the page's language; and the page for a link that opens nothing.
 */
import { internalApiBase } from '@/lib/server/bff';
import { LOCALE_COOKIE, pickLocale, type Locale } from '@/lib/i18n/locale';
import { getMessages } from '@/lib/i18n/server';
import { englishTranslator, makeTranslator, type Translator } from '@/lib/i18n/translate';
import { fetchWithSignal } from '@/lib/request-signal';

import { html, linkPage, pageAnswer } from './html';

const ASK_MS = 8000;

export async function translatorOf(locale: Locale): Promise<Translator> {
  return locale === 'en' ? englishTranslator : makeTranslator(await getMessages(locale), locale);
}

/** The API's answer about a link ("stops/<link>", "trucks/<link>/details"); null when it cannot be asked. */
export async function askLink(kind: 'stops' | 'trucks', link: string, path = '', init: RequestInit = {}): Promise<Response | null> {
  try {
    return await fetchWithSignal(`${internalApiBase()}/v1/public/${kind}/${encodeURIComponent(link)}${path}`, { ...init, cache: 'no-store', timeoutMs: ASK_MS });
  } catch {
    return null;
  }
}

/** An answer sent to the API, as JSON. */
export const sendLink = (kind: 'stops' | 'trucks', link: string, path: string, body: object) => (
  askLink(kind, link, path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
);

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

/** The page for an answer that is not the thing asked for, in the browser's own language: there is none to take it from. */
export async function noPage(req: Request, status: number | undefined): Promise<Response> {
  const cookie = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([a-z]+)`).exec(req.headers.get('cookie') ?? '')?.[1];
  const tr = await translatorOf(pickLocale(cookie, req.headers.get('accept-language')));
  if (status === 410) return pageAnswer(noPageHtml('over', tr), 410);
  if (status === 404) return pageAnswer(noPageHtml('unknown', tr), 404);
  return pageAnswer(noPageHtml('trouble', tr), 503);
}

/** What just happened, for the words on the page: this person's answer was kept ('saved'), or somebody had answered before them ('before'). */
export type JustDone = 'saved' | 'before' | null;

export function justDone(req: Request): JustDone {
  const done = new URL(req.url).searchParams.get('done');
  return done === 'saved' || done === 'before' ? done : null;
}

/** Back to the page by its own address, so going back or reloading never sends the form twice. */
export function backTo(path: string, done: JustDone): Response {
  return new Response(null, { status: 303, headers: { Location: `${path}${done ? `?done=${done}` : ''}`, 'Cache-Control': 'no-store' } });
}
