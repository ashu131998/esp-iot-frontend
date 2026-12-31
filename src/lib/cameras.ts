/**
 * A factory's lidar monitors (the Lidar monitoring page, called Cameras until 2026-12-29: a camera and a laser in one
 * box; query-api src/cam-routes.js; firmware target "cam"): each one's last picture,
 * its live view (lib/live.ts), and what it saw with the pictures. Since firmware 2.9.8 a camera is a gate camera: it
 * sends a picture of whatever moves in front of it, and a pretrained AI model on the server tells a truck in it
 * (query-api src/vision), which alerts the factory's admins unless switched off for that camera. It told a hand too
 * until 2026-12-24: the hands it saw before then are still listed. Firmware 2.9.6 told "something in front of the
 * camera" itself. The dye bottles the cameras began with were dropped (2026-11).
 *
 * Measuring (2026-12-24): a camera switched to it has each routine or asked-for picture looked at on the server for
 * the thing lying under it; the page draws its outline on the picture and says its length and width.
 *
 * Pure, so tested: the words of the page.
 */
import type { Tone } from '@/components/ui/simple';
import type { CameraUse } from '@/lib/camera-use';
import type { Translate, TranslatePlural } from '@/lib/i18n/translate';
import type { TruckEntry } from '@/lib/truck-entry';

export type PictureKind = 'alert' | 'snap' | 'periodic' | 'motion';

/** The camera's own settings (the firmware's "cam" object), as the server keeps them. */
export interface CamSettings {
  exposure: number;
  gain: number;
  flip: boolean;
  mirror: boolean;
  /** A picture this often (seconds); 0: only on events and requests. */
  pic_every_s: number;
  snap: number;
  /** Its white balance fixed (firmware 2.12.0): the three gains it was given; left out: its own, picture by picture. */
  wb?: number[];
}

/** Why a camera's white could not be set. */
export type WhiteProblem = 'too_dark' | 'too_bright' | 'not_plain' | 'out_of_range' | 'no_settle' | 'no_answer';

/**
 * A camera's white balance (firmware 2.12.0): its own, picture by picture ("auto"); being set from the white sheet
 * under it (which picture of how many at most); set, with fixed gains; or not set, and why (`fixed`: it is back on
 * the colours fixed before, not on its own).
 */
export type CamWhite =
  | { state: 'auto' }
  | { state: 'setting'; round: number; rounds: number; started_at: string | null }
  | { state: 'set'; gains: number[]; off: number | null; set_at: string | null }
  | { state: 'failed'; problem: WhiteProblem | string; at: string | null; fixed: boolean };

export interface CamPicture {
  id: number;
  kind: PictureKind;
  slot: string | null;
  state: string | null;
  ev: number | null;
  taken_at: string;
  width: number | null;
  height: number | null;
  bytes: number;
  /**
   * A small copy sent ahead of a picture asked for (firmware 2.10.5, a camera with large pictures): it is on the
   * page a second after it was taken, and its full-size picture replaces it about ten seconds later.
   */
  preview?: boolean;
  /** Its laser's reading with this picture, in millimetres (a server from before 2026-12-29 sends none); null: it has no laser, or read nothing. */
  distance_mm?: number | null;
}

/** What a camera measures: anything that stands out from its surroundings, or a stone of one material. */
export type MeasuredThing = 'any' | 'stone';
export const MEASURED_THINGS: readonly MeasuredThing[] = ['any', 'stone'];

/** The side of the picture the wall is on, for a monitor that hangs on the wall above a gate. */
export type GateWall = 'right' | 'left';
export const GATE_WALLS: readonly GateWall[] = ['right', 'left'];
/**
 * Which way a trolley rolls when it goes IN, to the machine, as a monitor above a gate sees it (2026-12-30): towards the
 * wall it hangs on and under it, or out from under that wall and away from it. One rolling the other way is rolling
 * out: cut marble, which is not put in the machine's queue. A server from before this says nothing: towards the wall.
 */
