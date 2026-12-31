/**
 * A gangsaw's blocks, as its machine page shows them (query-api src/blocks.js; the owner, 2026-12-28: "on the machine
 * page, for machine gangsaw ... i need table, showing its production, in queue block, produced block, time of picture
 * clicked and picture used for measurement"). A block is what passed under the gate camera's laser: from then on it is
 * in the queue, until somebody says it is produced. Each row can be edited (a size typed in by hand, when it was
 * produced) and deleted; put back, it is where it was. Sizes come in millimetres and are shown in inches (lib/cameras.ts).
 *
 * Marble that is cut already never belongs in the queue (the owner, 2026-12-30): a trolley that has passed is in it only
 * once its photos are read, and where the count is not sure which it is, somebody says so with one tap, for the whole
 * trolley. All that were taken for cut marble in the last days are listed at the end of the table, to be put back.
 *
 * A block can be added by hand (the owner, 2026-12-30: "add block is necessary to even add full block, we cant always rely
 * on automation"): one no camera told of, with a camera or without, or one more of a trolley that passed.
 *
 * Pure, so tested: the words of the table, and what an edit sends.
 */
import { inToMm, mmToIn, sizesWord } from '@/lib/cameras';
import type { Translate } from '@/lib/i18n/translate';
import { APP_TZ } from '@/lib/shifts';

export type BlockState = 'queue' | 'produced';

/** A size in millimetres; the height may be unknown (null). */
export interface BlockSize { length_mm: number; width_mm: number; height_mm: number | null }

export interface BlockPhoto {
  id: number;
  /** The camera it is from: of a block added by hand to a trolley, that trolley's (a server from before leaves it out: the block's own). */
  camera_id?: string;
  /** When it was taken, by the camera's own clock. */
  taken_at: string;
  /** Its size in pixels: the corners are in these. */
  width: number | null;
  height: number | null;
  /** The four corners its size was measured by; null when it gave none. */
  corners: [number, number][] | null;
  /** It is the whole trolley, joined from the photos of its pass (a server from before leaves it out). */
  joined?: boolean;
}

export interface Block {
  /** Which it is: the camera's own number for it, on that camera; one added by hand has a number of its own, on `hand`. */
  camera_id: string;
  number: number;
  /** Somebody added it. */
  by_hand?: boolean;
  /** Added to this trolley, which passed a camera: it came with that, and the photo is that trolley's. null: to none. */
  trolley?: TrolleyId | null;
  /** Several on one trolley (the owner, 2026-12-29): which of them, the first under the gate 1, and of how many. A server from before leaves them out: one. */
  n?: number;
  of?: number;
  /**
   * Its trolley's whole load as the camera measured it, from the first block's front edge to the last one's back edge,
   * however many blocks were counted on it (the owner, 2026-12-31: "even if trolley is not counted right still ill get
   * combined length and breadth right?"). null: not known; a server from before leaves it out.
   */
  load?: { length_mm: number; width_mm: number; about: boolean } | null;
  /** Its trolley is still being counted: it is not in the queue yet (queueOf). */
  counting?: boolean;
  /** Counted, and nothing was seen on it; the count is one to look at. */
  empty?: boolean;
  /** Why somebody should look at the count (the owner: "mark it in the ui dashboard"), until something is done with the block. */
  check?: string[];
  /** The size is rough. */
  about?: boolean;
  /** When its end had passed the camera, or when it came as somebody said who added it; null: not known. */
  passed_at: string | null;
  /** The photo the camera's size came from; when it gave none (`measured` false) one from the middle, to see what it was. */
  photo: BlockPhoto | null;
  /** Its size: the one typed in by hand if there is one (`edited`), else the camera's. Null: not known, never 0. */
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  edited: boolean;
  /** The camera has a size of it (`camera_size`), whether it is the one shown or not. */
  measured: boolean;
  camera_size: BlockSize | null;
  /** The camera has no size yet: its photos are still being measured (a few minutes after it passed). */
  measuring: boolean;
  /** Why the camera has none. */
  problem: 'no_photos' | 'not_measured' | 'not_whole' | string | null;
  state: BlockState;
  /** Since when it is produced; null in the queue. */
  produced_at: string | null;
  /** Since when it is deleted: out of the table, and what it was before is kept. */
  deleted_at: string | null;
  /** Since when its whole trolley is said to be cut marble: out of the queue. A server from before leaves it out. */
  cut_at?: string | null;
  /** By whom: somebody (`said`), or the count itself, because it rolled `out`, or came back in (`cut`). */
  cut_how?: 'said' | 'out' | 'cut' | null;
}

