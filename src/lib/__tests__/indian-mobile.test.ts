/**
 * Indian mobile numbers on the page (lib/indian-mobile.ts): the API's own rule (query-api
 * auth/otp.js), so the sign-in and the Team page refuse only what the API would refuse; how a number
 * shows; a typed code's digits. Whether the sign-in starts with a number (lib/otp-sign-in.ts).
 */
import { describe, expect, it } from 'vitest';

import { codeDigits, indianMobile, localMobile, showMobile } from '@/lib/indian-mobile';
import { OTP_OFF, otpFromAnswer } from '@/lib/otp-sign-in';

describe('indianMobile: the same rule as the API', () => {
  it('the ways people type an Indian mobile number', () => {
    for (const typed of [
      '9876543210', '98765 43210', '+91 98765 43210', '+91-98765-43210', '+919876543210', '919876543210',
      '09876543210', ' (+91) 98765-43210 ', '98765.43210', 9876543210,
    ]) expect(indianMobile(typed), String(typed)).toBe('+919876543210');
    expect(indianMobile('6000000000')).toBe('+916000000000');
    expect(indianMobile('9123456789')).toBe('+919123456789');
  });

  it('not an Indian mobile number: null', () => {
    for (const typed of [
      '', '   ', null, undefined, '5876543210', '0141 2345678', '987654321', '98765432101', '+1 415 555 0100',
      '+44 7911 123456', '9876543210x', 'abcdefghij', '+91 5876543210', '++919876543210', '00919876543210',
    ]) expect(indianMobile(typed), String(typed)).toBeNull();
  });
});

describe('how a number shows', () => {
  it('"+91 98765 43210"; in a field beside "+91": "98765 43210"; anything else as it is', () => {
    expect(showMobile('+919876543210')).toBe('+91 98765 43210');
    expect(localMobile('+919876543210')).toBe('98765 43210');
    expect(showMobile('odd')).toBe('odd');
    expect(showMobile(null)).toBe('');
    expect(localMobile(null)).toBe('');
    expect(localMobile(undefined)).toBe('');
    expect(localMobile('odd')).toBe('');
  });

  it('a typed code: its digits, at most 6', () => {
    expect(codeDigits('042 913')).toBe('042913');
    expect(codeDigits('04-29-13-77')).toBe('042913');
    expect(codeDigits('ab')).toBe('');
  });
});

describe('otpFromAnswer: only the API\'s true turns it on', () => {
  it('on, on stage, or off', () => {
    expect(otpFromAnswer({ available: true, test_mode: false })).toEqual({ available: true, testMode: false });
    expect(otpFromAnswer({ available: true, test_mode: true })).toEqual({ available: true, testMode: true });
    expect(otpFromAnswer({ available: false, test_mode: true })).toEqual(OTP_OFF);
    expect(otpFromAnswer({ available: 'yes' })).toEqual(OTP_OFF);
    expect(otpFromAnswer(null)).toEqual(OTP_OFF);
    expect(otpFromAnswer(undefined)).toEqual(OTP_OFF);
  });
});
