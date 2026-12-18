import { NextRequest, NextResponse } from 'next/server';

import { clientHeaders, extractTokens, internalApiBase, isCsrfValid, setAuthCookies } from '@/lib/server/bff';
import { fetchWithSignal } from '@/lib/request-signal';

/**
 * POST /api/auth/otp/verify -> Fastify POST /v1/auth/otp/verify: signing in with the code sent on
 * WhatsApp to a mobile number. As /api/auth/app-login: a choice of plants (409, `choose`) is passed
 * back as it is; a sign-in sets the session cookies and answers with the user; a refusal keeps its
 * reason (`tries_left` with a wrong code). The CSRF token comes from GET /api/auth/app-login.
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
  const { phone, code, factory_id: factoryId = null } = (body ?? {}) as { phone?: unknown; code?: unknown; factory_id?: unknown };

  let upstream: Response;
  try {
    upstream = await fetchWithSignal(`${internalApiBase()}/v1/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...clientHeaders(req) },
      body: JSON.stringify({ phone, code, factory_id: factoryId }),
      cache: 'no-store',
      signal: req.signal,
    });
  } catch {
    return NextResponse.json({ error: 'Could not reach the server. Try again.' }, { status: 502 });
  }
  const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;

  if (upstream.status === 409 && Array.isArray(data.choose)) {
    return NextResponse.json({ error: data.error ?? 'Pick a factory', choose: data.choose }, { status: 409 });
  }
  if (!upstream.ok) {
    return NextResponse.json(
      { error: (data.error as string) ?? 'Wrong or expired code', ...(data.tries_left !== undefined ? { tries_left: data.tries_left } : {}) },
      { status: upstream.status },
    );
  }
  const tokens = extractTokens(data);
  if (!tokens) {
    return NextResponse.json({ error: 'Malformed auth response from API' }, { status: 502 });
  }
  const res = NextResponse.json({ user: data.user ?? null });
  setAuthCookies(res, tokens);
  return res;
}
