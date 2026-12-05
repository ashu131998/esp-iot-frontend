import { describe, expect, it } from 'vitest';

import {
  attemptView, bars, boardName, boardWifiPath, connectName, connectNeeds, minutesAgo, nameAsSeen, networkNameKey, networkRows, passwordOk,
  pollMs, RESEND, resendAfterMs, sameNetwork, savedRows, scanState, wifiProblem,
  type BoardWifi,
} from '@/lib/board-wifi';

const WIFI: BoardWifi = {
  board_id: 'cam-478998', factory_id: 'factory-01', machines: ['Dye 3'], camera: true, factory_networks: [{ ssid: 'Mill' }],
  saved: [{ ssid: 'Jio5G', own: true, open: false }, { ssid: 'Mill', own: false, open: false }],
  preferred: null, max: 8, room: 6, editable: true, reason: null, can: { connect: true, manage: false },
  status: 'current', cfg_version: 5000, online: true, ssid: 'Jio5G', rssi: -61,
  scans: true, seen: [{ ssid: 'Mill', rssi: -55, open: false }, { ssid: 'Jio5G', rssi: -61, open: false }, { ssid: 'Cafe', rssi: -80, open: true }],
  seen_at: '2026-11-20T10:00:00.000Z', scan_asked: 2, scan_done: 2, attempt: null,
};