export type GateInwards = 'wall' | 'away';
export const GATE_INWARDS: readonly GateInwards[] = ['wall', 'away'];

/** A monitor above a gate: the column under its lens (a share of the picture's width) and the wall's side. */
export interface CamGate {
  line: number;
  wall: GateWall;
  inwards?: GateInwards;
}

/** A camera's measuring settings, as the server keeps them (never sent to the camera). */
export interface CamMeasure {
  on: boolean;
  thing: MeasuredThing;
  /** From the lens to the top of the thing, typed in (a camera with a laser sends its own with each picture). */
  distance_mm: number | null;
  /** The camera's height above what the thing stands on: gives the thing's height. Above a gate: its laser's reading of the empty trolley bed. */
  mount_mm: number | null;
  /**
   * Set for a monitor that hangs on the wall above a gate and looks straight down (a server from before 2026-12-29
   * sends none): the wall hides half of each picture, so a trolley's pictures are joined into one long picture and
   * its blocks counted and measured on that. They show on its machine's page.
   */
  gate?: CamGate | null;
  /** The lens constant (a share of the picture's width), set by calibration; null until then. */
  lens: number | null;
  calibrated_at: string | null;
}

/** Why a picture gave no outline. */
export type MeasureProblem = 'no_outline' | 'not_in_view' | 'no_four_sides' | 'too_small';

/** What a camera's newest picture showed: the thing's four corners on the picture and its sizes, or why none. */
export interface CamMeasurement {
  picture_id: number;
  taken_at: string;
  /** The measured picture's size, in pixels: the corners are in these. */
  width: number;
  height: number;
  /** [x, y] of each corner, clockwise from the top left; null when there is no outline. */
  corners: [number, number][] | null;
  length_px: number | null;
  width_px: number | null;
  fit: number | null;
  problem: MeasureProblem | string | null;
  /** Null: not known (no outline, no distance, or the scale not set yet). Never 0. */
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  distance_mm: number | null;
  /** Where the distance came from: the camera's own laser, or the one typed in. */
  distance_from: 'camera' | 'setting' | null;
}

export interface Camera {
  board_id: string;
  line_id: string;
  /** The machine it is at (alerts name it); null until set on the page. */
  machine_id: string | null;
  machine_name: string | null;
  online: boolean;
  last_beat_at: string | null;
  /** The camera module's own word in its heartbeats ("ok", or what failed). */
  camera: string | null;
  /** Something is in front of it now (firmware 2.9.6; a gate camera's movement is not shown). */
  view: 'blocked' | 'clear';
  fw: string | null;
  cfg_version: number;
  settings: CamSettings;
  /** A truck it sees (2.9.6: something in front of it) alerts the factory's admins. */
  view_alert: boolean;
  /** What it is for: a gangsaw's trolleys or trucks; null or left out: nobody has said (lib/camera-use.ts). */
  use?: CameraUse | null;
  last_picture: CamPicture | null;
  /** Its measuring settings (a server from before 2026-12-24 sends none: not measuring). */
  measure?: CamMeasure;
  /** What its newest picture showed (null: that picture was not measured, or it does not measure). */
  last_measurement?: CamMeasurement | null;
  /** How its white balance stands (a server from before 2026-12-25 sends none: its own). */
  white?: CamWhite;
}

export interface CamerasResponse {
  cameras: Camera[];
}

/**
 * What a camera saw, with its picture when one arrived: a truck the model found (state "truck"; until 2026-12-24 a
 * hand too, state "hand": those stay listed), or, from firmware 2.9.6, something in front of it (blocked) and the
 * view clear again (ok).
 */
export interface CameraEvent {
  id: string | number;
  slot: string;
  state: string;
  prev: string | null;
  ev: number | null;
  occurred_at: string;
  picture_id: number | null;
  /**
   * A truck: what the checking model made of it when it came. `yes`: it saw a truck too. `unsure`, `failed`: it was not
   * sure, or gave no answer: the truck is our own model's word alone, to be looked at. Absent or null: nothing checked it.
   */
  checked?: 'yes' | 'unsure' | 'failed' | null;
  /** A truck's: what its workers said of it, from the page behind their WhatsApp message (lib/link-pages/truck.ts); null: nobody has. */
  entry?: TruckEntry | null;
}

