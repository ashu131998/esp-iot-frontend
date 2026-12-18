/**
 * What the sign-in page says when a WhatsApp code cannot be sent, or signing in with one fails
 * (lib/sign-in-code.ts): the API's refusals in plain words, in English and in Hindi.
 */
import { describe, expect, it } from 'vitest';

import { AlertsApiError } from '@/lib/alerts-app/api';
import { hi } from '@/lib/i18n/messages/hi';
import { englishTranslator, makeTranslator } from '@/lib/i18n/translate';
import { codeSignInError, sendCodeError } from '@/lib/sign-in-code';

const t = englishTranslator.t;
const refused = (status: number, message: string, body: unknown = null) => new AlertsApiError(message, status, body);

describe('asking for a code', () => {
  it('each refusal in plain words', () => {
    expect(sendCodeError(refused(400, 'Enter a 10-digit Indian mobile number'), t)).toBe('Enter a 10-digit Indian mobile number.');
    expect(sendCodeError(refused(429, 'Wait', { retry_after: 21 }), t)).toBe('Wait 21 seconds before asking for a new code.');
    expect(sendCodeError(refused(429, 'Too many', { retry_after: 'soon' }), t)).toBe('Too many attempts. Wait a minute and try again.');
    expect(sendCodeError(refused(429, 'Too many'), t)).toBe('Too many attempts. Wait a minute and try again.');
    expect(sendCodeError(refused(503, 'off'), t)).toBe('Sign-in with WhatsApp is not set up yet. Use your email and password.');
    expect(sendCodeError(refused(502, 'meta'), t)).toBe('Could not send the code on WhatsApp. Try again, or use your email and password.');
    expect(sendCodeError(refused(403, 'Please refresh the page and try again.'), t)).toBe('Please refresh the page and try again.');
    expect(sendCodeError(new TypeError('Failed to fetch'), t)).toBe('Could not send the code. Check your connection and try again.');
  });
});

describe('signing in with a code', () => {
  it('each refusal in plain words', () => {
    expect(codeSignInError(refused(401, 'Wrong or expired code', { tries_left: 3 }), t)).toBe('Wrong code. Tries left: 3.');
    expect(codeSignInError(refused(401, 'Wrong or expired code', { tries_left: 0 }), t)).toBe('Too many wrong codes. Ask for a new code.');
    expect(codeSignInError(refused(401, 'Wrong or expired code'), t)).toBe('Wrong or expired code. Ask for a new code.');
    expect(codeSignInError(refused(429, 'Too many wrong codes. Ask for a new code.'), t)).toBe('Too many wrong codes. Ask for a new code.');
    expect(codeSignInError(refused(429, 'Too many login attempts. Try again later.'), t)).toBe('Too many attempts. Wait a minute and try again.');
    expect(codeSignInError(refused(403, 'Account disabled'), t)).toBe('This account is turned off. Ask your factory admin.');
    expect(codeSignInError(refused(403, 'Account pending approval'), t)).toBe('Your account is waiting for your factory admin to approve it.');
    expect(codeSignInError(refused(400, 'x'), t)).toBe('Enter a 10-digit Indian mobile number.');
    expect(codeSignInError(refused(500, 'Internal error'), t)).toBe('Internal error');
    expect(codeSignInError(new TypeError('Failed to fetch'), t)).toBe('Could not sign in. Check your connection and try again.');
  });

  it('in Hindi', () => {
    const th = makeTranslator(hi, 'hi').t;
    expect(codeSignInError(refused(401, 'x', { tries_left: 2 }), th)).toBe('कोड गलत है। बची कोशिशें: 2।');
    expect(sendCodeError(refused(400, 'x'), th)).toBe('10 अंकों का भारतीय मोबाइल नंबर डालें।');
  });
});
