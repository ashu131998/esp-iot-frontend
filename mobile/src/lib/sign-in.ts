/**
 * Signing in, as the website's sign-in steps do (src/components/auth/sign-in-steps.tsx), with the API straight:
 * a mobile number and the 6-digit code sent to it on WhatsApp (when the API has WhatsApp codes on), or an email and a
 * password. Either fits one account and signs in at once, or several plants' accounts: then `choose` lists them and the
 * person signs in again with one picked. The answers and refusals are the API's own (query-api auth/routes.js).
 */
import { AlertsApiError } from '@/lib/alerts-app/api-error';
import type { Plant } from '@/lib/alerts-app/types';
import { OTP_OFF, otpFromAnswer, type OtpSignIn } from '@/lib/otp-sign-in';

import { api, postOpen } from './api';
import { session } from './session';
import { isTokenAnswer } from './session-core';

/** A sign-in code sent on WhatsApp (as the website's CodeSent): for how long it works, when another may be asked for; on stage, the code. */
export interface CodeSent {
  expiresIn: number;
  resendIn: number;
  testCode: string | null;
}

export interface SignInResult {
  signedIn: boolean;
  /** Several plants sign in with this: the person picks one and signs in again. */
  choose: Plant[] | null;
}

function refused(status: number, data: unknown): AlertsApiError {
  const message = (data as { error?: unknown } | null)?.error;
  return new AlertsApiError(typeof message === 'string' ? message : `Request failed (${status})`, status, data);
}

function finish(status: number, data: unknown): SignInResult {
  const choose = (data as { choose?: unknown } | null)?.choose;
  if (status === 409 && Array.isArray(choose)) return { signedIn: false, choose: choose as Plant[] };
  if (status < 200 || status >= 300) throw refused(status, data);
  if (!isTokenAnswer(data)) throw new AlertsApiError('Malformed sign-in answer', 502, data);
  session.signedIn(data);
  return { signedIn: true, choose: null };
}

/** Whether the API signs in with a code on WhatsApp (and, on stage, shows the code instead of sending it). */
export async function otpSignIn(): Promise<OtpSignIn> {
  try {
    return otpFromAnswer(await api<unknown>('/v1/auth/otp', { auth: false }));
  } catch {
    return OTP_OFF;
  }
}

export async function sendSignInCode(phone: string): Promise<CodeSent> {
  const { status, data } = await postOpen('/v1/auth/otp/send', { phone });
  if (status < 200 || status >= 300) throw refused(status, data);
  const d = (data ?? {}) as { expires_in?: unknown; resend_in?: unknown; test_code?: unknown };
  return {
    expiresIn: Number(d.expires_in) || 300,
    resendIn: Number(d.resend_in) || 30,
    testCode: typeof d.test_code === 'string' ? d.test_code : null,
  };
}

export async function signInWithCode(body: { phone: string; code: string; factory_id?: string | null }): Promise<SignInResult> {
  const { status, data } = await postOpen('/v1/auth/otp/verify', { phone: body.phone, code: body.code, factory_id: body.factory_id ?? null });
  return finish(status, data);
}

export async function signInWithPassword(body: { email: string; password: string; factory_id?: string | null }): Promise<SignInResult> {
  const { status, data } = await postOpen('/v1/auth/app-login', { email: body.email, password: body.password, factory_id: body.factory_id ?? null });
  return finish(status, data);
}