/** A truck that only our own model saw (the checking model was not sure, or gave no answer): somebody should look. */
export const toBeChecked = (e: Pick<CameraEvent, 'state' | 'checked'>): boolean => e.state === 'truck' && (e.checked === 'unsure' || e.checked === 'failed');

/**
 * What the settings pop-up sends: the camera's settings, the machine it is at, whether what it sees alerts, and its
 * measuring (the scale is not sent: calibration sets it).
 */
export interface CamSettingsBody {
  cam: Pick<CamSettings, 'flip' | 'mirror' | 'pic_every_s' | 'exposure' | 'gain'>;
  machine_id: string | null;
  view_alert: boolean;
  /** What it is for; null: not said. Left out: as it was. */
  use?: CameraUse | null;
  measure?: Pick<CamMeasure, 'on' | 'thing' | 'distance_mm' | 'mount_mm'> & {
    /** Left out: kept as it is. Null: not above a gate. The wall's side alone: the server keeps the line under the lens. */
    gate?: { wall: GateWall; inwards?: GateInwards } | null;
  };
}

export const camerasQueryKey = (factoryId: string) => ['cameras', factoryId] as const;
export const cameraEventsQueryKey = (factoryId: string, boardId: string) => ['camera-events', factoryId, boardId] as const;

/** A picture's address on this site (the proxy adds the sign-in; the API serves the JPEG). `small`: its small copy, for a list. */
export function pictureUrl(factoryId: string, boardId: string, pictureId: number, { small = false } = {}): string {
  return `/api/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/pictures/${pictureId}${small ? '?small=1' : ''}`;
}

export function cameraTitle(c: Pick<Camera, 'board_id' | 'machine_name'>, t: Translate): string {
  return c.machine_name ? t('Lidar monitor at {machine}', { machine: c.machine_name }) : t('Lidar monitor {id}', { id: c.board_id });
}

/** What a picture is: what was seen in it (an event's), a movement, one asked for, the routine one. */
export function pictureKindWord(p: Pick<CamPicture, 'kind' | 'state' | 'preview'>, t: Translate): string {
  if (p.preview) return t('Small copy: the full-size picture is on its way');
  switch (p.kind) {
    case 'alert': return p.state === 'truck' || p.state === 'hand' ? eventWords(p, t) : t('Something in front of it');
    case 'motion': return t('Movement');
    case 'snap': return t('Picture on request');
    default: return t('Routine picture');
  }
}

export function eventWords(e: { state: string | null; checked?: CameraEvent['checked'] }, t: Translate): string {
  switch (e.state) {
    case 'truck': return toBeChecked({ state: 'truck', checked: e.checked }) ? t('A truck (please check)') : t('A truck');
    case 'hand': return t('A hand in front of the camera');
    case 'blocked': return t('Something in front of the camera');
    default: return t('The view is clear again');
  }
}

export const EVENT_TONE = (e: Pick<CameraEvent, 'state'>): Tone => {
  switch (e.state) {
    case 'truck': return 'warn';
    case 'hand':
    case 'blocked': return 'bad';
    default: return 'good';
  }
};

/** How often a camera sends a picture: the choices offered (seconds; 0 = only on events and requests). */
export const PICTURE_EVERY = [0, 300, 600, 1800, 3600] as const;

export function pictureEveryWord(s: number, t: Translate, tn: TranslatePlural): string {
  if (s <= 0) return t('Only when something happens or I ask');
  if (s < 3600) return tn(Math.round(s / 60), 'Every minute', 'Every {count} minutes', { count: Math.round(s / 60) });
  return tn(Math.round(s / 3600), 'Every hour', 'Every {count} hours', { count: Math.round(s / 3600) });
}

export interface Words {
  tone: Tone;
  badge?: number;
  title: string;
  subtitle: string;
}

