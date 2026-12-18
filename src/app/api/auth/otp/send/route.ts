import { NextRequest, NextResponse } from 'next/server';

import { internalApiBase, isCsrfValid } from '@/lib/server/bff';
import { fetchWithSignal } from '@/lib/request-signal';

/**
 * POST /api/auth/otp/send -> Fastify POST /v1/auth/otp/send: a sign-in code on WhatsApp for a mobile
 * number. Its answer is passed on as it is: when the code goes and how soon another may be asked for
 * (on stage, the code itself), or a refusal with its reason (`retry_after` when asked too soon).
 * The CSRF token comes from GET /api/auth/app-login, the sign-in page's.
 */
export async function POST(req: NextRequest) {
  if (!isCsrfValid(req)) {
    return NextResponse.json({ error: 'Please refresh the page and try again.' }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const phone = (body as { phone?: unknown } | null)?.phone;
  let upstream: Response;
  try {
    upstream = await fetchWithSignal(`${internalApiBase()}/v1/auth/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
      cache: 'no-store',
      signal: req.signal,
    });
  } catch {
    return NextResponse.json({ error: 'Could not reach the server. Try again.' }, { status: 502 });
  }
  const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
  if (!upstream.ok) {
    return NextResponse.json(
      { error: (data.error as string) ?? 'Could not send the code. Try again.', ...(data.retry_after !== undefined ? { retry_after: data.retry_after } : {}) },
      { status: upstream.status },
    );
  }
  return NextResponse.json({
    sent: data.sent === true,
    expires_in: data.expires_in,
    resend_in: data.resend_in,
    ...(typeof data.test_code === 'string' ? { test_code: data.test_code } : {}),
  });
}
