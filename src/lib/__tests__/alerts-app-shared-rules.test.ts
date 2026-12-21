/**
 * The alerts rules moved into pure files for the phone app (mobile/) to share: the Stop summary tab (model.ts
 * stopsTab) and the reply conflicts (api-error.ts answeredAlready, alreadyGiven), for either error class.
 */
import { describe, expect, it } from 'vitest';

import { AlertsApiError, alreadyGiven, answeredAlready } from '@/lib/alerts-app/api-error';
import { INBOX_REFRESH_MS, stopsTab } from '@/lib/alerts-app/model';
import { ApiError } from '@/lib/api';

describe('stopsTab', () => {
  it('is never shown to someone who cannot change the factory', () => {
    expect(stopsTab(false, 'f1', { display: { alerts: true, 'alerts.downtime': true } })).toEqual({ factoryId: 'f1', show: false, allowed: false });
    expect(stopsTab(false, null, null)).toEqual({ factoryId: null, show: false, allowed: false });
  });

  it('shows for an admin from the first draw, before the factory is known', () => {
    expect(stopsTab(true, 'f1', null)).toEqual({ factoryId: 'f1', show: true, allowed: null });
    expect(stopsTab(true, null, null)).toEqual({ factoryId: null, show: false, allowed: null });
  });

  it('follows the factory’s switches once they are here', () => {
    expect(stopsTab(true, 'f1', { display: { alerts: true, 'alerts.downtime': true } })).toEqual({ factoryId: 'f1', show: true, allowed: true });
    expect(stopsTab(true, 'f1', { display: { alerts: true, 'alerts.downtime': false } })).toEqual({ factoryId: 'f1', show: false, allowed: false });
    expect(stopsTab(true, 'f1', { display: { alerts: false } })).toEqual({ factoryId: 'f1', show: false, allowed: false });
  });

  it('keeps the inbox refresh at 20 seconds', () => {
    expect(INBOX_REFRESH_MS).toBe(20_000);
  });
});

describe('reply conflicts', () => {
  it('reads the answer someone else gave first', () => {
    expect(answeredAlready(new AlertsApiError('Already answered', 409, { resolution: 'Mechanical fault' }))).toBe('Mechanical fault');
    expect(answeredAlready(new AlertsApiError('nope', 500, { resolution: 'x' }))).toBeNull();
  });

  it('reads a stop’s reason given first, from either error class', () => {
    const body = { error: 'given', report: { reason_label: 'Yarn breakage' } };
    expect(alreadyGiven(new ApiError('given', 409, body))).toBe('Yarn breakage');
    expect(alreadyGiven(new AlertsApiError('given', 409, body))).toBe('Yarn breakage');
    expect(alreadyGiven(new AlertsApiError('given', 409, null))).toBe('');
    expect(alreadyGiven(new AlertsApiError('nope', 404, body))).toBeNull();
    expect(alreadyGiven({ status: 409, body })).toBeNull();
    expect(alreadyGiven(null)).toBeNull();
  });
});