/** The one sentence to read first, worst thing first: something in front of a monitor, a monitor off, all well. */
export function summaryWords(cameras: Camera[], t: Translate, tn: TranslatePlural): Words {
  if (cameras.length === 0) {
    return { tone: 'idle', title: t('No lidar monitor yet'), subtitle: t('Once a lidar monitor is added to this factory, it shows here.') };
  }
  const names = (list: Camera[]) => list.map((c) => cameraTitle(c, t)).join(', ');
  const blocked = cameras.filter((c) => c.online && c.view === 'blocked');
  if (blocked.length > 0) {
    return {
      tone: 'bad',
      badge: blocked.length,
      title: tn(blocked.length, 'Something is in front of {count} lidar monitor', 'Something is in front of {count} lidar monitors', { count: blocked.length }),
      subtitle: t('{names}: check that nobody is blocking it.', { names: names(blocked) }),
    };
  }
  const offline = cameras.filter((c) => !c.online);
  if (offline.length > 0) {
    return {
      tone: 'warn',
      badge: offline.length,
      title: tn(offline.length, '{count} lidar monitor is offline', '{count} lidar monitors are offline', { count: offline.length }),
      subtitle: t('{names}: check its power and WiFi.', { names: names(offline) }),
    };
  }
  return {
    tone: 'good',
    title: tn(cameras.length, 'The lidar monitor is on', 'All {count} lidar monitors are on', { count: cameras.length }),
    subtitle: t('Open one to watch it live, or look back at what it saw.'),
  };
}

// --- measuring ---------------------------------------------------------------------------------------------------

const NOT_MEASURING: CamMeasure = { on: false, thing: 'any', distance_mm: null, mount_mm: null, lens: null, calibrated_at: null, gate: null };

/** A camera's measuring settings, or "not measuring" when the server sent none, or it is for trucks (which measures nothing, whatever they say). */
export function measureOf(c: Pick<Camera, 'measure' | 'use'>): CamMeasure {
  return c.use === 'truck' || !c.measure ? NOT_MEASURING : c.measure;
}

/** Its gate settings when it measures above a gate (the server's own rule: measuring on, and a gate set); else null. */
export function gateOf(c: Pick<Camera, 'measure' | 'use'>): CamGate | null {
  const m = measureOf(c);
  return m.on && m.gate ? m.gate : null;
}

export function gateInwardsWord(inwards: GateInwards, t: Translate): string {
  return inwards === 'away' ? t('Out from under the wall, away from it') : t('Towards the wall, and under it');
}

export function gateWallWord(wall: GateWall, t: Translate): string {
  return wall === 'left' ? t('On the left of the picture') : t('On the right of the picture');
}

/** What the laser read with a picture ("The laser read 143.2 in"); null: no reading came with it. */
export function laserWord(p: Pick<CamPicture, 'distance_mm'> | null | undefined, t: Translate): string | null {
  const distance = sizeWord(p?.distance_mm, t);
  return distance ? t('The laser read {distance}', { distance }) : null;
}

/** Sizes are kept in millimetres; people read and type inches (the owner, 2026-12-28: "all the reading i need them in inch, not cm"). */
export const MM_PER_INCH = 25.4;

/** A length in inches, to a tenth, without the unit ("14.0", for a column that says it). Null (unknown) stays unknown: never "0.0". */
export function inches(mm: number | null | undefined): string | null {
  if (mm === null || mm === undefined || !Number.isFinite(mm)) return null;
  const n = Math.round((mm / MM_PER_INCH) * 10) / 10;
  return n > 0 ? n.toFixed(1) : null;
}

/** A length with its unit: "14.0 in". */
export function sizeWord(mm: number | null | undefined, t: Translate): string | null {
  const n = inches(mm);
  return n === null ? null : t('{n} in', { n });
}