/** A trolley that passed: the camera, and that camera's number for it. */
export interface TrolleyId { camera_id: string; number: number }

/** A block somebody adds; what is left out is now, or not known. */
export interface NewBlock {
  /** The page's own for this block: sent twice, it is there once. */
  key: string;
  size: BlockSize | null;
  state: BlockState;
  /** Since when it is produced (ISO). */
  at?: string;
  /** When it came (ISO): its place in the queue. */
  came?: string;
  /** It is one more of this trolley, and came with it. */
  trolley?: TrolleyId;
}

/** What is changed of a block: only what is in it. */
export interface BlockChange {
  state?: BlockState;
  /** Since when it is produced (ISO). */
  at?: string;
  /** When it came (ISO): only of one added by hand, to no trolley that passed. */
  came?: string;
  /** Typed in by hand; null: the camera's own again. */
  size?: BlockSize | null;
  deleted?: boolean;
  /** Of its whole trolley, and by itself: it is cut marble (out of the queue), or it is not (one that was not counted is counted then). */
  cut?: boolean;
}

/** A camera whose blocks come to this gangsaw. */
export interface BlockCamera {
  board_id: string;
  online: boolean;
  last_beat_at: string | null;
}

export interface BlocksResponse {
  machine_id: string;
  cameras: BlockCamera[];
  /** The first that came first. */
  queue: Block[];
  /** The latest first, a page at a time. */
  produced: Block[];
  produced_total: number;
  /** The latest first. */
  deleted: Block[];
  deleted_total: number;
  /** The trolleys of cut marble of the last seven days, one row each, the latest first (a server from before leaves them out). */
  cut?: Block[];
  cut_total?: number;
}

export const blocksQueryKey = (factoryId: string, machineId: string) => ['machine-blocks', factoryId, machineId] as const;

/** Does this machine have a table of blocks? (An older server does not say what kind a machine is: then it has none.) */
export function hasBlocks(machine: { kind?: string | null } | null | undefined): boolean {
  return machine?.kind === 'gangsaw';
}

/** One block, whichever list it is in. */
export const blockKey = (b: Pick<Block, 'camera_id' | 'number' | 'n'>) => `${b.camera_id}/${b.number}${(b.n ?? 1) > 1 ? `/${b.n}` : ''}`;

/** The pages of what was produced as one list: a block that moved from one page to the next meanwhile is there once. */
export function producedOf(pages: readonly BlocksResponse[]): Block[] {
  const seen = new Set<string>();
  return pages.flatMap((p) => p.produced).filter((b) => !seen.has(blockKey(b)) && seen.add(blockKey(b)));
}

/** A row of the queue: its place (null: nothing was seen on that trolley, so it has none), and whether it is the first of its trolley. */
export interface QueueRow { block: Block; place: number | null; first: boolean }

/** Is this row the first of its trolley in its list? What is said of the whole trolley stands there, once. */
export const startsTrolley = (rows: readonly Pick<Block, 'camera_id' | 'number'>[], i: number): boolean =>
  i === 0 || rows[i - 1].number !== rows[i].number || rows[i - 1].camera_id !== rows[i].camera_id;

/**
 * The queue as the page shows it: its rows, how many blocks wait, and how many trolleys have passed whose photos are still
 * being read. Those are not in it yet: they may carry marble that is cut already, or nothing.
 */
export function queueOf(queue: readonly Block[]): { rows: QueueRow[]; count: number; passing: number } {
  const known = queue.filter((b) => !b.counting);
  let count = 0;
  const rows = known.map((block, i) => ({ block, place: block.empty ? null : ++count, first: startsTrolley(known, i) }));
  return { rows, count, passing: queue.length - known.length };
}

