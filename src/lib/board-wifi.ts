/**
 * A board's WiFi as on a phone (firmware 2.9.4): the networks it sees, the one it is on, Connect and Retry,
 * and the networks it keeps. One panel serves ops (our super admin, any board) and a factory's WiFi page
 * (everyone of the factory connects a board; its admins also add and forget networks). The server checks
 * every rule (query-api boards.js connectPlan / addPlan / forgetPlan); these shape what the panel shows.
 */
import type { ListStatus } from '@/lib/wifi';

/** A network the board keeps, by name: its own (this board only) or its factory's (every board there). */
export interface SavedNetwork {
  ssid: string;
  own: boolean;
  open: boolean;
}

/** A network in its last scan: the strongest access point of that name. */
export interface SeenNetwork {
  ssid: string;
  rssi: number;
  open: boolean;
}

/** The connect last asked for and how it went (from its heartbeats). */
export interface WifiAttempt {
  ssid: string;
  state: 'trying' | 'connected' | 'failed';
  /** Why it failed: the board's code (lib/board-wifi wifiProblem). */
  reason: number | null;
}

export interface BoardWifi {
  board_id: string;
  factory_id: string | null;
  /** The machines it measures, by name: how the factory's people know a board. */
  machines: string[];
  camera: boolean;
  /** Its factory's networks, by name. */
  factory_networks: { ssid: string }[];
  /** Every network it keeps, its own first. */
  saved: SavedNetwork[];
  /** The one it should use (a connect sets it); null: the strongest. */
  preferred: string | null;
  max: number;
  room: number;
  /** False: why, in `reason` (not claimed, no settings yet, a rescue box, no broker here). */
  editable: boolean;
  reason: string | null;
  /** What this person may do: connect (everyone of the factory), manage (its admins: add, forget). */
  can: { connect: boolean; manage: boolean };
  /** Whether it has the settings last sent (they carry its WiFi). */
  status: ListStatus;
  cfg_version: number;
  online: boolean;
  /** The network it is on (or was last on) and the signal. */
  ssid: string | null;
  rssi: number | null;
  /** Its firmware scans and connects when asked (2.9.4+). */
  scans: boolean;
  /** Its firmware keeps at a switch by itself, 15 s apart for 10 minutes (2.9.14+); absent from older servers. */
  retries?: boolean;
  seen: SeenNetwork[];
  seen_at: string | null;
  scan_asked: number;
  scan_done: number;
  attempt: WifiAttempt | null;
}

/** Where the panel's requests go: a factory's WiFi page (its people), or ops (null: our super admin). */
export type WifiScope = { factoryId: string } | null;

export type BoardWifiAction = 'scan' | 'connect' | 'retry' | 'add' | 'forget';

export function boardWifiPath(scope: WifiScope, boardId: string): string {
  const board = encodeURIComponent(boardId);
  return scope
    ? `/v1/factories/${encodeURIComponent(scope.factoryId)}/boards/${board}/wifi`
    : `/v1/admin/boards/${board}/wifi`;
}

/** Signal bars as a phone draws them: 4 strong … 1 very weak; 0 none. */
export function bars(rssi: number | null | undefined): 0 | 1 | 2 | 3 | 4 {
  if (rssi === null || rssi === undefined || rssi >= 0) return 0;
  if (rssi >= -60) return 4;
  if (rssi >= -70) return 3;
  if (rssi >= -80) return 2;
  return 1;
}

/**
 * A network's name as people type it and as a phone shows it are the same network (firmware 2.9.13 joins
 * either): an iPhone names its hotspot "Ashutosh’s iPhone" with a curly apostrophe, a computer's keyboard
 * types "Ashutosh's iPhone". Apostrophe-like characters count as ', curly double quotes as "; nothing else
 * changes (names stay case-sensitive). query-api boards.js and the firmware's wifi_pick.h keep the same rule.
 */
