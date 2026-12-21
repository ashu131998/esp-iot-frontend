import { describe, expect, it } from 'vitest';

import { ImsApiError, retryImsCall } from '@/lib/ims/api';
import { retryImsCall as pure } from '@/lib/ims/retry';

describe('asking the stock again after a failed call (the website and the phone app alike)', () => {
  it('never asks again after a refusal: the same answer every time', () => {
    expect(retryImsCall(0, new ImsApiError('IMS is not switched on', 403))).toBe(false);
    expect(retryImsCall(0, { status: 404 })).toBe(false);
  });

  it('asks again twice more after a network or server fault', () => {
    expect(retryImsCall(0, new TypeError('Network request failed'))).toBe(true);
    expect(retryImsCall(1, new ImsApiError('busy', 503))).toBe(true);
    expect(retryImsCall(2, new ImsApiError('busy', 503))).toBe(false);
    expect(retryImsCall(0, null)).toBe(true);
  });

  it('is the same rule where it is shared from', () => {
    expect(pure).toBe(retryImsCall);
  });
});