/** The count's reason for a trolley that may be marble that is cut already: somebody at the table says which it is. */
export const asksCut = (b: Pick<Block, 'check'>): boolean => (b.check ?? []).includes('maybe_cut');

/** What the row of a trolley asks, and what each answer changes; null: nothing. A tap answers, for the whole trolley. */
export function questionOf(b: Pick<Block, 'check' | 'empty'>, t: Translate): { word: string; change: BlockChange }[] | null {
  if (asksCut(b)) return [{ word: t('Block'), change: { cut: false } }, { word: t('Cut marble'), change: { cut: true } }];
  // did it go in? Then it is counted after all; else its row goes
  if (b.empty && rolledBack(b)) return [{ word: t('Yes'), change: { cut: false } }, { word: t('No'), change: { deleted: true } }];
  return null;
}

/** Its size, when there is one: the one typed in by hand, or the camera's. */
export function sizeOf(b: Pick<Block, 'length_mm' | 'width_mm' | 'height_mm'>): BlockSize | null {
  return b.length_mm === null || b.width_mm === null ? null : { length_mm: b.length_mm, width_mm: b.width_mm, height_mm: b.height_mm };
}

/** Where a size would stand and there is none. */
export function noSizeWord(b: Pick<Block, 'measuring' | 'empty' | 'check'>, t: Translate): string {
  if (b.empty) return rolledBack(b) ? t('Rolled back out') : notCounted(b) ? t('Not counted') : t('No block seen');
  return b.measuring ? t('Measuring…') : t('Not measured');
}

/** Counted as nothing because it came in and went out again the way it came. */
const rolledBack = (b: Pick<Block, 'check'>) => (b.check ?? []).includes('rolled_back');

/**
 * Counting it failed altogether, so nobody has looked at its photos: what stands in its row is what the laser alone says
 * (the owner, 2026-12-30: "i want things in table even if llm or something fails, just add please check").
 */
const notCounted = (b: Pick<Block, 'check'>) => (b.check ?? []).includes('count_failed');

/** How a trolley came to be taken for cut marble. */
export function cutWord(b: Pick<Block, 'cut_how'>, t: Translate): string {
  if (b.cut_how === 'out') return t('Rolled out');
  return b.cut_how === 'cut' ? t('Came back in') : t('Marked by hand');
}

/** "Block 2 of 3", of several on one trolley; null for one alone. */
export function trolleyWord(b: Pick<Block, 'n' | 'of'>, t: Translate): string | null {
  return (b.of ?? 1) > 1 ? t('Block {n} of {count}', { n: b.n ?? 1, count: b.of ?? 1 }) : null;
}

/**
 * How large its trolley's whole load is, of several blocks on one ("108.7 × 56.3 in", a rough one with ≈); null when that
 * is not known, and for a block alone on its trolley: its own size is the whole load's.
 */
export function loadWord(b: Pick<Block, 'load' | 'of'>, t: Translate): string | null {
  if (!b.load || (b.of ?? 1) < 2) return null;
  const size = sizesWord({ ...b.load, height_mm: null }, t);
  return size && b.load.about ? `≈ ${size}` : size;
}

/** Why the count of its trolley should be looked at, in plain words, each once, what somebody can answer first; [] for no reason. */
export function checkWords(b: Pick<Block, 'check' | 'empty'>, t: Translate): string[] {
  const word = (why: string) => {
    switch (why) {
      case 'maybe_cut': return t('Block or cut marble?');
      case 'edges_missing': return t('Not all four edges were seen.');
      case 'not_joined': case 'joined_badly': return t('The photos could not be joined: count by eye.');
      case 'photos_missing': return t('Some photos are missing.');
      case 'not_placed': return t('Counted, but not found in the picture.');
      case 'laser_saw_more': return t('The laser saw more than was counted.');
      case 'not_high': return t('A counted block may not be one.');
      case 'step_inside': case 'gap_inside': return t('One block may be two.');
      case 'rolled_back': return b.empty ? t('Did this trolley go in?') : t('The trolley rolled back.');
      case 'count_failed': return t('This trolley could not be counted: count by eye.');
      default: return t('The count is not sure.');
    }
  };
  const check = b.check ?? [];
  // not counted at all: the count's other reasons (not joined, not sure) would only say it again
  const why = notCounted(b) ? ['count_failed'] : check;
  return [...new Set([...check.filter((w) => w === 'maybe_cut'), ...why].map(word))];
}

