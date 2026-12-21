/**
 * What the sign-in page says when asking for a WhatsApp code, or signing in with one, does not work
 * (components/auth/sign-in-steps.tsx). The API's refusals (query-api auth/routes.js /v1/auth/otp…)
 * become plain words in the page's language; anything else keeps the API's own message.
 */
import { AlertsApiError } from '@/lib/alerts-app/api-error';
import type { Translate } from '@/lib/i18n/translate';

type Body = { retry_after?: unknown; tries_left?: unknown } | null;

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.ceil(v) : null);

/** Asking for a code failed. */
export function sendCodeError(err: unknown, t: Translate): string {
  if (!(err instanceof AlertsApiError)) return t('Could not send the code. Check your connection and try again.');
  if (err.status === 400) return t('Enter a 10-digit Indian mobile number.');
  if (err.status === 429) {
    const wait = count((err.body as Body)?.retry_after);
    return wait ? t('Wait {n} seconds before asking for a new code.', { n: wait }) : t('Too many attempts. Wait a minute and try again.');
  }
  if (err.status === 503) return t('Sign-in with WhatsApp is not set up yet. Use your email and password.');
  if (err.status === 502) return t('Could not send the code on WhatsApp. Try again, or use your email and password.');
  return err.message;
}

/** Signing in with a code failed. */
export function codeSignInError(err: unknown, t: Translate): string {
  if (!(err instanceof AlertsApiError)) return t('Could not sign in. Check your connection and try again.');
  if (err.status === 400) return t('Enter a 10-digit Indian mobile number.');
  if (err.status === 401) {
    const left = count((err.body as Body)?.tries_left);
    if (left === null) return t('Wrong or expired code. Ask for a new code.');
    return left > 0 ? t('Wrong code. Tries left: {n}.', { n: left }) : t('Too many wrong codes. Ask for a new code.');
  }
  if (err.status === 429) {
    return /wrong codes/i.test(err.message) ? t('Too many wrong codes. Ask for a new code.') : t('Too many attempts. Wait a minute and try again.');
  }
  if (err.status === 403 && err.message === 'Account disabled') return t('This account is turned off. Ask your factory admin.');
  if (err.status === 403 && err.message === 'Account pending approval') return t('Your account is waiting for your factory admin to approve it.');
  return err.message;
}