/** The sizes of one thing: "14.0 × 10.2 × 11.8 in", without a height that is not known; null without a length or a width. */
export function sizesWord(m: { length_mm: number | null; width_mm: number | null; height_mm: number | null }, t: Translate): string | null {
  const [length, width, height] = [inches(m.length_mm), inches(m.width_mm), inches(m.height_mm)];
  return length && width ? t('{n} in', { n: [length, width, height].filter(Boolean).join(' × ') }) : null;
}

/**
 * Inches typed into a form, as whole millimetres; empty or not a positive number: null. `kept`: the millimetres the
 * form was opened with: a box left as it was keeps them, not what its rounded inches come to.
 */
export function inToMm(text: string, kept: number | null = null): number | null {
  const typed = String(text).trim().replace(',', '.');
  if (kept !== null && typed === mmToIn(kept)) return kept;
  const n = Number(typed);
  return typed !== '' && Number.isFinite(n) && n > 0 ? Math.round(n * MM_PER_INCH) : null;
}

/** Millimetres as the inches a form shows ("6", "78.7"); null: empty. */
export function mmToIn(mm: number | null | undefined): string {
  return mm === null || mm === undefined ? '' : String(Math.round((mm / MM_PER_INCH) * 10) / 10);
}

/** The outline as an SVG polygon's points, in the measured picture's own pixels ("28,54.5 571.1,27.2 ..."). */
export function outlinePoints(m: Pick<CamMeasurement, 'corners'> | null | undefined): string | null {
  if (!m?.corners || m.corners.length !== 4) return null;
  return m.corners.map(([x, y]) => `${x},${y}`).join(' ');
}

export function measuredThingWord(thing: MeasuredThing, t: Translate): string {
  return thing === 'stone' ? t('Stone: a block or slab of one material') : t('Anything: a box, a thing of several colours');
}

/** Why a picture gave no size, in words that say what to do about it. */
export function measureProblemWord(problem: string | null, t: Translate): string {
  switch (problem) {
    case 'not_in_view': return t('Not measured: it is not wholly in the picture. All four sides must be inside it.');
    case 'no_four_sides': return t('Not measured: no four straight sides found. Keep it under the middle of the picture, on its own and wholly in view.');
    case 'too_small': return t('Not measured: it is too small in the picture. Bring the camera closer.');
    default: return t('Nothing to measure in this picture: nothing stands out under the camera, or it fills the whole picture.');
  }
}

export interface MeasureWords {
  tone: Tone;
  /** The sizes ("7.3 × 5.3 in"), or the one sentence that says why there are none. */
  title: string;
  /** What the sizes are and how they were got; absent when the title says it all. */
  subtitle?: string;
}

/**
 * What a measuring camera's newest picture showed, for the line under the picture; null for a camera that does not
 * measure. In order: its sizes; an outline with no scale yet (what is still to set); no outline (why); not measured.
 */
export function measurementWords(c: Pick<Camera, 'measure' | 'use' | 'last_measurement' | 'last_picture'>, t: Translate): MeasureWords | null {
  const measure = measureOf(c);
  if (!measure.on) return null;
  if (measure.gate) {
    // above a gate no single picture is measured: a trolley's pictures are, joined, and its blocks are on its machine's page
    return {
      tone: 'idle',
      title: t('Each trolley that rolls under it is counted and measured. Its blocks are on its machine\'s page.'),
      subtitle: laserWord(c.last_picture, t) ?? undefined,
    };
  }
  const m = c.last_measurement ?? null;
  if (!c.last_picture) return { tone: 'idle', title: t('No picture to measure yet: ask for one with Take a picture.') };
  if (c.last_picture.preview) return { tone: 'idle', title: t('It is measured when the full-size picture arrives, in a few seconds.') };
  if (!m || m.picture_id !== c.last_picture.id) return { tone: 'idle', title: t('This picture has not been measured yet.') };
  if (!m.corners) return { tone: 'warn', title: measureProblemWord(m.problem, t) };
  const sizes = sizesWord(m, t);
  if (!sizes) {
    return {
      tone: 'warn',
      title: m.distance_mm === null
        ? t('Outline found. Set the distance to it in Settings to get its size.')
        : t('Outline found. Set the scale once in Settings, from one thing whose length you know, to get its size.'),
    };
  }
  const from = m.distance_from === 'camera'
    ? t('Distance {distance}, read by the camera', { distance: sizeWord(m.distance_mm, t) ?? '' })
    : t('Distance {distance}, as typed in Settings', { distance: sizeWord(m.distance_mm, t) ?? '' });
  return { tone: 'good', title: sizes, subtitle: `${inches(m.height_mm) ? t('Length × width × height') : t('Length × width')} · ${from}` };
}