/**
 * Where a block is on its trolley's joined picture, as the part of it to show: the block with some room round it, in the
 * shape of the frame it is shown in (`aspect`: width over height), as shares of that part: where the whole picture's left
 * and top edge lie, and how wide and high the whole picture is. null: nothing to cut out (a photo of its own, no corners).
 */
export function blockCut(photo: BlockPhoto | null, aspect = 4 / 3): { left: number; top: number; width: number; height: number } | null {
  if (!photo?.joined || !photo.corners || photo.corners.length !== 4 || !photo.width || !photo.height) return null;
  const [xs, ys] = [photo.corners.map((c) => c[0]), photo.corners.map((c) => c[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = 1.2;
  const w = Math.max((x1 - x0) * room, (y1 - y0) * room * aspect);
  if (!(w > 0)) return null;
  const h = w / aspect;
  // not past the picture's edge while the part fits into it
  const from = (middle: number, part: number, whole: number) => (part >= whole ? (whole - part) / 2 : Math.min(Math.max(middle - part / 2, 0), whole - part));
  return { left: -from((x0 + x1) / 2, w, photo.width) / w, top: -from((y0 + y1) / 2, h, photo.height) / h, width: photo.width / w, height: photo.height / h };
}

/** What the photo is to the block's size, as a sentence: the one it was measured from, or why the camera has no size. */
export function photoWord(b: Pick<Block, 'measured' | 'measuring' | 'empty' | 'check' | 'about' | 'problem' | 'edited' | 'camera_size' | 'cut_how'> & Partial<Pick<Block, 'by_hand' | 'photo'>>, t: Translate): string {
  if (b.by_hand) return b.photo ? t('Added by hand. The photo shows its trolley.') : t('Added by hand, without a photo.');
  if (b.cut_how === 'out') return t('This trolley rolled out, so it was taken for cut marble. If it carries a block, put it back.');
  if (b.cut_how === 'cut') return t('This trolley came back in with marble that had rolled out before, so it was taken for cut marble. If it carries a block, put it back.');
  if (b.edited) {
    const size = b.camera_size && sizesWord(b.camera_size, t);
    return size ? t('Size typed in by hand. From this photo the lidar monitor measured {size}.', { size }) : t('Size typed in by hand: the lidar monitor has none.');
  }
  if (b.empty && rolledBack(b)) return t('This trolley seems to have come in and rolled back out, so its blocks are not counted.');
  if (b.empty && notCounted(b)) return t('This trolley could not be counted. Add the blocks it carries. If it was empty, delete this row.');
  if (b.empty) return t('No block was seen on this trolley. If it was empty, delete this row.');
  if (b.measured && b.about) return t('The size was measured from this photo, roughly.');
  if (b.measured) return t('The size was measured from this photo.');
  if (b.measuring) return t('Its photos are still being measured. This takes a few minutes.');
  if (notCounted(b)) return t('No size: no photo of it was measured.');
  switch (b.problem) {
    case 'not_placed': return t('No size: the block was not found in the picture.');
    case 'not_whole': return t('No size: none of its photos shows the whole block.');
    case 'not_measured': return t("No size: the lidar monitor's scale is not set yet. Set it once on the Lidar monitoring page, in its Settings.");
    default: return t('No size: no photo of it was measured.');
  }
}

// --- editing -----------------------------------------------------------------------------------------------------

/**
 * The edit form's boxes, as typed: the sizes in inches, and by the factory's clock the day and time a produced block was
 * produced (`at`) and one added by hand came (`came`: '' where that is not asked, or not known).
 */
export interface BlockForm { length: string; width: string; height: string; at: string; came: string }

/** A time as a day-and-time box has it, by the factory's clock: "2026-12-28T17:30"; '' for none. */
export function atBox(iso: string | null): string {
  if (!iso) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const of = (type: string) => parts.find((x) => x.type === type)?.value ?? '';
  return `${of('year')}-${of('month')}-${of('day')}T${of('hour')}:${of('minute')}`;
}

/** The factory's clock is India's: always 5 hours 30 minutes ahead, no summer time. */
const boxTime = (at: string): Date | null => {
  const d = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) ? new Date(`${at}:00+05:30`) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/** Is when it came for somebody to say? Of one added by hand, to no trolley that passed, while it waits. */
export const cameByHand = (b: Pick<Block, 'by_hand' | 'trolley' | 'state'>): boolean => b.by_hand === true && !b.trolley && b.state === 'queue';

export function formOf(b: Block): BlockForm {
  return { ...sizeBoxes(sizeOf(b)), at: atBox(b.produced_at), came: cameByHand(b) ? atBox(b.passed_at) : '' };
}
/** The three boxes of a size. */
export function sizeBoxes(size: BlockSize | null): Pick<BlockForm, 'length' | 'width' | 'height'> {
  return { length: mmToIn(size?.length_mm), width: mmToIn(size?.width_mm), height: mmToIn(size?.height_mm) };
}

type SizeBoxes = Pick<BlockForm, 'length' | 'width' | 'height'>;
/** Why these are no size, in words: null when they are one, or all empty. */
function sizeProblem(form: SizeBoxes, t: Translate): string | null {
  const boxes = [form.length, form.width, form.height].map((x) => x.trim());
  if (boxes.some((x) => x !== '' && inToMm(x) === null)) return t('A size is a number of inches.');
  if (boxes.some((x) => x !== '') && (boxes[0] === '' || boxes[1] === '')) return t('Give both its length and its width.');
  return null;
}
const noSize = (form: SizeBoxes) => [form.length, form.width, form.height].every((x) => x.trim() === '');
/** Why this is no time it can have come. */
function cameProblem(box: string, t: Translate, now: number): string | null {
  const came = boxTime(box);
  if (!came) return t('Give the day and time it came.');
  return came.getTime() > now ? t('It cannot have come in the future.') : null;
}
/** Why this is no time it can have been produced: `came`, when it came as far as is known. */
function producedProblem(box: string, came: string | null, t: Translate, now: number, early: string): string | null {
  const at = boxTime(box);
  if (!at) return t('Give the day and time it was produced.');
  if (at.getTime() > now) return t('It cannot be produced in the future.');
  return came && at.getTime() + 60_000 <= new Date(came).getTime() ? early : null;
}

/** Why the form cannot be saved, in words; null when it can. */
export function formProblem(b: Block, form: BlockForm, t: Translate, now = Date.now()): string | null {
  const size = sizeProblem(form, t) ?? (noSize(form) && sizeOf(b) ? t('Give both its length and its width.') : null);
  if (size) return size;
  if (b.state === 'produced') {
    return producedProblem(form.at, b.passed_at, t, now, b.by_hand && !b.trolley ? t('It cannot be produced before it came.') : t('It cannot be produced before it passed the gate.'));
  }
  // one nobody has said of when it came can stay so
  return cameByHand(b) && !(form.came === '' && b.passed_at === null) ? cameProblem(form.came, t, now) : null;
}

/**
 * What an edit changes; null: nothing. A box left as it was keeps its millimetres; the camera's own figures typed in (or
 * taken again) are the camera's size, no longer one typed in by hand.
 */
export function blockChange(b: Block, form: BlockForm): BlockChange | null {
  const change: BlockChange = {};
  const now = sizeOf(b), own = b.camera_size;
  const mm = (text: string, k: keyof BlockSize) => {
    const kept = [now?.[k] ?? null, own?.[k] ?? null].find((v) => v !== null && text.trim() === mmToIn(v));
    return kept ?? inToMm(text);
  };
  const length_mm = mm(form.length, 'length_mm'), width_mm = mm(form.width, 'width_mm'), height_mm = mm(form.height, 'height_mm');
  if (length_mm !== null && width_mm !== null) {
    const same = (a: BlockSize | null) => a !== null && a.length_mm === length_mm && a.width_mm === width_mm && a.height_mm === height_mm;
    if (same(own)) { if (b.edited) change.size = null; }
    else if (!same(now)) change.size = { length_mm, width_mm, height_mm };
  }
  if (b.state === 'produced' && form.at !== atBox(b.produced_at)) {
    const at = boxTime(form.at);
    if (at) change.at = at.toISOString();
  }
  if (cameByHand(b) && form.came !== atBox(b.passed_at)) {
    const came = boxTime(form.came);
    if (came) change.came = came.toISOString();
  }
  return Object.keys(change).length > 0 ? change : null;
}

// --- adding ------------------------------------------------------------------------------------------------------

/** The form a block is added with, as typed. `time`: when it came, or, of one that is produced, since when it is. */
export interface AddForm { length: string; width: string; height: string; state: BlockState; time: string }

/** The trolley of a block that passed a camera, or of one that was added to such a trolley; null: it came on none we saw. */
export function trolleyOf(b: Pick<Block, 'camera_id' | 'number' | 'by_hand' | 'trolley'>): TrolleyId | null {
  return b.by_hand ? b.trolley ?? null : { camera_id: b.camera_id, number: b.number };
}

/** Is the time asked? When one more of a trolley that passed came is known. */
export const asksTime = (form: Pick<AddForm, 'state'>, on: Block | null): boolean => on === null || form.state === 'produced';

/**
 * The form as it opens, at `now` (a time box's words): waiting, and it came now. For one more of a trolley (`on`: the block
 * it was opened at) as that block is: produced when that is, and since then.
 */
export function newForm(on: Block | null, now: string): AddForm {
  const made = on?.state === 'produced' && on.produced_at;
  return { length: '', width: '', height: '', state: made ? 'produced' : 'queue', time: made ? atBox(on.produced_at) : now };
}

/** Why it cannot be added, in words; null when it can. Its size may be left out: all three boxes, not one of them. */
export function addProblem(form: AddForm, on: Block | null, t: Translate, now = Date.now()): string | null {
  const size = sizeProblem(form, t);
  if (size || !asksTime(form, on)) return size;
  const wrong = form.state === 'queue' ? cameProblem(form.time, t, now) : producedProblem(form.time, on?.passed_at ?? null, t, now, t('It cannot be produced before it passed the gate.'));
  if (wrong) return wrong;
  return boxTime(form.time)!.getTime() < now - 366 * 24 * 3600_000 ? t('That is more than a year ago: check the date.') : null;
}

/** What is sent of it (`key`: this block's own, made when the form opened). A time left as it stood then is the server's now. */
export function newBlock(form: AddForm, on: Block | null, key: string, opened: string): NewBlock {
  const [length_mm, width_mm] = [inToMm(form.length), inToMm(form.width)];
  const trolley = on && trolleyOf(on);
  const time = asksTime(form, on) && form.time !== opened ? boxTime(form.time)?.toISOString() : undefined;
  return {
    key, state: form.state, size: length_mm === null || width_mm === null ? null : { length_mm, width_mm, height_mm: inToMm(form.height) },
    ...(time ? (form.state === 'produced' ? { at: time } : { came: time }) : null), ...(trolley ? { trolley } : null),
  };
}

/**
 * What keeps blocks from coming, if anything: no camera sends them here, or the gate camera is off (what passes then
 * comes once it is back: it keeps its pictures). `when`: a time as the page writes it.
 */
export function gateWord(cameras: readonly BlockCamera[], t: Translate, when: (iso: string) => string): string | null {
  if (cameras.length === 0) {
    return t("No lidar monitor sends blocks here yet. On the Lidar monitoring page, open its Settings and choose this machine at Machine it is at.");
  }
  if (cameras.some((c) => c.online)) return null;
  const last = cameras.map((c) => c.last_beat_at).filter((v): v is string => v !== null).sort().at(-1);
  return last
    ? t('The lidar monitor is offline since {time}. Blocks that pass now show here once it is back.', { time: when(last) })
    : t('The lidar monitor has not been heard from yet.');
}