export function networkNameKey(name: string): string {
  return name.replace(/[‘’ʼ`´′]/g, "'").replace(/[“”]/g, '"');
}

export function sameNetwork(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return a === b || networkNameKey(a) === networkNameKey(b);
}

/** The saved network of that name: the very name first, then the same name typed another way. */
function savedNamed(saved: SavedNetwork[], ssid: string): SavedNetwork | null {
  return saved.find((n) => n.ssid === ssid) ?? saved.find((n) => sameNetwork(n.ssid, ssid)) ?? null;
}

export interface NetworkRow {
  ssid: string;
  rssi: number | null;
  open: boolean;
  /** It is on this one now. */
  connected: boolean;
  saved: SavedNetwork | null;
}

/** The phone-style list: the one it is on first, then the others by signal; each network once. */
export function networkRows(w: Pick<BoardWifi, 'seen' | 'saved' | 'online' | 'ssid' | 'rssi'>): NetworkRow[] {
  const on = w.online ? w.ssid : null;
  const rows: NetworkRow[] = [];
  for (const n of w.seen) {
    if (rows.some((r) => r.ssid === n.ssid)) continue;
    rows.push({ ssid: n.ssid, rssi: n.rssi, open: n.open, connected: sameNetwork(n.ssid, on), saved: savedNamed(w.saved, n.ssid) });
  }
  if (on && !rows.some((r) => sameNetwork(r.ssid, on))) {   // on it, but not in the last scan (an older list)
    const saved = savedNamed(w.saved, on);
    rows.push({ ssid: on, rssi: w.rssi, open: saved?.open ?? false, connected: true, saved });
  }
  return rows.sort((a, b) => Number(b.connected) - Number(a.connected) || (b.rssi ?? -999) - (a.rssi ?? -999));
}

/** The name a connect sends: a saved network's own spelling (it needs no password then), else the name as seen. */
export function connectName(row: Pick<NetworkRow, 'ssid' | 'saved'>): string {
  return row.saved?.ssid ?? row.ssid;
}

export interface SavedRow extends SavedNetwork {
  /** It is on this one now. */
  connected: boolean;
  /** Its last scan saw it, and how strong. */
  rssi: number | null;
  /** The one it was asked to connect to. */
  chosen: boolean;
}

/**
 * The networks it keeps, each with a way to connect to it (firmware 2.9.4+; 2.9.13 looks for one that is
 * not in range every 15 s for 10 minutes, then every 2 minutes, and switches when it sees it): a phone's
 * hotspot can be chosen before it is switched on.
 */
export function savedRows(w: Pick<BoardWifi, 'saved' | 'seen' | 'online' | 'ssid' | 'preferred'>): SavedRow[] {
  return w.saved.map((n) => {
    const seen = w.seen.filter((s) => sameNetwork(s.ssid, n.ssid)).map((s) => s.rssi);
    return {
      ...n,
      connected: w.online && sameNetwork(n.ssid, w.ssid),
      rssi: seen.length > 0 ? Math.max(...seen) : null,
      chosen: sameNetwork(n.ssid, w.preferred),
    };
  });
}

/** A typed name as the board's last scan spells it (its apostrophes), else as typed. */
export function nameAsSeen(name: string, seen: SeenNetwork[]): string {
  return seen.find((s) => s.ssid === name)?.ssid ?? seen.find((s) => sameNetwork(s.ssid, name))?.ssid ?? name;
}

/** What a tap on a network asks for: nothing (it is on it), Connect at once (saved, or open), or its password. */
export function connectNeeds(row: Pick<NetworkRow, 'connected' | 'saved' | 'open'>): 'none' | 'connect' | 'password' {
  if (row.connected) return 'none';
  if (row.saved || row.open) return 'connect';
  return 'password';
}

/** A password the board can use: 8–63 plain characters. */
export function passwordOk(pass: string): boolean {
  return pass.length >= 8 && pass.length <= 63 && /^[\x20-\x7e]+$/.test(pass);
}

/** Where its scan stands: its firmware cannot, under way, waiting for it to be back, or done. */
export function scanState(w: Pick<BoardWifi, 'scans' | 'scan_asked' | 'scan_done' | 'online'>): 'unsupported' | 'scanning' | 'waiting' | 'idle' {
  if (!w.scans) return 'unsupported';
  if (w.scan_asked > w.scan_done) return w.online ? 'scanning' : 'waiting';
  return 'idle';
}

/** Why a connect did not work (ESP-IDF reasons; 250: joined, but no server through it), translated where shown. */
export type WifiProblem = 'password' | 'not-found' | 'refused' | 'signal' | 'no-internet' | 'other';

export function wifiProblem(code: number | null | undefined): WifiProblem | null {
  if (code === null || code === undefined || code === 0) return null;
  if (code === 15 || code === 202 || code === 204) return 'password';
  if (code === 201) return 'not-found';
  if (code === 203 || code === 205) return 'refused';
  if (code === 200 || code === 4 || code === 34) return 'signal';
  if (code === 250) return 'no-internet';
  return 'other';
}

/** A try that will not work however often it is made: a wrong password, a network without the internet. */
export function definitiveProblem(p: WifiProblem | null): boolean {
  return p === 'password' || p === 'no-internet';
}

export interface AttemptView {
  /**
   * switching: under way, and the panel says so until the board is on the network (`step`: what it is at);
   * waiting: it is off, it switches when back; failed: it stopped, for a reason another try would not change
   * (a wrong password, no internet through it): it is on a network that works.
   */
  state: 'switching' | 'waiting' | 'failed';
  ssid: string;
  /** sending: its settings not taken yet; looking: it does not see the network yet; joining; retrying: a try did not work. */
  step: 'sending' | 'looking' | 'joining' | 'retrying' | null;
  problem: WifiProblem | null;
  /** A new password may fix it: a wrong one for a network of its own (or a new one); the factory's are fixed by its admins. */
  newPassword: boolean;
}

/**
 * The switch asked for, while there is something to say about it. On the network already: nothing (the top
 * line says where it is). A try that did not work for a reason that may pass (not in range yet, the router
 * busy, a weak signal) is still switching: the board tries again (firmware 2.9.14 by itself; the panel asks
 * older firmware again while it is open).
 */
export function attemptView(w: Pick<BoardWifi, 'attempt' | 'online' | 'saved' | 'ssid' | 'status' | 'retries'>): AttemptView | null {
  const a = w.attempt;
  if (!a || a.state === 'connected') return null;
  if (w.online && sameNetwork(w.ssid, a.ssid)) return null;
  if (!w.online) return { state: 'waiting', ssid: a.ssid, step: null, problem: null, newPassword: false };
  const problem = wifiProblem(a.reason);
  if (a.state === 'trying') {
    const step = w.status === 'waiting' ? 'sending' : problem === 'not-found' ? 'looking' : 'joining';
    return { state: 'switching', ssid: a.ssid, step, problem: step === 'looking' ? problem : null, newPassword: false };
  }
  const why = problem ?? 'other';
  // not in range: every firmware keeps looking for it and switches once it sees it
  if (why === 'not-found') return { state: 'switching', ssid: a.ssid, step: 'looking', problem: why, newPassword: false };
  // a try that may work next time: older firmware is asked again by the panel; 2.9.14 stopped only after 10 minutes of tries
  if (!definitiveProblem(why) && !w.retries) {
    return { state: 'switching', ssid: a.ssid, step: 'retrying', problem: why, newPassword: false };
  }
  const saved = savedNamed(w.saved, a.ssid);
  return { state: 'failed', ssid: a.ssid, step: null, problem: why, newPassword: why === 'password' && (!saved || saved.own) };
}

/** How often the panel asks the board again, at most, while it is open and the switch has not happened. */
export const RESEND = { afterFailMs: 5_000, whileTryingMs: 30_000, max: 10 } as const;

/**
 * When to send the switch again, counted from when it was last sent (null: not again). Older firmware (before
 * 2.9.14) stops after one try that did not work and looks again only every 5 minutes; a switch asked from the
 * panel is sent again a few seconds after such a try, or every 30 s while nothing happens, at most RESEND.max
 * times. Never for a wrong password or no internet, nor while it is off air.
 */
export function resendAfterMs(
  w: Pick<BoardWifi, 'attempt' | 'online' | 'can' | 'scans'>,
  view: AttemptView | null,
  resends: number,
): number | null {
  if (!view || view.state !== 'switching' || !w.online || !w.can.connect || !w.scans || resends >= RESEND.max) return null;
  return w.attempt?.state === 'failed' ? RESEND.afterFailMs : RESEND.whileTryingMs;
}

/** How often to look again: every 2 s while it is busy (a scan, a switch, a change) and online; else every 10 s. */
export function pollMs(w: Pick<BoardWifi, 'online' | 'scans' | 'scan_asked' | 'scan_done' | 'attempt' | 'status' | 'saved' | 'ssid' | 'retries'>): number {
  if (!w.online) return 10_000;
  const busy = scanState(w) === 'scanning' || attemptView(w)?.state === 'switching' || w.status === 'waiting';
  return busy ? 2_000 : 10_000;
}

/** Whole minutes since `iso` (null: unknown). */
export function minutesAgo(iso: string | null | undefined, nowMs: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((nowMs - t) / 60_000));
}

/** A board as its factory's people know it: by the machines it measures, else by its ID. */
export function boardName(b: { machines?: string[] | null; board_id: string }): string {
  return b.machines && b.machines.length > 0 ? b.machines.join(', ') : b.board_id;
}