/** How a camera's white balance stands; a server that says nothing of it: the camera's own. */
export function whiteOf(c: Pick<Camera, 'white'>): CamWhite {
  return c.white ?? { state: 'auto' };
}

/** Is a fixed white in use (so "Back to automatic" has something to undo)? */
export function whiteFixed(c: Pick<Camera, 'white' | 'settings'>): boolean {
  const w = whiteOf(c);
  return w.state === 'set' || (w.state === 'failed' && w.fixed) || Array.isArray(c.settings?.wb);
}

/**
 * Can this camera's white be fixed? Its software must know how: 2.12 on. One that has not said which it runs (never
 * seen) is taken as able: the server says "did not answer" if it is not.
 */
export function canSetWhite(fw: string | null | undefined): boolean {
  const m = /^(\d+)\.(\d+)\./.exec(fw ?? '');
  if (!m) return true;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major > 2 || (major === 2 && minor >= 12);
}

export interface WhiteWords {
  tone: 'idle' | 'busy' | 'good' | 'warn';
  title: string;
}

/** Why a camera's white was not set, as a sentence. */
export function whiteProblemWord(problem: string | null | undefined, t: Translate): string {
  switch (problem) {
    case 'too_dark': return t('Not fixed: the white sheet came out too dark. Give it more light and try again.');
    case 'too_bright': return t('Not fixed: the white sheet came out burnt white. Give it less light and try again.');
    case 'not_plain': return t('Not fixed: no plain white sheet lay under the middle of the picture.');
    case 'out_of_range': return t('Not fixed: this light is too coloured to correct.');
    case 'no_settle': return t('Not fixed: the colours did not settle. Keep the light steady and try again.');
    case 'no_answer': return t('Not fixed: the camera did not answer. See that it is on and try again.');
    default: return t('Not fixed. Try again.');
  }
}

/** How a camera's white stands, for the line in its settings. `when`: a time as the page writes it. */
export function whiteWords(c: Pick<Camera, 'white'>, t: Translate, when: (iso: string) => string): WhiteWords {
  const w = whiteOf(c);
  if (w.state === 'setting') {
    return { tone: 'busy', title: t('Fixing the colours: picture {n} of at most {max}. Leave the white sheet under the camera.', { n: w.round, max: w.rounds }) };
  }
  if (w.state === 'set') {
    return {
      tone: 'good',
      title: w.set_at
        ? t('Fixed on {time}: every picture now has true colours, the same in each. Fix them again if the lamp is changed.', { time: when(w.set_at) })
        : t('Fixed: every picture now has true colours, the same in each. Fix them again if the lamp is changed.'),
    };
  }
  if (w.state === 'failed') {
    return { tone: 'warn', title: `${whiteProblemWord(w.problem, t)} ${w.fixed ? t('It is on the colours fixed before.') : t('It is on automatic.')}` };
  }
  return { tone: 'idle', title: t('Automatic: the camera guesses the colour of the light for each picture, so pictures can come out green and differ from one to the next.') };
}

/** Can the scale be set from the camera's newest picture? Its outline and a distance are needed. */
export function canCalibrate(c: Pick<Camera, 'measure' | 'use' | 'last_measurement' | 'last_picture'>): boolean {
  const m = c.last_measurement ?? null;
  return measureOf(c).on && Boolean(m?.corners) && m?.picture_id === c.last_picture?.id && (m?.distance_mm ?? null) !== null;
}
