import { internalApiBase } from '@/lib/server/bff';
import { LOCALE_COOKIE, pickLocale, type Locale } from '@/lib/i18n/locale';
import { getMessages } from '@/lib/i18n/server';
import { englishTranslator, makeTranslator, type Translator } from '@/lib/i18n/translate';
import { pageAnswer } from '@/lib/link-pages/html';
import { noPageHtml, stopPageHtml, type JustDone, type StopPage } from '@/lib/link-pages/stop';
import { fetchWithSignal } from '@/lib/request-signal';

/**
 * link.floorbeat.in/stop/<link> (middleware.ts brings it here): the page of one stop, opened from its WhatsApp message
 * with nobody signed in. The link is the permission; the API checks it (query-api message-link-routes.js), and nothing of
 * this browser's (no cookie, no session) is sent along.
 *
 *   GET   the page
 *   POST  its form: the reason picked. Back to the page, which then shows it
 */
export const dynamic = 'force-dynamic';

const ASK_MS = 8000;

async function translator(locale: Locale): Promise<Translator> {
  return locale === 'en' ? englishTranslator : makeTranslator(await getMessages(locale), locale);
}

/** For a page that has no stop to take its language from: the browser's own. */
function browserTranslator(req: Request): Promise<Translator> {
  const cookie = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([a-z]+)`).exec(req.headers.get('cookie') ?? '')?.[1];
  return translator(pickLocale(cookie, req.headers.get('accept-language')));
}

async function ask(link: string, path = '', init: RequestInit = {}): Promise<Response | null> {
  try {
    return await fetchWithSignal(`${internalApiBase()}/v1/public/stops/${encodeURIComponent(link)}${path}`, { ...init, cache: 'no-store', timeoutMs: ASK_MS });
  } catch {
    return null;
  }
}

/** The page for an answer that is not the stop: over, unknown, or the server could not be asked. */
async function noPage(req: Request, status: number | undefined): Promise<Response> {
  const tr = await browserTranslator(req);
  if (status === 410) return pageAnswer(noPageHtml('over', tr), 410);
  if (status === 404) return pageAnswer(noPageHtml('unknown', tr), 404);
  return pageAnswer(noPageHtml('trouble', tr), 503);
}

type Params = { params: Promise<{ link: string }> };

export async function GET(req: Request, { params }: Params): Promise<Response> {
  const { link } = await params;
  const res = await ask(link);
  if (!res?.ok) return noPage(req, res?.status);
  const stop = (await res.json()) as StopPage;
  const done = new URL(req.url).searchParams.get('done');
  const just: JustDone = done === 'saved' || done === 'before' ? done : null;
  return pageAnswer(stopPageHtml(stop, await translator(stop.language), just));
}

export async function POST(req: Request, { params }: Params): Promise<Response> {
  const { link } = await params;
  const reason = await req.formData().then((form) => form.get('reason'), () => null);
  // seen again by its own address, so going back or reloading never sends the form twice
  const back = (done: 'saved' | 'before' | null) => new Response(null, {
    status: 303, headers: { Location: `/stop/${encodeURIComponent(link)}${done ? `?done=${done}` : ''}`, 'Cache-Control': 'no-store' },
  });
  if (typeof reason !== 'string' || !reason) return back(null);
  const res = await ask(link, '/reason', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason_code: reason }) });
  if (res?.ok) return back('saved');
  if (res?.status === 409) return back('before');
  if (res?.status === 422) return back(null);   // not one of the page's reasons: the page again, to pick one
  return noPage(req, res?.status);
}
