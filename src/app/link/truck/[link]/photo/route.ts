import { askLink } from '@/lib/link-pages/answer';

/**
 * link.floorbeat.in/truck/<link>/photo: the photo of the truck, for its page alone. The link is the permission here too; it is
 * kept by nobody on the way but the phone itself, for an hour.
 */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ link: string }> }): Promise<Response> {
  const { link } = await params;
  const res = await askLink('trucks', link, '/photo');
  if (!res?.ok || !res.headers.get('content-type')?.startsWith('image/')) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(res.body, {
    headers: {
      'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer',
    },
  });
}