describe('a board\'s WiFi as on a phone', () => {
  it('asks its factory\'s page, or ops for our super admin', () => {
    expect(boardWifiPath({ factoryId: 'factory-01' }, 'cam-478998')).toBe('/v1/factories/factory-01/boards/cam-478998/wifi');
    expect(boardWifiPath(null, 'revb 1')).toBe('/v1/admin/boards/revb%201/wifi');
  });

  it('signal bars as a phone draws them', () => {
    expect([-50, -60, -61, -70, -71, -80, -81, -95].map(bars)).toEqual([4, 4, 3, 3, 2, 2, 1, 1]);
    expect([null, undefined, 0, 5].map(bars)).toEqual([0, 0, 0, 0]);
  });

  it('the list: the one it is on first, then by signal; saved ones marked; each once', () => {
    const rows = networkRows({ ...WIFI, seen: [...WIFI.seen, { ssid: 'Mill', rssi: -90, open: false }] });
    expect(rows.map((r) => [r.ssid, r.connected, r.saved?.own ?? null])).toEqual([
      ['Jio5G', true, true], ['Mill', false, false], ['Cafe', false, null],
    ]);
  });

  it('on a network its last scan did not show: still listed first; offline: none is "connected"', () => {
    const rows = networkRows({ ...WIFI, seen: [{ ssid: 'Cafe', rssi: -80, open: true }] });
    expect(rows[0]).toEqual({ ssid: 'Jio5G', rssi: -61, open: false, connected: true, saved: WIFI.saved[0] });
    expect(networkRows({ ...WIFI, online: false }).some((r) => r.connected)).toBe(false);
    expect(networkRows({ ...WIFI, seen: [], online: false })).toEqual([]);
    expect(networkRows({ ...WIFI, seen: [], ssid: 'Hidden', saved: [] })[0]).toMatchObject({ ssid: 'Hidden', open: false, saved: null });
  });

  it('a tap: nothing on the one it is on; Connect for a saved or open one; else its password', () => {
    const [on, mill, cafe] = networkRows(WIFI);
    expect([connectNeeds(on), connectNeeds(mill), connectNeeds(cafe)]).toEqual(['none', 'connect', 'connect']);
    expect(connectNeeds({ connected: false, saved: null, open: false })).toBe('password');
  });

  it('a password the board can use: 8–63 plain characters', () => {
    expect(['1234567', '12345678', 'x'.repeat(63), 'x'.repeat(64), 'pässwört1'].map(passwordOk)).toEqual([false, true, true, false, false]);
  });

  it('its scan: older firmware cannot; under way; waiting for it to be back; done', () => {
    expect(scanState({ ...WIFI, scans: false })).toBe('unsupported');
    expect(scanState({ ...WIFI, scan_asked: 3 })).toBe('scanning');
    expect(scanState({ ...WIFI, scan_asked: 3, online: false })).toBe('waiting');
    expect(scanState(WIFI)).toBe('idle');
  });

  it('why a connect did not work, from the board\'s code', () => {
    expect([15, 202, 204, 201, 203, 205, 200, 4, 34, 250, 99].map(wifiProblem)).toEqual([
      'password', 'password', 'password', 'not-found', 'refused', 'refused', 'signal', 'signal', 'signal', 'no-internet', 'other',
    ]);
    expect([null, undefined, 0].map(wifiProblem)).toEqual([null, null, null]);
  });

  it('the switch asked for: under way until it is there, waiting while it is off, failed only when another try would not help', () => {
    expect(attemptView(WIFI)).toBeNull();
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Mill', state: 'connected', reason: null } })).toBeNull();   // the top line says so
    expect(attemptView({ ...WIFI, ssid: 'Mill', attempt: { ssid: 'Mill', state: 'trying', reason: null } })).toBeNull();   // on it already
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Mill', state: 'trying', reason: null } }))
      .toEqual({ state: 'switching', ssid: 'Mill', step: 'joining', problem: null, newPassword: false });
    expect(attemptView({ ...WIFI, status: 'waiting', attempt: { ssid: 'Mill', state: 'trying', reason: null } })?.step).toBe('sending');
    expect(attemptView({ ...WIFI, online: false, attempt: { ssid: 'Mill', state: 'trying', reason: null } })?.state).toBe('waiting');
    // a wrong password: the panel asks for the right one (its own or a new network; the factory's are its admins')
    expect(attemptView({ ...WIFI, ssid: 'Cafe', attempt: { ssid: 'Jio5G', state: 'failed', reason: 15 } })).toMatchObject({ state: 'failed', problem: 'password', newPassword: true });
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Jio5G', state: 'failed', reason: 15 } })).toBeNull();   // on it now: nothing to say
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Shop', state: 'failed', reason: 202 } })?.newPassword).toBe(true);    // a new one
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Mill', state: 'failed', reason: 15 } })?.newPassword).toBe(false);   // the factory's: its admins
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Shop', state: 'failed', reason: 250 } })).toMatchObject({ state: 'failed', problem: 'no-internet' });
    // a try that may work next time: still switching (older firmware is asked again by the panel)
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Shop', state: 'failed', reason: null } })).toMatchObject({ state: 'switching', step: 'retrying', problem: 'other' });
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Shop', state: 'failed', reason: 203 } })).toMatchObject({ state: 'switching', step: 'retrying', problem: 'refused' });
    // firmware 2.9.14 tried by itself for 10 minutes before it says so: failed
    expect(attemptView({ ...WIFI, retries: true, attempt: { ssid: 'Shop', state: 'failed', reason: 203 } })).toMatchObject({ state: 'failed', problem: 'refused' });
  });

  it('looks again every 2 s while it scans, connects or takes a change (online); else every 10 s', () => {
    expect(pollMs(WIFI)).toBe(10_000);
    expect(pollMs({ ...WIFI, scan_asked: 3 })).toBe(2_000);
    expect(pollMs({ ...WIFI, attempt: { ssid: 'Mill', state: 'trying', reason: null } })).toBe(2_000);
    expect(pollMs({ ...WIFI, status: 'waiting' })).toBe(2_000);
    expect(pollMs({ ...WIFI, status: 'waiting', online: false })).toBe(10_000);
  });

  it('looks again every 2 s while a switch is under way, a network not in range yet included', () => {
    expect(pollMs({ ...WIFI, attempt: { ssid: 'Mill', state: 'trying', reason: 201 } })).toBe(2_000);
    expect(pollMs({ ...WIFI, attempt: { ssid: 'Mill', state: 'failed', reason: 203 } })).toBe(2_000);   // tried again
    expect(pollMs({ ...WIFI, attempt: { ssid: 'Mill', state: 'failed', reason: 15 } })).toBe(10_000);   // stopped: wrong password
    expect(pollMs({ ...WIFI, online: false, attempt: { ssid: 'Mill', state: 'trying', reason: 201 } })).toBe(10_000);
  });

  // 2.9.13: an iPhone names its hotspot with a curly apostrophe; a computer types a straight one
  const CURLY = 'Ashutosh’s iPhone';
  const TYPED = "Ashutosh's iPhone";

  it('a name typed with another apostrophe is the same network: marked saved, connected by its saved name', () => {
    expect(sameNetwork(CURLY, TYPED)).toBe(true);
    expect(sameNetwork('Ashutosh‘s iPhone', TYPED)).toBe(true);
    expect(sameNetwork('Jio5G', 'jio5g')).toBe(false);   // names stay case-sensitive
    expect(sameNetwork('', '')).toBe(false);
    expect(sameNetwork(null, TYPED)).toBe(false);
    expect(networkNameKey('“Mill”')).toBe('"Mill"');
    const w = { ...WIFI, saved: [...WIFI.saved, { ssid: TYPED, own: false, open: false }], seen: [...WIFI.seen, { ssid: CURLY, rssi: -50, open: false }] };
    const row = networkRows(w).find((r) => r.ssid === CURLY)!;
    expect(row.saved?.ssid).toBe(TYPED);
    expect(connectNeeds(row)).toBe('connect');       // no password: it is saved
    expect(connectName(row)).toBe(TYPED);            // sent as it is saved
    expect(connectName({ ssid: 'Cafe', saved: null })).toBe('Cafe');
    // on it, joined by the name its scan saw
    expect(networkRows({ ...w, ssid: CURLY })[0]).toMatchObject({ ssid: CURLY, connected: true });
    // added by hand: as its last scan spells it
    expect(nameAsSeen(TYPED, w.seen)).toBe(CURLY);
    expect(nameAsSeen('Office', w.seen)).toBe('Office');
    expect(nameAsSeen('Mill', w.seen)).toBe('Mill');
  });

  it('the networks it keeps, each to connect to: the one it is on, the one chosen, how strong its last scan saw it', () => {
    expect(savedRows({ ...WIFI, preferred: 'Mill' })).toEqual([
      { ssid: 'Jio5G', own: true, open: false, connected: true, rssi: -61, chosen: false },
      { ssid: 'Mill', own: false, open: false, connected: false, rssi: -55, chosen: true },
    ]);
    expect(savedRows({ ...WIFI, online: false }).some((r) => r.connected)).toBe(false);
    expect(savedRows({ ...WIFI, seen: [] }).map((r) => r.rssi)).toEqual([null, null]);   // not seen lately: no signal shown
    expect(savedRows({ ...WIFI, saved: [{ ssid: TYPED, own: false, open: false }], seen: [{ ssid: CURLY, rssi: -48, open: false }], ssid: CURLY, preferred: CURLY }))
      .toEqual([{ ssid: TYPED, own: false, open: false, connected: true, rssi: -48, chosen: true }]);
  });

  it('a switch still looking for its network (not in range yet), and one the board stopped looking for', () => {
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Mill', state: 'trying', reason: 201 } }))
      .toEqual({ state: 'switching', ssid: 'Mill', step: 'looking', problem: 'not-found', newPassword: false });
    expect(attemptView({ ...WIFI, online: false, attempt: { ssid: 'Mill', state: 'trying', reason: 201 } })?.state).toBe('waiting');
    // "not found" from any firmware: it keeps looking and switches once it sees it
    expect(attemptView({ ...WIFI, attempt: { ssid: 'Mill', state: 'failed', reason: 201 } }))
      .toEqual({ state: 'switching', ssid: 'Mill', step: 'looking', problem: 'not-found', newPassword: false });
    expect(attemptView({ ...WIFI, retries: true, attempt: { ssid: 'Mill', state: 'failed', reason: 201 } })?.step).toBe('looking');
    // a wrong password for one of its own saved under another apostrophe: a new password may fix it
    expect(attemptView({ ...WIFI, saved: [{ ssid: TYPED, own: true, open: false }], attempt: { ssid: CURLY, state: 'failed', reason: 15 } })?.newPassword).toBe(true);
  });

  it('the panel asks older firmware again: a few seconds after a try that did not work, every 30 s while nothing happens, ten times at most', () => {
    const switching = (a: BoardWifi['attempt']) => ({ ...WIFI, attempt: a });
    const tryingW = switching({ ssid: 'Mill', state: 'trying', reason: null });
    const refusedW = switching({ ssid: 'Mill', state: 'failed', reason: 203 });
    expect(resendAfterMs(tryingW, attemptView(tryingW), 0)).toBe(RESEND.whileTryingMs);
    expect(resendAfterMs(refusedW, attemptView(refusedW), 3)).toBe(RESEND.afterFailMs);
    expect(resendAfterMs(refusedW, attemptView(refusedW), RESEND.max)).toBeNull();                      // ten times at most
    const wrong = switching({ ssid: 'Mill', state: 'failed', reason: 15 });
    expect(resendAfterMs(wrong, attemptView(wrong), 0)).toBeNull();                                     // a wrong password: not again
    expect(resendAfterMs({ ...tryingW, online: false }, attemptView({ ...tryingW, online: false }), 0)).toBeNull();   // off air
    expect(resendAfterMs({ ...tryingW, scans: false }, attemptView(tryingW), 0)).toBeNull();             // firmware that cannot
    expect(resendAfterMs({ ...tryingW, can: { connect: false, manage: false } }, attemptView(tryingW), 0)).toBeNull();
    expect(resendAfterMs(WIFI, attemptView(WIFI), 0)).toBeNull();                                        // nothing under way
  });

  it('minutes since a time; a board by its machines, else its ID', () => {
    const now = Date.parse('2026-11-20T10:05:30.000Z');
    expect(minutesAgo('2026-11-20T10:00:00.000Z', now)).toBe(5);
    expect(minutesAgo('2026-11-20T10:10:00.000Z', now)).toBe(0);
    expect([minutesAgo(null, now), minutesAgo('soon', now)]).toEqual([null, null]);
    expect(boardName({ machines: ['Machine 1', 'Machine 2'], board_id: 'revb-1' })).toBe('Machine 1, Machine 2');
    expect(boardName({ machines: [], board_id: 'revb-1' })).toBe('revb-1');
    expect(boardName({ board_id: 'revb-1' })).toBe('revb-1');
  });
});
