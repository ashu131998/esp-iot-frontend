import { askLink, backTo, justDone, noPage, sendLink, translatorOf } from '@/lib/link-pages/answer';
import { pageAnswer } from '@/lib/link-pages/html';
import { stopPageHtml, type StopPage } from '@/lib/link-pages/stop';

/**
 * link.floorbeat.in/stop/<link> (middleware.ts brings it here): the page of one stop, opened from its WhatsApp message with
 * nobody signed in.
 *
 *   GET   the page
 *   POST  its form: the reason picked. Back to the page, which then shows it
 */
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ link: string }> };

export async function GET(req: Request, { params }: Params): Promise<Response> {
  const { link } = await params;
  const res = await askLink('stops', link);
  if (!res?.ok) return noPage(req, res?.status);
  const stop = (await res.json()) as StopPage;
  return pageAnswer(stopPageHtml(stop, await translatorOf(stop.language), justDone(req)));
}

export async function POST(req: Request, { params }: Params): Promise<Response> {
  const { link } = await params;
  const here = `/stop/${encodeURIComponent(link)}`;
  const reason = await req.formData().then((form) => form.get('reason'), () => null);
  if (typeof reason !== 'string' || !reason) return backTo(here, null);
  const res = await sendLink('stops', link, '/reason', { reason_code: reason });
  if (res?.ok) return backTo(here, 'saved');
  if (res?.status === 409) return backTo(here, 'before');
  if (res?.status === 422) return backTo(here, null);   // not one of the page's reasons: the page again, to pick one
  return noPage(req, res?.status);
}
