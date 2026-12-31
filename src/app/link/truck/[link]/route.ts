import { askLink, backTo, justDone, noPage, sendLink, translatorOf } from '@/lib/link-pages/answer';
import { pageAnswer } from '@/lib/link-pages/html';
import { TRUCK_FIELDS, truckPageHtml, type TruckField, type TruckForm, type TruckPage } from '@/lib/link-pages/truck';

/**
 * link.floorbeat.in/truck/<link> (middleware.ts brings it here): the page of one truck that came in, opened from its
 * WhatsApp message with nobody signed in.
 *
 *   GET   the page; `?edit=1`: with the answers in the form, to put them right
 *   POST  its form. Back to the page, which then shows the answers; one that cannot be: the form again, as it was typed,
 *         with what is wrong
 */
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ link: string }> };

async function truckOf(link: string): Promise<{ truck: TruckPage; status: number } | { truck: null; status: number | undefined }> {
  const res = await askLink('trucks', link);
  return res?.ok ? { truck: (await res.json()) as TruckPage, status: res.status } : { truck: null, status: res?.status };
}

export async function GET(req: Request, { params }: Params): Promise<Response> {
  const { link } = await params;
  const { truck, status } = await truckOf(link);
  if (!truck) return noPage(req, status);
  const edit = new URL(req.url).searchParams.get('edit') === '1';
  return pageAnswer(truckPageHtml(truck, link, await translatorOf(truck.language), { just: justDone(req), edit }));
}

export async function POST(req: Request, { params }: Params): Promise<Response> {
  const { link } = await params;
  const here = `/truck/${encodeURIComponent(link)}`;
  const sent = await req.formData().catch(() => null);
  const form: TruckForm = {};
  for (const field of TRUCK_FIELDS) {
    const value = sent?.get(field);
    if (typeof value === 'string') form[field] = value;
  }
  const corrects = Number(sent?.get('rev') || NaN);
  const rev = Number.isInteger(corrects) ? corrects : null;
  const res = await sendLink('trucks', link, '/details', { ...form, ...(rev !== null ? { rev } : {}) });
  if (res?.ok) return backTo(here, 'saved');
  if (res?.status === 409) return backTo(here, 'before');
  if (res?.status !== 422) return noPage(req, res?.status);
  const { field } = (await res.json().catch(() => ({}))) as { field?: TruckField };
  const { truck, status } = await truckOf(link);
  if (!truck) return noPage(req, status);
  const problem = field && TRUCK_FIELDS.includes(field) ? field : null;
  return pageAnswer(truckPageHtml(truck, link, await translatorOf(truck.language), { form, problem, rev }), 422);
}
